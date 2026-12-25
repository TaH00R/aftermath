"""The learner model: mastery per concept and barrier hypotheses per scenario. A port of intelligence/learner.ts."""

from __future__ import annotations

import math
from typing import cast

from .bkt import bkt_update
from .hypotheses import prior_of, update_posterior
from .jsinterop import WHITESPACE, js_number, js_sum, to_float, truthy
from .types import (
    AnswerResult,
    Assessment,
    ContentBundle,
    HypothesisPosterior,
    LearnerState,
    MasteryEntry,
    Observation,
    Scenario,
    Signal,
)


def empty_learner() -> LearnerState:
    return {"mastery": {}, "hypotheses": {}, "processed": [], "exposures": {}}


def initial_mastery(content: ContentBundle, concept_id: str) -> MasteryEntry:
    concept = next((c for c in content["concepts"] if c["id"] == concept_id), None)
    if concept is None:
        raise ValueError(f"unknown concept {concept_id}")
    return {
        "conceptId": concept_id,
        "p": concept["bkt"]["prior"],
        "n": 0,
        "nIndependent": 0,
        "nAssisted": 0,
        "nCorrect": 0,
        "history": [],
    }


def mastery_of(content: ContentBundle, state: LearnerState, concept_id: str) -> MasteryEntry:
    return state["mastery"].get(concept_id) or initial_mastery(content, concept_id)


def find_signal(content: ContentBundle, scenario: Scenario, signal_id: str) -> Signal | None:
    """A signal defined by the scenario's diagnostic model, or else by an intervention."""
    own = next((g for g in scenario["diagnostics"]["signals"] if g["id"] == signal_id), None)
    if own is not None:
        return own
    return next(
        (i["expectedObservations"] for i in content["interventions"] if i["expectedObservations"]["id"] == signal_id),
        None,
    )


def _is_probe(content: ContentBundle, assessment_id: str) -> bool:
    found = next((a for a in content["assessments"] if a["id"] == assessment_id), None)
    return found is not None and found["role"] == "probe"


def apply_observation(content: ContentBundle, state: LearnerState, obs: Observation) -> LearnerState:
    """Apply one observation. An id seen before changes nothing, so a repeat never counts twice."""
    if obs["id"] in state["processed"]:
        return state
    mastery = dict(state["mastery"])
    hypotheses = dict(state["hypotheses"])
    exposures = dict(state["exposures"])
    correct = obs.get("correct")
    assisted = truthy(obs["assisted"])
    if isinstance(correct, bool):
        for cid in obs["conceptIds"]:
            concept = next((c for c in content["concepts"] if c["id"] == cid), None)
            if concept is None:
                continue
            m = mastery.get(cid) or initial_mastery(content, cid)
            after = bkt_update(m["p"], correct, concept["bkt"], assisted)
            mastery[cid] = {
                **m,
                "p": after,
                "n": m["n"] + 1,
                "nIndependent": m["nIndependent"] + (1 if truthy(obs["independent"]) and not assisted else 0),
                "nAssisted": m["nAssisted"] + (1 if assisted else 0),
                "nCorrect": m["nCorrect"] + (1 if correct else 0),
                "history": [
                    *m["history"],
                    {
                        "obsId": obs["id"],
                        "before": m["p"],
                        "after": after,
                        "correct": correct,
                        "assisted": obs["assisted"],
                    },
                ],
            }
    signal_id, outcome, scenario_id = obs.get("signalId"), obs.get("outcome"), obs.get("scenarioId")
    if truthy(signal_id) and truthy(outcome) and truthy(scenario_id):
        scenario = next((s for s in content["scenarios"] if s["id"] == scenario_id), None)
        signal = find_signal(content, scenario, cast(str, signal_id)) if scenario is not None else None
        if scenario is not None and signal is not None and outcome in signal["outcomes"]:
            h: HypothesisPosterior = hypotheses.get(scenario["id"]) or {
                "scenarioId": scenario["id"],
                "posterior": prior_of(scenario["diagnostics"]["hypotheses"]),
                "evidence": [],
                "probesUsed": 0,
            }
            is_probe = obs["source"] == "lab" or (obs["source"] == "assessment" and _is_probe(content, obs["refId"]))
            hypotheses[scenario["id"]] = {
                **h,
                "posterior": update_posterior(h["posterior"], signal, outcome),
                "evidence": [
                    *h["evidence"],
                    {"obsId": obs["id"], "signalId": signal["id"], "outcome": outcome},
                ],
                "probesUsed": h["probesUsed"] + (1 if is_probe else 0),
            }
    # An intervention reports under its own id (labs, self-reports) or through its assessment.
    for i in content["interventions"]:
        if i["id"] == obs["refId"] or (obs["source"] == "assessment" and i.get("assessmentId") == obs["refId"]):
            exposures[i["id"]] = exposures.get(i["id"], 0) + 1
    return {
        "mastery": mastery,
        "hypotheses": hypotheses,
        "processed": [*state["processed"], obs["id"]],
        "exposures": exposures,
    }


def learner_from_log(content: ContentBundle, log: list[Observation]) -> LearnerState:
    """Replay a whole observation log in sequence order."""
    state = empty_learner()
    for obs in sorted(log, key=lambda o: o["seq"]):
        state = apply_observation(content, state, obs)
    return state


def check_answer(a: Assessment, answer: object) -> AnswerResult:
    """Check an answer against the authored rubric. A "correct" flag from a client is never read."""
    v = a["answerValidator"]
    correct = False
    key: str | None = None
    if v["type"] == "numeric":
        if isinstance(answer, bool) or not isinstance(answer, int | float | str):
            n = math.nan
        else:
            n = js_number(answer.strip(WHITESPACE)) if isinstance(answer, str) else to_float(answer)
        correct = math.isfinite(n) and abs(n - v["target"]) <= v["tolerance"]
    elif v["type"] == "choice":
        key = answer if isinstance(answer, str) and any(o["id"] == answer for o in v["options"]) else None
        correct = key == v["correct"]
    else:
        xs = [js_number(x) for x in answer] if isinstance(answer, list) else []
        target = v["target"]
        correct = (
            len(xs) == len(target)
            and all(math.isfinite(x) and abs(x - t) <= v["tolerance"] for x, t in zip(xs, target, strict=True))
            and ("total" not in v or js_sum(xs) <= v["total"])
        )
    outcome: str | None = None
    d = a.get("diagnostic")
    if d is not None:
        outcome = d["outcomes"].get(key) if key is not None else None
        if outcome is None:
            outcome = d["outcomes"].get("correct" if correct else "incorrect")
    return {
        "correct": correct,
        "outcome": outcome,
        "feedback": "Consistent with the rubric." if correct else "Not consistent with the rubric yet.",
    }
