"""The engine and the Harvest module, action by action, against the TypeScript fixtures."""

from __future__ import annotations

from typing import Any

import pytest

from aftermath.canonical import hash_state
from aftermath.engine import Branch, checkpoints, describe_action, diff_states, fork, replay, root_branch
from aftermath.harvest import harvest
from parity import assert_same, describe_state, load, play, scenario_of

FILES = {name: load(f"engine-{name}.json") for name in ("harvest", "harvest-retry")}


def each(section: str) -> list[Any]:
    return [
        pytest.param(name, item, id=f"{name}: {item.get('name', i)}")
        for name, data in FILES.items()
        for i, item in enumerate(data[section])
    ]


@pytest.mark.parametrize("name", FILES)
def test_initial_state(name: str) -> None:
    data, scenario = FILES[name], scenario_of(name)
    state = harvest.init(scenario)
    assert (data["scenarioId"], data["scenarioVersion"], data["seed"]) == (
        scenario["id"],
        scenario["version"],
        scenario["seed"],
    )
    assert_same(
        {**describe_state(scenario, state), "state": state, "entities": harvest.entities(state, scenario)},
        data["initial"],
    )


@pytest.mark.parametrize(("name", "case"), each("cases"))
def test_every_action_and_the_final_state(name: str, case: Any) -> None:
    scenario = scenario_of(name)
    state, steps, committed, _ = play(scenario, case["actions"])
    assert_same(steps, case["steps"])
    final = {**describe_state(scenario, state, "explanation" in case["final"]), "committedSignals": committed}
    assert_same({**final, **({"state": state} if "state" in case["final"] else {})}, case["final"])


def test_the_fixtures_exercise_every_reject_code_and_phase() -> None:
    steps = [s for data in FILES.values() for case in data["cases"] for s in case["steps"]]
    assert {s["code"] for s in steps if not s["ok"]} == {
        "bad-params",
        "unknown-action",
        "unknown-target",
        "wrong-phase",
        "insufficient-resource",
    }
    assert sum(1 for s in steps if s["ok"]) > 1000
    assert {case["final"]["status"] for data in FILES.values() for case in data["cases"]} == {
        "planning",
        "running",
        "complete",
    }


@pytest.mark.parametrize(("name", "case"), each("events"))
def test_events(name: str, case: Any) -> None:
    actions = next(c["actions"] for c in FILES[name]["cases"] if c["name"] == case["name"])
    assert_same(play(scenario_of(name), actions)[3], case["events"])


@pytest.mark.parametrize(("name", "case"), each("entities"))
def test_entity_descriptions(name: str, case: Any) -> None:
    scenario = scenario_of(name)
    assert_same(harvest.entities(replay(harvest, scenario, case["actions"]).state, scenario), case["entities"])


@pytest.mark.parametrize(("name", "case"), each("describeAction"))
def test_action_labels(name: str, case: Any) -> None:
    assert describe_action(case["action"]) == case["label"]


@pytest.mark.parametrize(("name", "case"), each("replays"))
def test_replay(name: str, case: Any) -> None:
    r = replay(harvest, scenario_of(name), case["actions"])
    result = {
        "rejected": r.rejected,
        "hashes": r.hashes,
        "events": len(r.events),
        "eventsHash": hash_state(r.events),
        "finalHash": hash_state(r.state),
    }
    assert_same(result, {k: case[k] for k in result})


@pytest.mark.parametrize("name", FILES)
def test_root_branches(name: str) -> None:
    assert_same(root_branch(), FILES[name]["branches"]["root"])
    assert_same(root_branch("line-2"), FILES[name]["branches"]["namedRoot"])


@pytest.mark.parametrize(
    ("name", "case"),
    [pytest.param(n, c, id=f"{n}: {c['name']}") for n, d in FILES.items() for c in d["branches"]["forks"]],
)
def test_fork(name: str, case: Any) -> None:
    scenario = scenario_of(name)
    parent: Branch = {
        "id": case["parent"]["id"],
        "parentId": None,
        "forkIndex": 0,
        "label": "",
        "actions": case["parent"]["actions"],
    }
    branch = fork(parent, case["atIndex"], case["id"], case["label"])
    inherited = list(branch["actions"])
    branch["actions"] += case["extra"]
    assert_same({k: v for k, v in branch.items() if k != "actions"}, case["branch"])
    assert len(inherited) == case["inherited"]
    assert parent["actions"] == case["parent"]["actions"]
    hashes = {
        key: hash_state(replay(harvest, scenario, actions).state)
        for key, actions in (("hashAtFork", inherited), ("hash", branch["actions"]), ("parentHash", parent["actions"]))
    }
    assert hashes == {k: case[k] for k in hashes}


@pytest.mark.parametrize(
    ("name", "case"),
    [pytest.param(n, c, id=f"{n}: {c['atIndex']}") for n, d in FILES.items() for c in d["branches"]["refused"]],
)
def test_fork_refuses_an_index_outside_the_parent(name: str, case: Any) -> None:
    parent: Branch = {**root_branch(), "actions": [{"type": "step"}] * case["parentActions"]}
    with pytest.raises(ValueError, match="fork index") as raised:
        fork(parent, case["atIndex"], "x", "bad")
    assert str(raised.value) == case["error"]


@pytest.mark.parametrize(("name", "case"), each("checkpoints"))
def test_checkpoints(name: str, case: Any) -> None:
    assert_same(checkpoints(harvest, scenario_of(name), case["actions"]), case["checkpoints"])


@pytest.mark.parametrize(("name", "case"), each("diffs"))
def test_state_diffs(name: str, case: Any) -> None:
    scenario = scenario_of(name)
    a, b = (replay(harvest, scenario, case[k]).state for k in ("a", "b"))
    assert_same(diff_states(harvest, scenario, a, b), case["diff"])
