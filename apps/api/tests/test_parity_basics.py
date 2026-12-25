"""Canonical JSON, hashing, random numbers and the JavaScript built-ins, against the TypeScript fixtures."""

from __future__ import annotations

from typing import Any

import pytest

from aftermath.canonical import canonical_json, fnv1a64, hash_state
from aftermath.jsinterop import js_keys, js_number, js_round, js_string, number_string, to_fixed, utf16_key
from aftermath.rng import mulberry32, rand_int
from parity import PARITY_DIR, load

CANONICAL = load("canonical.json")
JS = load("js-semantics.json")

# Every section of every fixture file, and the test module that reproduces it.
COVERED = {
    "canonical.json": {"canonical", "rejected", "fnv1a64", "mulberry32", "randInt"},
    "js-semantics.json": {"toString", "toNumber", "toFixed6", "round", "sort", "keyOrder"},
    "engine-harvest.json": {
        "scenarioId",
        "scenarioVersion",
        "seed",
        "initial",
        "cases",
        "events",
        "entities",
        "describeAction",
        "replays",
        "branches",
        "checkpoints",
        "diffs",
    },
    "engine-harvest-retry.json": {
        "scenarioId",
        "scenarioVersion",
        "seed",
        "initial",
        "cases",
        "events",
        "entities",
        "describeAction",
        "replays",
        "branches",
        "checkpoints",
        "diffs",
    },
    "evidence.json": {"runs", "answers", "labs", "selfReports"},
    "learner.json": {"logs", "bkt", "errors"},
    "director.json": {"signals", "diagnoses", "cases"},
    "answers.json": {"assessments"},
    "content.json": {"counts", "semantic", "schema", "variants"},
}


def test_every_fixture_section_has_a_test() -> None:
    assert {p.name for p in PARITY_DIR.iterdir()} == set(COVERED)
    for name, sections in COVERED.items():
        assert set(load(name)) - {"generatedBy", "description"} == sections, name


@pytest.mark.parametrize("case", CANONICAL["canonical"], ids=lambda c: c["name"])
def test_canonical_json_and_hash(case: Any) -> None:
    assert canonical_json(case["value"]) == case["canonical"]
    assert hash_state(case["value"]) == case["hash"]


@pytest.mark.parametrize("case", CANONICAL["rejected"], ids=lambda c: c["name"])
def test_canonical_json_refuses_other_numbers(case: Any) -> None:
    with pytest.raises(ValueError, match="non-integer") as raised:
        canonical_json(case["value"])
    assert str(raised.value) == case["error"]


@pytest.mark.parametrize("case", CANONICAL["fnv1a64"], ids=lambda c: c["hash"])
def test_fnv1a64(case: Any) -> None:
    assert fnv1a64(case["text"]) == case["hash"]


@pytest.mark.parametrize("case", CANONICAL["mulberry32"], ids=lambda c: str(c["seed"]))
def test_mulberry32(case: Any) -> None:
    rand = mulberry32(case["seed"])
    floats = [rand() for _ in case["floats"]]
    assert floats == case["floats"]
    assert [x * 4294967296 for x in floats] == case["uint32"]


@pytest.mark.parametrize("case", CANONICAL["randInt"], ids=lambda c: f"{c['lo']}..{c['hi']}")
def test_rand_int(case: Any) -> None:
    rand = mulberry32(case["seed"])
    assert [rand_int(rand, case["lo"], case["hi"]) for _ in case["values"]] == case["values"]


@pytest.mark.parametrize("case", JS["toString"], ids=lambda c: repr(c["value"]))
def test_string_of_a_value(case: Any) -> None:
    assert js_string(case["value"]) == case["string"]


@pytest.mark.parametrize("case", JS["toNumber"], ids=lambda c: ascii(c["value"]))
def test_number_of_a_value(case: Any) -> None:
    assert number_string(js_number(case["value"])) == case["string"]


@pytest.mark.parametrize("case", JS["toFixed6"], ids=lambda c: repr(c["value"]))
def test_to_fixed(case: Any) -> None:
    assert to_fixed(case["value"], 6) == case["string"]


@pytest.mark.parametrize("case", JS["round"], ids=lambda c: repr(c["value"]))
def test_round(case: Any) -> None:
    assert js_round(case["value"]) == case["rounded"]


def test_default_sort_order_is_by_utf16_code_unit() -> None:
    assert sorted(JS["sort"]["input"], key=utf16_key) == JS["sort"]["sorted"]


def test_object_key_order() -> None:
    assert js_keys(dict.fromkeys(JS["keyOrder"]["inserted"], 1)) == JS["keyOrder"]["enumerated"]
