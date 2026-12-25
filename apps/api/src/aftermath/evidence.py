"""How play becomes evidence. A port of intelligence/evidence.ts: the client and the service apply the same rules.

Ids are deterministic, and apply_observation ignores an id it has seen. Only the first answer to an item
and the first run of an attempt count.
"""

from __future__ import annotations

from typing import NotRequired, TypedDict, cast

from .engine import prediction_signal
from .jsinterop import truthy
from .learner import check_answer, find_signal
from .registry import module_for
from .types import AnswerResult, Assessment, BaseState, ContentBundle, Intervention, Observation, Scenario


class EvidenceContext(TypedDict):
    seq: int
    assisted: NotRequired[bool]
    scenarioId: NotRequired[str]


def run_observations(
    content: ContentBundle, scenario: Scenario, state: BaseState, attempt_id: str, ctx: EvidenceContext
) -> list[Observation]:
    """Evidence from one completed run: each signal of the committed plan and each prediction made.

    Objectives are goals, not evidence. A run that is not complete gives nothing.
    """
    if state["status"] != "complete":
        return []
    assisted = ctx.get("assisted") is True
    base = {
        "refId": scenario["id"],
        "scenarioId": scenario["id"],
        "assisted": assisted,
        "independent": scenario.get("independent") is True and not assisted,
    }
    out: list[dict[str, object]] = []
    for g in module_for(scenario).signals(state, scenario):
        signal = find_signal(content, scenario, g["signalId"])
        m = (signal.get("mastery") or {}).get(g["outcome"]) if signal is not None else None
        out.append(
            {
                **base,
                "id": f"{attempt_id}/signal/{g['signalId']}",
                "source": "gameplay-signal",
                "signalId": g["signalId"],
                "outcome": g["outcome"],
                "conceptIds": m["conceptIds"] if m is not None else [],
                **({"correct": m["correct"]} if m is not None else {}),
            }
        )
    targets = scenario["predictionTargets"]
    primary = prediction_signal(scenario, state)
    for r in state["resolved"]:
        target = next((t for t in targets if t["metric"] == r["metric"]), None)
        if target is None:
            continue
        is_primary = targets[0]["metric"] == r["metric"] and primary is not None
        out.append(
            {
                **base,
                "id": f"{attempt_id}/prediction/{r['metric']}",
                "source": "prediction",
                "conceptIds": target["conceptIds"],
                "correct": r["correct"],
                **(
                    {"signalId": primary["signalId"], "outcome": primary["outcome"]}
                    if is_primary and primary is not None
                    else {}
                ),
            }
        )
    return [cast(Observation, {**o, "seq": ctx["seq"] + i}) for i, o in enumerate(out)]


def answer_observation(a: Assessment, answer: object, ctx: EvidenceContext) -> tuple[Observation, AnswerResult]:
    """Evidence from an answer, checked against the authored rubric. A hint makes it assisted and not independent."""
    result = check_answer(a, answer)
    assisted = ctx.get("assisted") is True
    diagnostic = a.get("diagnostic")
    observation = {
        "id": f"answer/{a['id']}",
        "source": "assessment",
        "refId": a["id"],
        "conceptIds": a["conceptIds"],
        "correct": result["correct"],
        "answer": answer,
        "assisted": assisted,
        "independent": a["independent"] and not assisted,
        "seq": ctx["seq"],
        **({"scenarioId": ctx["scenarioId"]} if truthy(ctx.get("scenarioId")) else {}),
        **(
            {"signalId": diagnostic["signalId"], "outcome": result["outcome"]}
            if diagnostic is not None and truthy(result["outcome"])
            else {}
        ),
    }
    return cast(Observation, observation), result


def lab_observation(i: Intervention, option_id: str, ctx: EvidenceContext) -> Observation | None:
    """Evidence from a lab: the prediction made before its result is shown. None for an intervention without a lab."""
    lab = i.get("lab")
    if lab is None or not any(o["id"] == option_id for o in lab["prediction"]["options"]):
        return None
    signal = i["expectedObservations"]
    observation = {
        "id": f"lab/{i['id']}",
        "source": "lab",
        "refId": i["id"],
        "conceptIds": i["targetConcepts"],
        "correct": option_id == lab["prediction"]["correct"],
        "assisted": False,
        "independent": False,
        "seq": ctx["seq"],
        **({"scenarioId": ctx["scenarioId"]} if truthy(ctx.get("scenarioId")) else {}),
        **({"signalId": signal["id"], "outcome": option_id} if option_id in signal["outcomes"] else {}),
    }
    return cast(Observation, observation)


def self_report_observation(ref_id: str, signal_id: str, outcome: str, ctx: EvidenceContext) -> Observation:
    """What the learner says about their own experience. It informs the barrier hypotheses and never mastery."""
    return {
        "id": f"self/{ref_id}/{signal_id}",
        "source": "self-report",
        "refId": ref_id,
        "scenarioId": ctx["scenarioId"],
        "conceptIds": [],
        "signalId": signal_id,
        "outcome": outcome,
        "assisted": False,
        "independent": False,
        "seq": ctx["seq"],
    }
