"""Barrier hypotheses: a categorical posterior over why a task was hard. A port of intelligence/hypotheses.ts.

Missing evidence gives no update. It is never treated as failure.
"""

from __future__ import annotations

import math

from .jsinterop import js_items, js_round, js_sum, utf16_key
from .types import Diagnosis, DiagnosticModel, Hypothesis, RankedHypothesis, Signal

Posterior = dict[str, float]


def prior_of(hypotheses: list[Hypothesis]) -> Posterior:
    total = js_sum(h["prior"] for h in hypotheses)
    return {h["id"]: h["prior"] / total for h in hypotheses}


def likelihood(signal: Signal, hypothesis_id: str, outcome_index: int) -> float:
    """P(outcome | hypothesis). A hypothesis without a row is uninformative."""
    row = signal["likelihoods"].get(hypothesis_id)
    if row is None:
        return 1 / len(signal["outcomes"])
    return row[outcome_index] if outcome_index < len(row) else 0


def update_posterior(post: Posterior, signal: Signal, outcome: str) -> Posterior:
    if outcome not in signal["outcomes"]:
        raise ValueError(f"signal {signal['id']} has no outcome {outcome}")
    i = signal["outcomes"].index(outcome)
    raw = {h: p * likelihood(signal, h, i) for h, p in js_items(post)}
    z = js_sum(raw.values())
    if z <= 0:
        return post
    return {h: p / z for h, p in raw.items()}


def entropy_bits(post: Posterior) -> float:
    h = 0.0
    for _, p in js_items(post):
        if p > 0:
            h -= p * math.log2(p)
    return h


def outcome_distribution(post: Posterior, signal: Signal) -> list[float]:
    """P(o) = sum over h of P(h) P(o | h)."""
    return [js_sum(p * likelihood(signal, h, i) for h, p in js_items(post)) for i in range(len(signal["outcomes"]))]


def expected_info_gain(post: Posterior, signal: Signal) -> float:
    """Expected reduction in posterior entropy, in bits, from observing the signal."""
    expected = 0.0
    for outcome, po in zip(signal["outcomes"], outcome_distribution(post, signal), strict=True):
        if po > 0:
            expected += po * entropy_bits(update_posterior(post, signal, outcome))
    return max(0.0, entropy_bits(post) - expected)


def diagnose(model: DiagnosticModel, scenario_id: str, post: Posterior, evidence_count: int) -> Diagnosis:
    ranked: list[RankedHypothesis] = sorted(
        ({"id": h, "p": p} for h, p in js_items(post)), key=lambda r: (-r["p"], utf16_key(r["id"]))
    )
    leading = ranked[0] if ranked else None
    runner_up = ranked[1] if len(ranked) > 1 else None
    kind = next((h["kind"] for h in model["hypotheses"] if leading is not None and h["id"] == leading["id"]), None)
    abstain = True
    if evidence_count < 2:
        reason = "Fewer than two pieces of diagnostic evidence so far."
    elif leading is None or leading["p"] < model["abstainBelow"]:
        reason = f"No explanation reaches {js_round(model['abstainBelow'] * 100)}% plausibility yet."
    elif runner_up is not None and leading["p"] - runner_up["p"] < model["minMargin"]:
        reason = "Two explanations remain similarly plausible."
    elif kind == "uncertain":
        reason = "The evidence does not fit any specific explanation well."
    else:
        abstain = False
        reason = "One explanation is clearly more consistent with the evidence than the others."
    return {
        "scenarioId": scenario_id,
        "abstain": abstain,
        "leading": leading,
        "runnerUp": runner_up,
        "ranked": ranked,
        "entropyBits": entropy_bits(post),
        "reason": reason,
    }
