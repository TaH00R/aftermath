"""One reducer module per scenario kind. Authored content selects a kind; it cannot add code."""

from __future__ import annotations

from typing import Any

from .harvest import harvest
from .types import Scenario, ScenarioModule

_modules: dict[str, ScenarioModule[Any]] = {harvest.kind: harvest}


def register_module(mod: ScenarioModule[Any]) -> None:
    _modules[mod.kind] = mod


def module_for(scenario: Scenario) -> ScenarioModule[Any]:
    mod = _modules.get(scenario["kind"])
    if mod is None:
        raise ValueError(f"no simulation module for kind {scenario['kind']}")
    return mod


def supported_kinds() -> list[str]:
    return list(_modules)
