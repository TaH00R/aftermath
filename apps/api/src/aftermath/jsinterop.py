"""JavaScript behaviour the TypeScript engine relies on. See README, "How parity is kept"."""

from __future__ import annotations

import json
import math
import re
from collections.abc import Iterable, Mapping
from decimal import ROUND_HALF_UP, Context, Decimal
from typing import Final

MAX_SAFE_INTEGER: Final = 2**53 - 1


class Undefined:
    """The value of a property that is not there."""

    __slots__ = ()

    def __repr__(self) -> str:
        return "undefined"


UNDEFINED: Final = Undefined()

# WhiteSpace and LineTerminator of ECMAScript: what String.prototype.trim, Number() and \s treat as blank.
WHITESPACE: Final = "".join(
    map(
        chr,
        [9, 10, 11, 12, 13, 32, 0xA0, 0x1680, *range(0x2000, 0x200B), 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF],
    )
)
_DECIMAL = re.compile(r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?\Z")
_RADIX = re.compile(r"0(?:[xX]([0-9a-fA-F]+)|[oO]([0-7]+)|[bB]([01]+))\Z")
_LONE_SURROGATE = re.compile("[" + chr(0xD800) + "-" + chr(0xDFFF) + "]")


def utf16_key(s: str) -> bytes:
    """Sort key for the order of `<` and the default Array.prototype.sort: UTF-16 code units."""
    return s.encode("utf-16-be", "surrogatepass")


def _is_index(key: str) -> bool:
    return key.isascii() and key.isdigit() and (key == "0" or key[0] != "0") and int(key) < 2**32 - 1


def js_keys(obj: Mapping[str, object]) -> list[str]:
    """Object.keys order: array-index keys ascending, then the others as inserted."""
    keys = list(obj)
    index = sorted((k for k in keys if _is_index(k)), key=int)
    return [*index, *(k for k in keys if not _is_index(k))] if index else keys


def js_items[V](obj: Mapping[str, V]) -> list[tuple[str, V]]:
    return [(k, obj[k]) for k in js_keys(obj)]


def to_float(v: int | float) -> float:
    try:
        return float(v)
    except OverflowError:
        return math.inf if v > 0 else -math.inf


def as_int(v: object) -> int | None:
    """The value as an int when JavaScript sees a safe integer (typeof number and Number.isSafeInteger)."""
    if isinstance(v, bool) or not isinstance(v, int | float):
        return None
    if isinstance(v, float):
        if not v.is_integer():
            return None
        v = int(v)
    return v if abs(v) <= MAX_SAFE_INTEGER else None


def normalize(v: object) -> object:
    """Parsed JSON as JavaScript holds it: one number type, so 10.0 is 10 and integers past 2**53 are doubles."""
    if isinstance(v, bool) or v is None or isinstance(v, str):
        return v
    if isinstance(v, int | float):
        n = as_int(v)
        return n if n is not None else to_float(v)
    if isinstance(v, list):
        return [normalize(x) for x in v]
    if isinstance(v, dict):
        return {k: normalize(x) for k, x in v.items()}
    raise TypeError(f"not a JSON value: {type(v).__name__}")


def truthy(v: object) -> bool:
    if v is None or v is UNDEFINED:
        return False
    if isinstance(v, bool):
        return v
    if isinstance(v, int | float):
        return v == v and v != 0
    if isinstance(v, str):
        return v != ""
    return True


def number_string(x: float) -> str:
    """Number.prototype.toString for a double."""
    if x != x:
        return "NaN"
    if math.isinf(x):
        return "Infinity" if x > 0 else "-Infinity"
    if x == 0:
        return "0"
    parts = Decimal(repr(abs(x))).as_tuple()
    digits = "".join(map(str, parts.digits)).rstrip("0")
    k = len(digits)
    n = len(parts.digits) + int(parts.exponent)
    if k <= n <= 21:
        body = digits + "0" * (n - k)
    elif 0 < n <= 21:
        body = f"{digits[:n]}.{digits[n:]}"
    elif -6 < n <= 0:
        body = "0." + "0" * -n + digits
    else:
        mantissa = digits if k == 1 else f"{digits[0]}.{digits[1:]}"
        body = f"{mantissa}e{'+' if n > 0 else '-'}{abs(n - 1)}"
    return ("-" if x < 0 else "") + body


def js_string(v: object) -> str:
    """String(v) for a JSON value or UNDEFINED."""
    if v is UNDEFINED:
        return "undefined"
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v) if abs(v) <= MAX_SAFE_INTEGER else number_string(to_float(v))
    if isinstance(v, float):
        return number_string(v)
    if isinstance(v, str):
        return v
    if isinstance(v, list):
        return ",".join("" if x is None or x is UNDEFINED else js_string(x) for x in v)
    return "[object Object]"


def js_number(v: object) -> float:
    """Number(v) for a JSON value or UNDEFINED."""
    if v is None:
        return 0.0
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, int | float):
        return to_float(v)
    if isinstance(v, list):
        return js_number(js_string(v))
    if not isinstance(v, str):
        return math.nan
    text = v.strip(WHITESPACE)
    if text == "":
        return 0.0
    if text in ("Infinity", "+Infinity"):
        return math.inf
    if text == "-Infinity":
        return -math.inf
    radix = _RADIX.match(text)
    if radix:
        return to_float(int(text[2:], 16 if radix[1] else 8 if radix[2] else 2))
    return float(text) if _DECIMAL.match(text) else math.nan


def js_sum(xs: Iterable[float]) -> float:
    """Array.prototype.reduce((a, b) => a + b, 0): plain left-to-right addition, unlike the compensated sum()."""
    total: float = 0
    for x in xs:
        total += x
    return total


def js_round(x: float) -> int:
    """Math.round: halves go up, towards positive infinity."""
    low = math.floor(x)
    return low + 1 if x - low >= 0.5 else low


def to_fixed(x: float, digits: int) -> str:
    """Number.prototype.toFixed: the exact binary value, halves away from zero."""
    if x != x or abs(x) >= 1e21:
        return number_string(x)
    exact = Decimal(x if x != 0 else 0.0)
    return format(exact.quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP, context=Context(prec=60)), "f")


def json_quote(s: str) -> str:
    """JSON.stringify for a string: lone surrogates become escapes, everything else above U+001F stays raw."""
    paired = s.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "surrogatepass")
    return _LONE_SURROGATE.sub(lambda m: f"\\u{ord(m[0]):04x}", json.dumps(paired, ensure_ascii=False))
