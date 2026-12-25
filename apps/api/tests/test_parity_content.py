"""Content loading and validation against the TypeScript fixtures."""

from __future__ import annotations

from typing import Any

import pytest

from aftermath.canonical import hash_state
from aftermath.content import CONTENT_DIR, FOLDERS, resolve_variants, schema_validators
from aftermath.harvest import harvest
from aftermath.validate import validate_content
from parity import apply_patch, assert_same, content, load

FIXTURE = load("content.json")


def test_the_authored_content_loads_without_errors() -> None:
    assert {folder: len(content()[folder]) for folder in FOLDERS} == FIXTURE["counts"]  # type: ignore[literal-required]


@pytest.mark.parametrize("case", FIXTURE["semantic"], ids=lambda c: c["name"])
def test_semantic_validation_messages(case: Any) -> None:
    assert validate_content(apply_patch(content(), case["patch"])) == case["errors"]


@pytest.mark.parametrize("case", FIXTURE["schema"], ids=lambda c: c["name"])
def test_schema_verdicts(case: Any) -> None:
    """Which items the JSON Schemas refuse. Messages differ between validators, so only the verdict is compared."""
    bundle = apply_patch(content(), case["patch"])
    checks = schema_validators(CONTENT_DIR / "schemas")
    refused = [
        f"{folder}[{index}]"
        for folder in FOLDERS
        for index, item in enumerate(bundle[folder])
        if not checks[folder].is_valid(item)
    ]
    assert refused == case["refused"]


def test_resolved_variants() -> None:
    for scenario in content()["scenarios"]:
        expected = FIXTURE["variants"]["resolved"][scenario["id"]]
        actual = {
            "variantOf": scenario.get("variantOf"),
            "independent": scenario.get("independent"),
            "keys": list(scenario),
            # The Python port has the Harvest engine only.
            "initialHash": hash_state(harvest.init(scenario)) if scenario["kind"] == "harvest" else None,
        }
        assert_same(actual, expected)
    assert len(content()["scenarios"]) == len(FIXTURE["variants"]["resolved"])


@pytest.mark.parametrize("case", FIXTURE["variants"]["cases"], ids=lambda c: c["name"])
def test_variant_resolution(case: Any) -> None:
    if "error" in case:
        with pytest.raises(ValueError, match="variantOf") as raised:
            resolve_variants(case["raw"])
        assert str(raised.value) == case["error"]
    else:
        resolved: Any = resolve_variants(case["raw"])
        assert_same(resolved, case["resolved"])
        assert [list(s) for s in resolved] == [list(s) for s in case["resolved"]]
