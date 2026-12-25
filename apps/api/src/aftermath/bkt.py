"""Bayesian knowledge tracing (Corbett and Anderson, 1995). A port of intelligence/bkt.ts."""

from __future__ import annotations

from .types import BktParams

_EPS = 1e-9
P_MIN = 0.001
P_MAX = 0.999
ASSISTED_GUESS_BOOST = 0.5


def clamp_p(p: float) -> float:
    return min(P_MAX, max(P_MIN, p))


def bkt_posterior(p: float, correct: bool, slip: float, guess: float) -> float:
    """P(known | response), before the learning transition."""
    num = p * (1 - slip) if correct else p * slip
    alt = (1 - p) * guess if correct else (1 - p) * (1 - guess)
    return num / max(num + alt, _EPS)


def bkt_update(p: float, correct: bool, params: BktParams, assisted: bool = False) -> float:
    """The posterior given the response, then p' = post + (1 - post) * transit. Assisted answers are weaker evidence."""
    guess = params["guess"] + (1 - params["guess"]) * ASSISTED_GUESS_BOOST if assisted else params["guess"]
    post = bkt_posterior(clamp_p(p), correct, params["slip"], guess)
    return clamp_p(post + (1 - post) * params["transit"])


def predict_correct(p: float, params: BktParams) -> float:
    """Probability that the next independent response is correct."""
    return p * (1 - params["slip"]) + (1 - p) * params["guess"]
