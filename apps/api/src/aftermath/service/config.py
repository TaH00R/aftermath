"""Settings, read from AFTERMATH_* environment variables. Each field `x_y` is the variable AFTERMATH_X_Y."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, fields
from pathlib import Path
from urllib.parse import urlsplit

from ..content import CONTENT_DIR

MIN_GROUP_FLOOR = 3
MIN_KEY_LENGTH = 16


@dataclass(frozen=True)
class Settings:
    database: Path = Path("data/aftermath.db")
    content_dir: Path = CONTENT_DIR
    host: str = "127.0.0.1"
    port: int = 8000
    cors_origins: tuple[str, ...] = ()
    evaluation_key: str | None = None
    retention_days: int = 30
    min_group_size: int = 5
    max_body_bytes: int = 65_536
    max_branch_actions: int = 500
    max_attempt_branches: int = 16
    max_session_attempts: int = 100
    max_session_events: int = 50_000
    max_idempotency_keys: int = 2_000
    rate_address_per_minute: int = 1_200
    rate_session_per_minute: int = 240
    rate_new_sessions_per_minute: int = 60

    def __post_init__(self) -> None:
        for origin in self.cors_origins:
            parts = urlsplit(origin)
            if (
                parts.scheme not in ("http", "https")
                or not parts.netloc
                or origin != f"{parts.scheme}://{parts.netloc}"
            ):
                raise ValueError(
                    f"AFTERMATH_CORS_ORIGINS: {origin!r} is not an exact origin such as https://example.org"
                )
        if self.evaluation_key is not None and len(self.evaluation_key) < MIN_KEY_LENGTH:
            raise ValueError(f"AFTERMATH_EVALUATION_KEY must have at least {MIN_KEY_LENGTH} characters")
        if self.min_group_size < MIN_GROUP_FLOOR:
            raise ValueError(f"AFTERMATH_MIN_GROUP_SIZE must be at least {MIN_GROUP_FLOOR}")
        for f in fields(self):
            value = getattr(self, f.name)
            if isinstance(value, int) and value < 1:
                raise ValueError(f"AFTERMATH_{f.name.upper()} must be 1 or more")

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> Settings:
        values: dict[str, object] = {}
        for f in fields(cls):
            raw = env.get(f"AFTERMATH_{f.name.upper()}", "").strip()
            if not raw:
                continue
            if isinstance(f.default, Path):
                values[f.name] = Path(raw)
            elif isinstance(f.default, int):
                values[f.name] = int(raw)
            elif isinstance(f.default, tuple):
                values[f.name] = tuple(part.strip() for part in raw.split(",") if part.strip())
            else:
                values[f.name] = raw
        return cls(**values)  # type: ignore[arg-type]
