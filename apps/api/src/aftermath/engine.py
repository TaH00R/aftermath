"""The reducer shared by every scenario kind: a port of packages/simulation/src/engine.ts."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TypedDict, cast

from .canonical import hash_state
from .jsinterop import UNDEFINED, as_int, js_items, js_string, utf16_key
from .types import (
    BaseState,
    DomainEvent,
    GameplaySignal,
    Objective,
    Prediction,
    RejectCodeName,
    ResolvedPrediction,
    Scenario,
    ScenarioModule,
    Status,
    Ticked,
    Transition,
)

MAX_ABS_VALUE = 1_000_000_000
PREDICTION_OUTCOMES = ("accurate", "over", "under")
_CONFIDENCE = ("low", "medium", "high")


class ObjectiveStatus(Objective):
    actual: int
    met: bool


class Rejection(TypedDict):
    index: int
    code: str


class Branch(TypedDict):
    id: str
    parentId: str | None
    forkIndex: int
    label: str
    actions: list[object]


class Checkpoint(TypedDict):
    index: int
    tick: int
    status: Status
    hash: str
    label: str


class DiffLine(TypedDict):
    label: str
    a: str
    b: str
    delta: int | None


@dataclass(frozen=True)
class Replay[S: BaseState]:
    state: S
    events: list[DomainEvent]
    rejected: list[Rejection]
    hashes: list[str]


def reject[S: BaseState](state: S, code: RejectCodeName, message: str) -> Transition[S]:
    return Transition(False, state, [], {"code": code, "message": message})


def replace[S: BaseState](state: S, **changes: object) -> S:
    return cast(S, {**state, **changes})


def compare(actual: int, op: str, value: int) -> bool:
    return actual >= value if op == ">=" else actual <= value if op == "<=" else actual == value


def prediction_correct(scenario: Scenario, metric: str, predicted: int, actual: int) -> bool:
    target = next((p for p in scenario["predictionTargets"] if p["metric"] == metric), None)
    if target is None:
        return False
    return abs(predicted - actual) * 100 <= max(target["absTolerance"] * 100, abs(actual) * target["tolerancePct"])


def evaluate_objectives[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, state: S) -> list[ObjectiveStatus]:
    metrics = mod.metrics(state)
    out: list[ObjectiveStatus] = []
    for o in scenario["objectives"]:
        actual = metrics.get(o["metric"], 0)
        out.append({**o, "actual": actual, "met": compare(actual, o["op"], o["value"])})
    return out


def _finish[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, state: S) -> Ticked[S]:
    metrics = mod.metrics(state)
    tick = state["tick"]
    resolved: list[ResolvedPrediction] = []
    for p in state["predictions"]:
        actual = metrics.get(p["metric"], 0)
        resolved.append(
            {**p, "actual": actual, "correct": prediction_correct(scenario, p["metric"], p["value"], actual)}
        )
    events: list[DomainEvent] = [
        {
            "type": "prediction-resolved",
            "tick": tick,
            "data": {"metric": r["metric"], "predicted": r["value"], "actual": r["actual"], "correct": r["correct"]},
        }
        for r in resolved
    ]
    for o in evaluate_objectives(mod, scenario, state):
        events.append(
            {
                "type": "objective",
                "tick": tick,
                "data": {"id": o["id"], "met": o["met"], "actual": o["actual"], "target": o["value"]},
            }
        )
    events.append({"type": "season-complete", "tick": tick, "data": {}})
    return Ticked(replace(state, status="complete", resolved=resolved), events)


def _step_once[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, state: S) -> Ticked[S]:
    events: list[DomainEvent] = []
    s = state
    if s["status"] == "planning":
        signals = [f"{g['signalId']}:{g['outcome']}" for g in mod.signals(s, scenario)]
        events.append({"type": "plan-committed", "tick": s["tick"], "data": {"signals": signals}})
        s = replace(s, status="running")
    ticked = mod.tick(replace(s, paused=False), scenario)
    s = replace(ticked.state, tick=s["tick"] + 1)
    events += [*ticked.events, {"type": "tick", "tick": s["tick"], "data": {}}]
    if s["tick"] >= s["maxTicks"]:
        done = _finish(mod, scenario, s)
        return Ticked(done.state, [*events, *done.events])
    return Ticked(s, events)


def transition[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, state: S, action: object) -> Transition[S]:
    """Apply one action. The input state is never changed; a refused action returns it as it was."""
    if not isinstance(action, dict) or not isinstance(action.get("type"), str):
        return reject(state, "bad-params", "Action must be an object with a type.")
    a = cast(dict[str, object], action)
    kind = a["type"]
    tick = state["tick"]
    if kind == "inspect":
        target = a.get("target", UNDEFINED)
        entity = next((e for e in mod.entities(state, scenario) if e["id"] == target), None)
        if entity is None:
            return reject(state, "unknown-target", f"Nothing named {js_string(target)} to inspect.")
        inspected = state["inspected"] if entity["id"] in state["inspected"] else [*state["inspected"], entity["id"]]
        return Transition(
            True,
            replace(state, inspected=inspected),
            [{"type": "inspected", "tick": tick, "data": {"target": entity["id"], "summary": entity["summary"]}}],
        )
    if kind == "predict":
        if state["status"] != "planning":
            return reject(state, "wrong-phase", "Predictions are made before the run starts.")
        metric = a.get("metric", UNDEFINED)
        if not any(t["metric"] == metric for t in scenario["predictionTargets"]):
            return reject(state, "unknown-target", f"No prediction target {js_string(metric)}.")
        value = as_int(a.get("value"))
        if value is None or abs(value) > MAX_ABS_VALUE:
            return reject(state, "bad-params", "Prediction must be a whole number.")
        confidence = a.get("confidence")
        if confidence is not None and not (isinstance(confidence, str) and confidence in _CONFIDENCE):
            return reject(state, "bad-params", "Confidence must be low, medium or high.")
        made = cast(Prediction, {"metric": metric, "value": value, "confidence": confidence})
        predictions = sorted(
            [*(p for p in state["predictions"] if p["metric"] != metric), made], key=lambda p: utf16_key(p["metric"])
        )
        return Transition(
            True,
            replace(state, predictions=predictions),
            [{"type": "predicted", "tick": tick, "data": {"metric": made["metric"], "value": value}}],
        )
    if kind in ("step", "run"):
        if state["status"] == "complete":
            return reject(state, "wrong-phase", "The season is already complete.")
        stepped = _step_once(mod, scenario, state)
        s, events = stepped.state, stepped.events
        while kind == "run" and s["status"] != "complete":
            stepped = _step_once(mod, scenario, s)
            s, events = stepped.state, [*events, *stepped.events]
        return Transition(True, s, events)
    if kind == "pause":
        if state["status"] != "running":
            return reject(state, "wrong-phase", "Only a running season can be paused.")
        return Transition(True, replace(state, paused=True), [{"type": "paused", "tick": tick, "data": {}}])
    if kind == "reset":
        return Transition(True, mod.init(scenario), [{"type": "reset", "tick": 0, "data": {}}])
    if kind == "explain":
        topic = a.get("topic")
        lines = mod.explain(state, scenario, topic if isinstance(topic, str) else None)
        return Transition(True, state, [{"type": "explanation", "tick": tick, "data": {"lines": lines}}])
    result = mod.domain(state, a, scenario)
    return result if result is not None else reject(state, "unknown-action", f"Unknown action {kind}.")


def prediction_signal(scenario: Scenario, state: BaseState) -> GameplaySignal | None:
    """The signal from the primary prediction, once the run is complete. No prediction is no evidence."""
    targets = scenario["predictionTargets"]
    r = next((x for x in state["resolved"] if x["metric"] == targets[0]["metric"]), None) if targets else None
    if r is None:
        return None
    return {
        "signalId": f"{scenario['kind']}.prediction",
        "outcome": "accurate" if r["correct"] else "over" if r["value"] > r["actual"] else "under",
    }


def replay[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, actions: list[object]) -> Replay[S]:
    state = mod.init(scenario)
    events: list[DomainEvent] = []
    rejected: list[Rejection] = []
    hashes: list[str] = []
    for index, action in enumerate(actions):
        r = transition(mod, scenario, state, action)
        if r.ok:
            state = r.state
            events += r.events
        elif r.error is not None:
            rejected.append({"index": index, "code": r.error["code"]})
        hashes.append(hash_state(state))
    return Replay(state, events, rejected, hashes)


def root_branch(branch_id: str = "main") -> Branch:
    return {"id": branch_id, "parentId": None, "forkIndex": 0, "label": "Original timeline", "actions": []}


def fork(parent: Branch, at_index: int, branch_id: str, label: str) -> Branch:
    if isinstance(at_index, bool) or not isinstance(at_index, int) or not 0 <= at_index <= len(parent["actions"]):
        raise ValueError("fork index out of range")
    return {
        "id": branch_id,
        "parentId": parent["id"],
        "forkIndex": at_index,
        "label": label,
        "actions": parent["actions"][:at_index],
    }


def describe_action(action: object) -> str:
    a = cast(dict[str, object], action)
    params = ", ".join(f"{k} {js_string(v)}" for k, v in js_items(a) if k != "type")
    return f"{a['type']}: {params}" if params else str(a["type"])


def checkpoints[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, actions: list[object]) -> list[Checkpoint]:
    """The state after each accepted action that changed it. Index 0 is the initial state."""
    state = mod.init(scenario)
    out: list[Checkpoint] = [
        {"index": 0, "tick": 0, "status": state["status"], "hash": hash_state(state), "label": "Start"}
    ]
    for i, action in enumerate(actions):
        r = transition(mod, scenario, state, action)
        if not r.ok:
            continue
        state = r.state
        h = hash_state(state)
        if h != out[-1]["hash"]:
            out.append(
                {
                    "index": i + 1,
                    "tick": state["tick"],
                    "status": state["status"],
                    "hash": h,
                    "label": describe_action(action),
                }
            )
    return out


def diff_states[S: BaseState](mod: ScenarioModule[S], scenario: Scenario, a: S, b: S) -> list[DiffLine]:
    """Differences between two states over metrics and entity facts, as text."""
    out: list[DiffLine] = []
    ma, mb = mod.metrics(a), mod.metrics(b)
    for key in sorted({**ma, **mb}, key=utf16_key):
        x, y = ma.get(key, 0), mb.get(key, 0)
        if x != y:
            out.append({"label": key, "a": js_string(x), "b": js_string(y), "delta": y - x})
    before = {e["id"]: e for e in mod.entities(a, scenario)}
    for entity in mod.entities(b, scenario):
        earlier = before.get(entity["id"])
        if earlier is None:
            continue
        for fact in entity["facts"]:
            old = next((f for f in earlier["facts"] if f["label"] == fact["label"]), None)
            if old is not None and old["value"] != fact["value"]:
                out.append(
                    {
                        "label": f"{entity['label']}: {fact['label']}",
                        "a": old["value"],
                        "b": fact["value"],
                        "delta": None,
                    }
                )
    return out
