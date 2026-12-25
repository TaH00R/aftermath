"""Canonical JSON and the FNV-1a 64-bit state hash, byte for byte the same as packages/simulation/src/canonical.ts."""

from __future__ import annotations

from .jsinterop import MAX_SAFE_INTEGER, UNDEFINED, js_string, json_quote, utf16_key

_FNV_OFFSET = 0xCBF29CE484222325
_FNV_PRIME = 0x100000001B3
_MASK = 0xFFFFFFFFFFFFFFFF


def canonical_json(value: object) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int | float):
        if isinstance(value, float) or abs(value) > MAX_SAFE_INTEGER:
            raise ValueError(f"non-integer number in canonical state: {js_string(value)}")
        return str(value)
    if isinstance(value, str):
        return json_quote(value)
    if isinstance(value, list | tuple):
        return f"[{','.join(map(canonical_json, value))}]"
    if isinstance(value, dict):
        keys = sorted((k for k, v in value.items() if v is not UNDEFINED), key=utf16_key)
        return "{" + ",".join(f"{json_quote(k)}:{canonical_json(value[k])}" for k in keys) + "}"
    raise ValueError(f"unsupported value in canonical state: {type(value).__name__}")


def fnv1a64(text: str) -> str:
    h = _FNV_OFFSET
    for byte in text.encode("utf-8"):
        h = ((h ^ byte) * _FNV_PRIME) & _MASK
    return f"{h:016x}"


def hash_state(state: object) -> str:
    return fnv1a64(canonical_json(state))
