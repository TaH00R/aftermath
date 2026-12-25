"""Evidence rules, the learner model, the director and answer checking, against the TypeScript fixtures."""

from __future__ import annotations

import math
from typing import Any

import pytest

from aftermath.bkt import bkt_posterior, bkt_update, predict_correct
from aftermath.content import CONTENT_DIR, strict_json
from aftermath.director import fixed_baseline, posterior_for, rank_interventions
from aftermath.engine import replay
from aftermath.evidence import answer_observation, lab_observation, run_observations, self_report_observation
from aftermath.harvest import harvest
from aftermath.hypotheses import diagnose, entropy_bits, expected_info_gain, outcome_distribution, update_posterior
from aftermath.learner import (
    apply_observation,
    check_answer,
    empty_learner,
    initial_mastery,
    learner_from_log,
    mastery_of,
)
from aftermath.types import BktParams, ContentBundle, LearnerState
from parity import apply_patch, assert_same, content, load, scenario_of

EVIDENCE = load("evidence.json")
LEARNER = load("learner.json")
DIRECTOR = load("director.json")
ANSWERS = load("answers.json")


def by_id(items: list[Any], item_id: str) -> Any:
    return next(x for x in items if x["id"] == item_id)


# ---------------------------------------------------------------- evidence


@pytest.mark.parametrize("case", EVIDENCE["runs"], ids=lambda c: f"{c['name']} / {c['attemptId']}")
def test_run_observations(case: Any) -> None:
    scenario = scenario_of(case["scenarioId"])
    state = replay(harvest, scenario, case["actions"]).state
    assert_same(run_observations(content(), scenario, state, case["attemptId"], case["ctx"]), case["observations"])


@pytest.mark.parametrize("case", EVIDENCE["answers"], ids=lambda c: f"{c['assessmentId']} {c['answer']!r}")
def test_answer_observations(case: Any) -> None:
    observation, result = answer_observation(
        by_id(content()["assessments"], case["assessmentId"]), case["answer"], case["ctx"]
    )
    assert_same(observation, case["observation"])
    assert_same(result, case["result"])


@pytest.mark.parametrize("case", EVIDENCE["labs"], ids=lambda c: f"{c['interventionId']} {c['optionId']!r}")
def test_lab_observations(case: Any) -> None:
    assert_same(
        lab_observation(by_id(content()["interventions"], case["interventionId"]), case["optionId"], case["ctx"]),
        case["observation"],
    )


@pytest.mark.parametrize("case", EVIDENCE["selfReports"], ids=lambda c: f"{c['refId']} {c['signalId']}")
def test_self_report_observations(case: Any) -> None:
    assert_same(
        self_report_observation(case["refId"], case["signalId"], case["outcome"], case["ctx"]), case["observation"]
    )


# ---------------------------------------------------------------- learner


def snapshot(bundle: ContentBundle, state: LearnerState) -> dict[str, object]:
    mastery = {}
    for c in bundle["concepts"]:
        m = mastery_of(bundle, state, c["id"])
        mastery[c["id"]] = {k: m[k] for k in ("p", "n", "nIndependent", "nAssisted", "nCorrect")}
    hypotheses = {}
    for s in bundle["scenarios"]:
        posterior, evidence, probes = posterior_for(bundle, state, s)
        hypotheses[s["id"]] = {"posterior": posterior, "evidence": evidence, "probesUsed": probes}
    return {
        "mastery": mastery,
        "hypotheses": hypotheses,
        "exposures": state["exposures"],
        "processed": len(state["processed"]),
    }


@pytest.mark.parametrize("log", LEARNER["logs"], ids=lambda c: c["name"])
def test_learner_after_every_observation(log: Any) -> None:
    state = empty_learner()
    for index, (observation, expected) in enumerate(zip(log["observations"], log["steps"], strict=True)):
        after = apply_observation(content(), state, observation)
        assert (after is not state) == expected["changed"], index
        state = after
        assert_same({"changed": expected["changed"], **snapshot(content(), state)}, expected)
    assert_same(learner_from_log(content(), log["observations"]), log["fromLog"])


def test_the_logs_hold_assisted_independent_and_repeated_evidence() -> None:
    observations = [o for log in LEARNER["logs"] for o in log["observations"]]
    steps = [s for log in LEARNER["logs"] for s in log["steps"]]
    assert {o["source"] for o in observations} == {"assessment", "prediction", "gameplay-signal", "lab", "self-report"}
    assert any(o["assisted"] for o in observations)
    assert any(o["independent"] for o in observations)
    assert any(not s["changed"] for s in steps)


@pytest.mark.parametrize(
    "case",
    LEARNER["bkt"],
    ids=lambda c: f"p={c['p']} correct={c['correct']} assisted={c['assisted']} slip={c['params']['slip']}",
)
def test_knowledge_tracing(case: Any) -> None:
    params, p, correct = case["params"], case["p"], case["correct"]
    result = {
        "posterior": bkt_posterior(p, correct, params["slip"], params["guess"]),
        "updated": bkt_update(p, correct, params, case["assisted"]),
        "predictCorrect": predict_correct(p, params),
    }
    assert_same(result, {k: case[k] for k in result})


def test_hand_calculated_bkt_vectors() -> None:
    """content/fixtures/bkt-vectors.json: authored by hand, shared with the TypeScript tests."""
    fixture: Any = strict_json((CONTENT_DIR / "fixtures" / "bkt-vectors.json").read_bytes())
    assert fixture["vectors"]
    for v in fixture["vectors"]:
        prior, slip, guess, transit = v["params"]
        assisted_guess = guess + (1 - guess) * 0.5 if v["assisted"] else guess
        assert bkt_posterior(prior, v["correct"], slip, assisted_guess) == pytest.approx(v["posterior"], abs=1e-9), v[
            "name"
        ]
        params: BktParams = {"prior": prior, "slip": slip, "guess": guess, "transit": transit}
        assert bkt_update(prior, v["correct"], params, v["assisted"]) == pytest.approx(v["next"], abs=1e-9), v["name"]


@pytest.mark.parametrize("case", LEARNER["errors"], ids=lambda c: c["call"])
def test_learner_errors(case: Any) -> None:
    with pytest.raises(ValueError, match="unknown concept") as raised:
        initial_mastery(content(), case["conceptId"])
    assert str(raised.value) == case["error"]


# ---------------------------------------------------------------- hypotheses and the director


@pytest.mark.parametrize(
    "case", DIRECTOR["signals"], ids=lambda c: c.get("name") or f"{c['scenarioId']} {c['signalId']} from {c['from']}"
)
def test_signal_tables(case: Any) -> None:
    if "signalId" in case:
        scenario = scenario_of(case["scenarioId"])
        signals = [
            *scenario["diagnostics"]["signals"],
            *(i["expectedObservations"] for i in content()["interventions"]),
        ]
        signal = next(g for g in signals if g["id"] == case["signalId"])
    else:
        signal = case["signal"]
    posterior = case["posterior"]
    if "error" in case:
        with pytest.raises(ValueError, match="has no outcome") as raised:
            update_posterior(posterior, signal, case["outcome"])
        assert str(raised.value) == case["error"]
        return
    assert_same(outcome_distribution(posterior, signal), case["outcomeDistribution"])
    assert_same(expected_info_gain(posterior, signal), case["expectedInfoGainBits"])
    if "entropyBits" in case:
        assert_same(entropy_bits(posterior), case["entropyBits"])
    for update in case["updates"]:
        after = update_posterior(posterior, signal, update["outcome"])
        assert_same(
            {
                "outcome": update["outcome"],
                "posterior": after,
                **({"entropyBits": entropy_bits(after)} if "entropyBits" in update else {}),
            },
            update,
        )
        assert list(after) == list(update["posterior"])


@pytest.mark.parametrize("case", DIRECTOR["diagnoses"], ids=lambda c: c["name"])
def test_diagnoses(case: Any) -> None:
    model = {**scenario_of("harvest")["diagnostics"], **case["model"]}
    assert_same(diagnose(model, "harvest", case["posterior"], case["evidence"]), case["diagnosis"])  # type: ignore[arg-type]


@pytest.mark.parametrize("case", DIRECTOR["cases"], ids=lambda c: c["name"])
def test_director_ranking(case: Any) -> None:
    bundle = apply_patch(content(), case["patch"]) if "patch" in case else content()
    scenario = scenario_of(case["scenarioId"], bundle)
    learner = learner_from_log(bundle, case["observations"])
    result: Any = rank_interventions(bundle, learner, scenario, case["renderer"], case.get("skipped", ()))
    ranked = [{**r, "score": "-Infinity" if r["score"] == -math.inf else r["score"]} for r in result["ranked"]]
    assert [r["interventionId"] for r in ranked] == [r["interventionId"] for r in case["result"]["ranked"]]
    assert_same({**result, "ranked": ranked}, case["result"])
    assert fixed_baseline(scenario, learner) == case["fixedBaseline"]


def test_the_director_cases_reach_every_flag_and_reason() -> None:
    results = [c["result"] for c in DIRECTOR["cases"]]
    reasons = {r.get("excludedReason", "").split(" ")[0] for result in results for r in result["ranked"]}
    assert reasons == {"", "already", "no", "prerequisite", "diagnostic", "skipped", "missing"}
    for flag in ("proceed", "capped"):
        assert {r[flag] for r in results} == {True, False}
    assert {r["diagnosis"]["abstain"] for r in results} == {True, False}
    assert any(r["recommended"] is None for r in results)
    assert any(r["recommended"] for r in results)


# ---------------------------------------------------------------- answers


@pytest.mark.parametrize("item", ANSWERS["assessments"], ids=lambda c: c["assessmentId"])
def test_answer_checking(item: Any) -> None:
    assessment = by_id(content()["assessments"], item["assessmentId"])
    assert assessment["answerValidator"]["type"] == item["type"]
    for check in item["checks"]:
        assert_same({"answer": check["answer"], **check_answer(assessment, check["answer"])}, check)
    assert {c["correct"] for c in item["checks"]} == {True, False}


def test_every_authored_assessment_is_in_the_answer_fixture() -> None:
    assert [a["assessmentId"] for a in ANSWERS["assessments"]] == [a["id"] for a in content()["assessments"]]
