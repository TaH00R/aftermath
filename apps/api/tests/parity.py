"""Shared by the parity suite: fixture loading, comparison, and the patch format of export-parity.ts."""

from __future__ import annotations

import copy
from functools import cache
from typing import Any

from aftermath.canonical import hash_state
from aftermath.content import CONTENT_DIR, load_content, strict_json
from aftermath.engine import evaluate_objectives, prediction_signal, transition
from aftermath.harvest import HarvestState, harvest
from aftermath.types import ContentBundle, DomainEvent, Scenario

PARITY_DIR = CONTENT_DIR / "fixtures" / "parity"
TOLERANCE = 1e-9


@cache
def load(name: str) -> Any:
    return strict_json((PARITY_DIR / name).read_bytes())


@cache
def content() -> ContentBundle:
    loaded = load_content(CONTENT_DIR)
    assert loaded.errors == []
    return loaded.bundle


def scenario_of(scenario_id: str, bundle: ContentBundle | None = None) -> Scenario:
    return next(s for s in (bundle or content())["scenarios"] if s["id"] == scenario_id)


def _is_number(x: object) -> bool:
    return isinstance(x, int | float) and not isinstance(x, bool)


def differences(actual: Any, expected: Any, path: str = "$") -> list[str]:
    """Where two JSON values differ. Integers, text and flags must be equal; other numbers within TOLERANCE."""
    if _is_number(actual) and _is_number(expected):
        exact = isinstance(actual, int) and isinstance(expected, int)
        same = actual == expected or (not exact and abs(actual - expected) <= TOLERANCE)
        return [] if same else [f"{path}: {actual!r} != {expected!r}"]
    if isinstance(actual, dict) and isinstance(expected, dict):
        out = [f"{path}: keys differ: {sorted(set(actual) ^ set(expected))}"] if set(actual) != set(expected) else []
        for key in actual.keys() & expected.keys():
            out += differences(actual[key], expected[key], f"{path}.{key}")
        return out
    if isinstance(actual, list | tuple) and isinstance(expected, list):
        out = [f"{path}: {len(actual)} items != {len(expected)}"] if len(actual) != len(expected) else []
        for i, (a, e) in enumerate(zip(actual, expected, strict=False)):
            out += differences(a, e, f"{path}[{i}]")
        return out
    return [] if type(actual) is type(expected) and actual == expected else [f"{path}: {actual!r} != {expected!r}"]


def assert_same(actual: Any, expected: Any) -> None:
    found = differences(actual, expected)
    assert not found, "\n".join(found[:25])


def _locate(node: Any, path: list[Any]) -> Any:
    for step in path:
        node = next(x for x in node if x["id"] == step["id"]) if isinstance(step, dict) else node[step]
    return node


def apply_patch(root: Any, ops: list[dict[str, Any]]) -> Any:
    """Edits on a deep copy. A path step is a key, an index, or {"id": ...} for the list item with that id."""
    out = copy.deepcopy(root)
    for o in ops:
        if o["op"] == "push":
            _locate(out, o["path"]).append(copy.deepcopy(o["value"]))
        elif o["op"] == "remove":
            items = _locate(out, o["path"])
            items[:] = [x for x in items if x != o["value"]]
        else:
            parent, last = _locate(out, o["path"][:-1]), o["path"][-1]
            if isinstance(last, dict):
                last = next(i for i, x in enumerate(parent) if x["id"] == last["id"])
            if o["op"] == "set":
                parent[last] = copy.deepcopy(o["value"])
            else:
                del parent[last]
    return out


def play(
    scenario: Scenario, actions: list[object]
) -> tuple[HarvestState, list[dict[str, object]], list[list[str]], list[list[DomainEvent]]]:
    """The play() of export-parity.ts: the final state, one record per action, committed signals, events."""
    state = harvest.init(scenario)
    steps: list[dict[str, object]] = []
    committed: list[list[str]] = []
    events: list[list[DomainEvent]] = []
    for action in actions:
        r = transition(harvest, scenario, state, action)
        state = r.state
        events.append(r.events)
        if r.error is not None:
            steps.append(
                {"ok": False, "code": r.error["code"], "message": r.error["message"], "hash": hash_state(state)}
            )
            continue
        committed += [e["data"]["signals"] for e in r.events if e["type"] == "plan-committed"]  # type: ignore[misc]
        steps.append(
            {"ok": True, "hash": hash_state(state), "events": len(r.events), "eventsHash": hash_state(r.events)}
        )
    return state, steps, committed, events


def describe_state(scenario: Scenario, state: HarvestState, with_text: bool = True) -> dict[str, object]:
    explanation = harvest.explain(state, scenario, None)
    return {
        "hash": hash_state(state),
        "status": state["status"],
        "tick": state["tick"],
        "paused": state["paused"],
        "metrics": harvest.metrics(state),
        "objectives": [
            {"id": o["id"], "actual": o["actual"], "met": o["met"]}
            for o in evaluate_objectives(harvest, scenario, state)
        ],
        "signals": harvest.signals(state, scenario),
        "predictionSignal": prediction_signal(scenario, state),
        **({"explanation": explanation} if with_text else {}),
        "explanationHash": hash_state(explanation),
        "invariants": harvest.invariants(state, scenario),
        "entitiesHash": hash_state(harvest.entities(state, scenario)),
    }
