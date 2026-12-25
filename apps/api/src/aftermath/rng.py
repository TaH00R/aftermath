"""mulberry32, the seeded generator of packages/simulation/src/rng.ts, in 32-bit arithmetic."""

from __future__ import annotations

import math
from collections.abc import Callable

_M = 0xFFFFFFFF


def mulberry32(seed: int) -> Callable[[], float]:
    a = seed & _M

    def rand() -> float:
        nonlocal a
        a = (a + 0x6D2B79F5) & _M
        t = ((a ^ (a >> 15)) * (a | 1)) & _M
        t ^= (t + ((t ^ (t >> 7)) * (t | 61))) & _M
        return (t ^ (t >> 14)) / 4294967296

    return rand


def rand_int(rand: Callable[[], float], lo: int, hi: int) -> int:
    """Deterministic integer in [lo, hi]."""
    return lo + math.floor(rand() * (hi - lo + 1))
