"""Authored content: read /content, resolve variants, check the JSON Schemas, then the semantic rules.

Ports content/resolve.ts and content/node-loader.ts.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Any, cast

from jsonschema import Draft202012Validator, ValidationError, validators
from jsonschema.protocols import Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

from .jsinterop import UNDEFINED, js_string, normalize, utf16_key
from .types import ContentBundle, Scenario
from .validate import validate_content

FOLDERS = ("concepts", "scenarios", "misconceptions", "interventions", "assessments")
SCHEMA_FOR = {
    "concepts": "concept",
    "scenarios": "scenario",
    "misconceptions": "misconception",
    "interventions": "intervention",
    "assessments": "assessment",
}
SCHEMA_BASE = "https://aftermath.local/schemas/"
# The repository's content folder: apps/api/src/aftermath/content.py is four folders below the root.
CONTENT_DIR = Path(__file__).resolve().parents[4] / "content"


@dataclass(frozen=True)
class LoadedContent:
    bundle: ContentBundle
    errors: list[str]


def _not_json(name: str) -> float:
    raise ValueError(f"{name} is not a JSON number")


def strict_json(text: str | bytes) -> object:
    """Parse JSON as JavaScript does: NaN and Infinity are refused, and numbers have one type."""
    return normalize(json.loads(text, parse_constant=_not_json))


def resolve_variants(raw: list[Any]) -> list[Scenario]:
    """Resolve `variantOf`: a variant inherits every top-level field it does not override."""
    by_id = {s["id"]: s for s in raw if isinstance(s, dict) and isinstance(s.get("id"), str)}

    def resolve(s: Any, seen: tuple[object, ...] = ()) -> Any:
        if not isinstance(s, dict) or not s.get("variantOf"):
            return s
        own_id = s.get("id", UNDEFINED)
        if own_id in seen:
            raise ValueError(f"variantOf cycle at {js_string(own_id)}")
        base = by_id.get(s["variantOf"]) if isinstance(s["variantOf"], str) else None
        if base is None:
            raise ValueError(f"scenario {js_string(own_id)}: variantOf {js_string(s['variantOf'])} not found")
        return {**resolve(base, (*seen, own_id)), **s}

    return [cast(Scenario, resolve(s)) for s in raw]


@cache
def _js_pattern(pattern: str) -> re.Pattern[str]:
    # shortcut: only `$` is translated (Python's also matches before a final line break),
    # upgrade when a schema pattern uses \s, `.` or a flag.
    out: list[str] = []
    in_class = False
    i = 0
    while i < len(pattern):
        c = pattern[i]
        if c == "\\":
            out.append(pattern[i : i + 2])
            i += 2
            continue
        in_class = (in_class or c == "[") and c != "]"
        out.append(r"\Z" if c == "$" and not in_class else c)
        i += 1
    return re.compile("".join(out), re.ASCII)


def _pattern(validator: Validator, pattern: str, instance: object, schema: object) -> Iterator[ValidationError]:
    if isinstance(instance, str) and not _js_pattern(pattern).search(instance):
        yield ValidationError(f"{instance!r} does not match {pattern!r}")


_SchemaValidator = validators.extend(Draft202012Validator, {"pattern": _pattern})  # type: ignore[no-untyped-call]


def schema_validators(schema_dir: Path) -> dict[str, Validator]:
    """One validator per content folder, with every schema file registered under its $id."""
    schemas = [
        json.loads(p.read_text(encoding="utf-8"))
        for p in sorted(schema_dir.iterdir())
        if p.name.endswith(".schema.json")
    ]
    registry: Registry[Any] = Registry().with_resources(
        (s["$id"], Resource.from_contents(s, default_specification=DRAFT202012)) for s in schemas
    )
    by_id = {s["$id"]: s for s in schemas}
    return {
        folder: _SchemaValidator(by_id[uri], registry=registry)
        for folder, name in SCHEMA_FOR.items()
        if (uri := f"{SCHEMA_BASE}{name}.schema.json") in by_id
    }


def schema_errors(bundle: ContentBundle, checks: dict[str, Validator]) -> list[str]:
    errors: list[str] = []
    for folder in FOLDERS:
        check = checks.get(folder)
        if check is None:
            errors.append(f"missing schema for {folder}")
            continue
        for item in cast(list[Any], bundle[folder]):  # type: ignore[literal-required]
            item_id = js_string(item.get("id", UNDEFINED) if isinstance(item, dict) else UNDEFINED)
            for err in sorted(check.iter_errors(item), key=lambda e: [str(p) for p in e.absolute_path]):
                errors.append(f"{folder} {item_id}: /{'/'.join(map(str, err.absolute_path))} {err.message}")
    return errors


def _read_folder(folder: Path) -> tuple[list[Any], list[str]]:
    items: list[Any] = []
    errors: list[str] = []
    for file in sorted((p.name for p in folder.iterdir() if p.name.endswith(".json")), key=utf16_key):
        try:
            parsed = strict_json((folder / file).read_bytes())
        except (ValueError, RecursionError) as e:
            errors.append(f"{file}: {e}")
            continue
        if isinstance(parsed, list):
            items += parsed
        else:
            errors.append(f"{file}: expected a JSON array")
    return items, errors


def load_content(content_dir: Path) -> LoadedContent:
    """Read the content folders. The bundle is usable only when `errors` is empty."""
    errors: list[str] = []
    raw: dict[str, list[Any]] = {}
    for folder in FOLDERS:
        raw[folder], problems = _read_folder(content_dir / folder)
        errors += [f"{folder}/{p}" for p in problems]
    try:
        bundle = cast(ContentBundle, {**raw, "scenarios": resolve_variants(raw["scenarios"])})
    except ValueError as e:
        empty: ContentBundle = {
            "concepts": [],
            "scenarios": [],
            "misconceptions": [],
            "interventions": [],
            "assessments": [],
        }
        return LoadedContent(empty, [*errors, str(e)])
    errors += schema_errors(bundle, schema_validators(content_dir / "schemas"))
    # The semantic checks assume the shapes are right, so they run only on content the schemas accept.
    if not errors:
        errors += validate_content(bundle)
    return LoadedContent(bundle, errors)
