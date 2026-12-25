"""The director ranks candidate interventions. A port of intelligence/director.ts.

score = expected information gain (bits) + W_REL * relevance - W_BURDEN * burden
relevance = P(the intervention addresses the true barrier) * mean concept need (1 - mastery)
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import TypedDict

from .hypotheses import Posterior, diagnose, expected_info_gain, prior_of
from .jsinterop import js_sum, utf16_key
from .learner import mastery_of
from .types import ContentBundle, Diagnosis, Intervention, LearnerState, RankedIntervention, Scenario

W_REL = 1.0
W_BURDEN = 0.5
# A prerequisite blocks only when there is evidence that it is weak. Missing evidence is not failure.
PREREQ_MIN = 0.4


class DirectorResult(TypedDict):
    diagnosis: Diagnosis
    ranked: list[RankedIntervention]
    recommended: str | None
    proceed: bool
    capped: bool


def posterior_for(content: ContentBundle, s: LearnerState, scenario: Scenario) -> tuple[Posterior, int, int]:
    """The posterior for a scenario, the count of evidence behind it and the probes used."""
    h = s["hypotheses"].get(scenario["id"])
    if h is None:
        return prior_of(scenario["diagnostics"]["hypotheses"]), 0, 0
    return h["posterior"], len(h["evidence"]), h["probesUsed"]


def suits_prefs(i: Intervention, renderer: str) -> bool:
    return renderer == "3d" or any(r in ("text", "table", "manipulative") for r in i["representations"])


def rank_interventions(
    content: ContentBundle, s: LearnerState, scenario: Scenario, renderer: str, skipped: Sequence[str] = ()
) -> DirectorResult:
    """Rank the scenario's interventions. Skipped ones stay in the list and are not recommended."""
    post, evidence, probes = posterior_for(content, s, scenario)
    diagnosis = diagnose(scenario["diagnostics"], scenario["id"], post, evidence)
    capped = probes >= scenario["diagnostics"]["maxProbes"]
    ranked: list[RankedIntervention] = []
    for intervention_id in scenario["interventionIds"]:
        i = next((x for x in content["interventions"] if x["id"] == intervention_id), None)
        if i is None:
            ranked.append(
                {
                    "interventionId": intervention_id,
                    "score": -math.inf,
                    "expectedInfoGainBits": 0,
                    "relevance": 0,
                    "burden": 1,
                    "eligible": False,
                    "excludedReason": "missing content",
                }
            )
            continue
        gain = expected_info_gain(post, i["expectedObservations"])
        addresses = js_sum(post.get(h, 0) for h in i["hypothesisIds"])
        # An intervention without target concepts removes a barrier that is not conceptual: its value is P(barrier).
        targets = i["targetConcepts"]
        need = js_sum(1 - mastery_of(content, s, c)["p"] for c in targets) / len(targets) if targets else 1
        relevance = addresses * need
        weak = next(
            (c for c in i["prerequisites"] if (m := mastery_of(content, s, c))["n"] > 0 and m["p"] < PREREQ_MIN), None
        )
        reason: str | None = None
        if s["exposures"].get(i["id"], 0) > 0:
            reason = "already completed"
        elif not suits_prefs(i, renderer):
            reason = "no representation for the chosen access settings"
        elif weak is not None:
            reason = f"prerequisite {weak} not yet demonstrated"
        elif capped and i["kind"] in ("probe", "lab"):
            reason = "diagnostic probe limit reached"
        elif i["id"] in skipped:
            reason = "skipped for now"
        entry: RankedIntervention = {
            "interventionId": i["id"],
            "score": gain + W_REL * relevance - W_BURDEN * i["burden"],
            "expectedInfoGainBits": gain,
            "relevance": relevance,
            "burden": i["burden"],
            "eligible": reason is None,
        }
        if reason is not None:
            entry["excludedReason"] = reason
        ranked.append(entry)
    ranked.sort(key=lambda r: (not r["eligible"], -r["score"], utf16_key(r["interventionId"])))
    top = next((r for r in ranked if r["eligible"]), None)
    leading = diagnosis["leading"]
    leading_kind = next(
        (h["kind"] for h in scenario["diagnostics"]["hypotheses"] if leading is not None and h["id"] == leading["id"]),
        None,
    )
    proceed = not diagnosis["abstain"] and leading_kind == "sound"
    # Recommend only when the expected benefit outweighs the burden. Otherwise the learner continues.
    recommended = top["interventionId"] if top is not None and top["score"] > 0 and not proceed else None
    return {"diagnosis": diagnosis, "ranked": ranked, "recommended": recommended, "proceed": proceed, "capped": capped}


def fixed_baseline(scenario: Scenario, s: LearnerState) -> str | None:
    """The fixed baseline for evaluation: always the same authored order, with no adaptation."""
    return next((i for i in scenario["interventionIds"] if s["exposures"].get(i, 0) == 0), None)
