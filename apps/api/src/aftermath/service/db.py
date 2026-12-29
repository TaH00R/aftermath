"""SQLite: one connection per request, explicit transactions, plain SQL migrations."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path

MIGRATIONS = Path(__file__).parent / "migrations"


def today(days_ago: int = 0) -> str:
    """A UTC date. The service stores days, never times of day."""
    return (datetime.now(UTC).date() - timedelta(days=days_ago)).isoformat()


def connect(path: Path) -> sqlite3.Connection:
    # A request may be served by more than one worker thread, one after the other.
    conn = sqlite3.connect(path, isolation_level=None, check_same_thread=False, timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA secure_delete = ON")
    return conn


@contextmanager
def transaction(conn: sqlite3.Connection, write: bool = True) -> Iterator[None]:
    """All or nothing. A write transaction takes the lock at once, so two writers never interleave."""
    conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
    try:
        yield
    except BaseException:
        if conn.in_transaction:  # SQLite may have rolled back already (disk full, I/O error); keep the first error
            conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")


def _statements(sql: str) -> Iterator[str]:
    buffer = ""
    for line in sql.splitlines(keepends=True):
        buffer += line
        if sqlite3.complete_statement(buffer):
            yield buffer
            buffer = ""
    if buffer.strip():
        raise ValueError("migration ends inside a statement")


def migrate(path: Path, migrations: Path = MIGRATIONS) -> list[str]:
    """Apply the .sql files not applied yet, in name order, each in one transaction. Returns their names."""
    if path.parent != Path():
        path.parent.mkdir(parents=True, exist_ok=True)
    conn = connect(path)
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_on TEXT NOT NULL) STRICT"
        )
        applied: list[str] = []
        for file in sorted(migrations.glob("*.sql")):
            with transaction(conn):
                if conn.execute("SELECT 1 FROM schema_migrations WHERE version = ?", (file.stem,)).fetchone():
                    continue
                for statement in _statements(file.read_text(encoding="utf-8")):
                    conn.execute(statement)
                conn.execute("INSERT INTO schema_migrations (version, applied_on) VALUES (?, ?)", (file.stem, today()))
            applied.append(file.stem)
        return applied
    finally:
        conn.close()


def schema_version(conn: sqlite3.Connection) -> str | None:
    row = conn.execute("SELECT MAX(version) FROM schema_migrations").fetchone()
    return None if row is None else row[0]


def session_tables(conn: sqlite3.Connection) -> list[str]:
    """Every table that holds rows of a session, read from the schema so that none can be forgotten."""
    rows = conn.execute(
        "SELECT m.name FROM sqlite_master AS m JOIN pragma_table_info(m.name) AS c"
        " WHERE m.type = 'table' AND c.name = 'session_id' ORDER BY m.name"
    )
    return [r[0] for r in rows]
