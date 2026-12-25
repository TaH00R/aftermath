"""Harvest: a reservoir feeds fields with unequal demand. A port of packages/simulation/src/harvest.ts.

yield = floor(potential * min(water satisfaction, nutrient satisfaction)); water above demand runs off.
"""

from __future__ import annotations

from typing import Literal, TypedDict, cast

from .engine import reject
from .jsinterop import UNDEFINED, as_int, js_number, js_round, js_string
from .types import BaseState, DomainEvent, Entity, Fact, GameplaySignal, Scenario, ScenarioModule, Ticked, Transition

# Products of two quantities stay below 2**53, so the doubles of the TypeScript engine are exact too.
QUANTITY_LIMIT = 90_000_000
_FIELD_NUMBERS = ("waterDemand", "nutrientNeed", "nutrientBase", "potentialYield")


class Field(TypedDict):
    id: str
    name: str
    crop: str
    waterDemand: int
    nutrientNeed: int
    nutrientBase: int
    potentialYield: int
    waterAllocated: int
    compostAllocated: int
    waterDelivered: int
    waterUsed: int
    runoff: int
    progress: int


class Reservoir(TypedDict):
    capacity: int
    initial: int
    volume: int


class CompostStore(TypedDict):
    initial: int
    available: int


class HarvestState(BaseState):
    reservoir: Reservoir
    compost: CompostStore
    fields: list[Field]


def _quantity(value: object, name: str, least: int = 0) -> int:
    n = as_int(value)
    if n is None or not least <= n <= QUANTITY_LIMIT:
        raise ValueError(f"harvest: {name} must be an integer from {least} to {QUANTITY_LIMIT}")
    return n


def init_harvest(scenario: Scenario) -> HarvestState:
    init = scenario["initialState"]
    ticks = as_int(js_number(scenario["rules"].get("ticksPerSeason", UNDEFINED)))
    if ticks is None or ticks < 1:
        raise ValueError("harvest: rules.ticksPerSeason must be a positive integer")
    authored = init.get("fields")
    if not isinstance(authored, list) or not authored or not all(isinstance(f, dict) for f in authored):
        raise ValueError("harvest: initialState.fields must be a list of at least one field")
    for f in authored:
        for k in _FIELD_NUMBERS:
            n = as_int(f.get(k))
            if n is None or n < 0:
                raise ValueError(
                    f"harvest: field {js_string(f.get('id', UNDEFINED))}.{k} must be a non-negative integer"
                )
        if f["waterDemand"] == 0 or f["nutrientNeed"] == 0:
            raise ValueError(f"harvest: field {js_string(f.get('id', UNDEFINED))} demand and need must be > 0")
    # The checks below are not in the TypeScript engine, which fails later or computes NaN on such content.
    reservoir, compost = init.get("reservoir"), init.get("compost")
    if not isinstance(reservoir, dict) or not isinstance(compost, dict):
        raise ValueError("harvest: initialState needs a reservoir and a compost store")
    volume = _quantity(reservoir.get("volume"), "reservoir.volume")
    available = _quantity(compost.get("available"), "compost.available")
    fields: list[Field] = []
    for f in authored:
        if not all(isinstance(f.get(k), str) for k in ("id", "name", "crop")):
            raise ValueError("harvest: every field needs a text id, name and crop")
        numbers = {
            k: _quantity(f[k], f"field {f['id']}.{k}", 1 if k == "potentialYield" else 0) for k in _FIELD_NUMBERS
        }
        fields.append(
            cast(
                Field,
                {
                    **f,
                    **numbers,
                    "waterAllocated": 0,
                    "compostAllocated": 0,
                    "waterDelivered": 0,
                    "waterUsed": 0,
                    "runoff": 0,
                    "progress": 0,
                },
            )
        )
    return {
        "kind": "harvest",
        "scenarioId": scenario["id"],
        "scenarioVersion": scenario["version"],
        "seed": scenario["seed"],
        "tick": 0,
        "maxTicks": _quantity(ticks, "rules.ticksPerSeason", 1),
        "status": "planning",
        "paused": False,
        "predictions": [],
        "resolved": [],
        "inspected": [],
        "reservoir": {
            "capacity": _quantity(reservoir.get("capacity"), "reservoir.capacity", 1),
            "initial": volume,
            "volume": volume,
        },
        "compost": {"initial": available, "available": available},
        "fields": fields,
    }


def total_allocated(s: HarvestState) -> int:
    return sum(f["waterAllocated"] for f in s["fields"])


def total_compost(s: HarvestState) -> int:
    return sum(f["compostAllocated"] for f in s["fields"])


def limiting_fraction(f: Field, water: int) -> tuple[int, int]:
    """The limiting satisfaction as an exact fraction."""
    w = (min(water, f["waterDemand"]), f["waterDemand"])
    n = (min(f["nutrientBase"] + f["compostAllocated"], f["nutrientNeed"]), f["nutrientNeed"])
    return w if w[0] * n[1] <= n[0] * w[1] else n


def limiting_factor(f: Field) -> Literal["water", "nutrients", "none"]:
    ws = min(f["waterAllocated"], f["waterDemand"]) * f["nutrientNeed"]
    ns = min(f["nutrientBase"] + f["compostAllocated"], f["nutrientNeed"]) * f["waterDemand"]
    if ws == ns:
        return "none" if ws == f["waterDemand"] * f["nutrientNeed"] else "water"
    return "water" if ws < ns else "nutrients"


def projected_yield(f: Field) -> int:
    """The final yield of a field if the plan runs to the end."""
    num, den = limiting_fraction(f, f["waterAllocated"])
    return f["potentialYield"] * num // den


def _domain(state: HarvestState, action: dict[str, object], scenario: Scenario) -> Transition[HarvestState] | None:
    kind = action["type"]
    if kind not in ("allocate", "compost", "clear"):
        return None
    if state["status"] != "planning":
        return reject(state, "wrong-phase", "Allocations are fixed once the season starts. Reset to change them.")
    tick = state["tick"]
    if kind == "clear":
        cleared: HarvestState = {
            **state,
            "compost": {**state["compost"], "available": state["compost"]["initial"]},
            "fields": [{**f, "waterAllocated": 0, "compostAllocated": 0} for f in state["fields"]],
        }
        return Transition(True, cleared, [{"type": "cleared", "tick": tick, "data": {}}])
    field_id = action.get("fieldId", UNDEFINED)
    field = next((f for f in state["fields"] if f["id"] == field_id), None)
    if field is None:
        return reject(state, "unknown-target", f"No field {js_string(field_id)}.")
    if kind == "allocate":
        liters = as_int(action.get("liters"))
        if liters is None or liters < 0:
            return reject(state, "bad-params", "Water must be a whole number of litres, 0 or more.")
        volume = state["reservoir"]["volume"]
        others = total_allocated(state) - field["waterAllocated"]
        if others + liters > volume:
            message = (
                f"The reservoir holds {volume} L; {others} L is already allocated, "
                f"so {field['name']} can get at most {volume - others} L."
            )
            return reject(state, "insufficient-resource", message)
        watered: HarvestState = {
            **state,
            "fields": [{**f, "waterAllocated": liters} if f["id"] == field["id"] else f for f in state["fields"]],
        }
        return Transition(
            True, watered, [{"type": "allocated", "tick": tick, "data": {"fieldId": field["id"], "liters": liters}}]
        )
    units = as_int(action.get("units"))
    if units is None or units < 0:
        return reject(state, "bad-params", "Compost must be a whole number of units, 0 or more.")
    initial = state["compost"]["initial"]
    others = total_compost(state) - field["compostAllocated"]
    if others + units > initial:
        return reject(
            state, "insufficient-resource", f"Only {initial - others} compost units are left for {field['name']}."
        )
    fed: HarvestState = {
        **state,
        "compost": {**state["compost"], "available": initial - others - units},
        "fields": [{**f, "compostAllocated": units} if f["id"] == field["id"] else f for f in state["fields"]],
    }
    return Transition(
        True, fed, [{"type": "composted", "tick": tick, "data": {"fieldId": field["id"], "units": units}}]
    )


def _tick(state: HarvestState, scenario: Scenario) -> Ticked[HarvestState]:
    t = state["tick"] + 1
    drawn = 0
    events: list[DomainEvent] = []
    fields: list[Field] = []
    for f in state["fields"]:
        cumulative = f["waterAllocated"] * t // state["maxTicks"]
        drawn += cumulative - f["waterDelivered"]
        used = min(cumulative, f["waterDemand"])
        runoff = cumulative - used
        num, den = limiting_fraction(f, used)
        if runoff > f["runoff"] and f["runoff"] == 0:
            events.append({"type": "runoff-started", "tick": t, "data": {"fieldId": f["id"], "liters": runoff}})
        fields.append(
            {
                **f,
                "waterDelivered": cumulative,
                "waterUsed": used,
                "runoff": runoff,
                "progress": f["potentialYield"] * num // den,
            }
        )
    reservoir: Reservoir = {**state["reservoir"], "volume": state["reservoir"]["volume"] - drawn}
    return Ticked({**state, "fields": fields, "reservoir": reservoir}, events)


def _metrics(s: HarvestState) -> dict[str, int]:
    fields = s["fields"]
    m = {
        "totalYield": sum(f["progress"] for f in fields),
        "projectedYield": sum(projected_yield(f) for f in fields),
        "runoff": sum(f["runoff"] for f in fields),
        "projectedRunoff": sum(max(0, f["waterAllocated"] - f["waterDemand"]) for f in fields),
        "reservoirRemaining": s["reservoir"]["volume"],
        "waterAllocated": total_allocated(s),
        "compostUsed": total_compost(s),
    }
    for f in fields:
        m[f"field:{f['id']}:yield"] = f["progress"]
        m[f"field:{f['id']}:projectedYield"] = projected_yield(f)
    m["minFieldPct"] = min(projected_yield(f) * 100 // f["potentialYield"] for f in fields)
    return m


def _entities(s: HarvestState, scenario: Scenario) -> list[Entity]:
    r = s["reservoir"]
    compost = s["compost"]
    allocated = total_allocated(s)
    pct = js_round(r["volume"] * 100 / r["capacity"])
    out: list[Entity] = [
        {
            "id": "reservoir",
            "kind": "reservoir",
            "label": "Reservoir",
            "summary": f"Reservoir holds {r['volume']} of {r['capacity']} litres ({pct}%). "
            f"{allocated} L allocated, {r['initial'] - allocated} L unallocated.",
            "status": "critical" if pct < 20 else "warning" if pct < 50 else "ok",
            "statusText": "▲ Low" if pct < 20 else "◆ Falling" if pct < 50 else "● Stable",
            "facts": [
                {"label": "Volume", "value": f"{r['volume']} L"},
                {"label": "Allocated", "value": f"{allocated} L"},
            ],
        },
        {
            "id": "compost",
            "kind": "store",
            "label": "Compost store",
            "summary": f"Compost store: {compost['available']} of {compost['initial']} nutrient units unassigned.",
            "status": "ok",
            "statusText": "● Available",
            "facts": [{"label": "Unassigned", "value": f"{compost['available']} units"}],
        },
    ]
    done = s["status"] == "complete"
    for f in s["fields"]:
        nutrients = f["nutrientBase"] + f["compostAllocated"]
        given = (
            f"{f['name']} ({f['crop']}) needs {f['waterDemand']} L of water and {f['nutrientNeed']} nutrient units "
            f"for a full harvest of {f['potentialYield']} kg; "
            f"it has {f['waterAllocated']} L allocated and {nutrients} nutrient units."
        )
        facts: list[Fact] = [
            {"label": "Water allocated", "value": f"{f['waterAllocated']} L"},
            {"label": "Water demand", "value": f"{f['waterDemand']} L"},
            {"label": "Nutrients", "value": f"{nutrients} / {f['nutrientNeed']} units"},
            {"label": "Full harvest", "value": f"{f['potentialYield']} kg"},
        ]
        if s["status"] == "planning":
            # Before the season a field states what is given and chosen, never the projection: the learner predicts.
            out.append(
                {
                    "id": f["id"],
                    "kind": "field",
                    "label": f["name"],
                    "summary": given,
                    "status": "inactive",
                    "statusText": "○ Waiting",
                    "facts": facts,
                }
            )
            continue
        limit = limiting_factor(f)
        projected = projected_yield(f)
        share = projected * 100 // f["potentialYield"]
        growth = (
            f"Harvest {f['progress']} of {f['potentialYield']} kg."
            if done
            else f"{f['progress']} kg grown so far, heading for {projected} of {f['potentialYield']} kg."
        )
        spill = (
            f" {f['waterAllocated'] - f['waterDemand']} L {'ran' if done else 'runs'} off unused."
            if f["waterAllocated"] > f["waterDemand"]
            else ""
        )
        out.append(
            {
                "id": f["id"],
                "kind": "field",
                "label": f["name"],
                "summary": f"{given} "
                + ("Neither water nor nutrients limit it. " if limit == "none" else f"Growth is limited by {limit}. ")
                + growth
                + spill,
                "status": "ok" if share >= 90 else "warning" if share >= 50 else "critical",
                "statusText": "● Thriving" if share >= 90 else "◆ Stressed" if share >= 50 else "▲ Failing",
                "facts": [
                    *facts,
                    {"label": "Limiting factor", "value": limit},
                    {"label": "Harvest", "value": f"{f['progress']} kg"},
                    {"label": "Runoff", "value": f"{f['runoff']} L"},
                ],
            }
        )
    return out


def harvest_signals(s: HarvestState, scenario: Scenario | None = None) -> list[GameplaySignal]:
    """Classify the committed plan into the outcomes of the diagnostic signals in content/scenarios/harvest.json."""
    fields = s["fields"]
    total = total_allocated(s)
    demand_sum = sum(f["waterDemand"] for f in fields)
    # The starting volume, not what is left: the plan reads the same before, during and after the run.
    usable = min(s["reservoir"]["initial"], demand_sum)
    mean = total / len(fields)
    is_equal = total > 0 and all(abs(f["waterAllocated"] - mean) <= max(5, mean * 0.03) for f in fields)
    is_proportional = all(
        abs(f["waterAllocated"] - f["waterDemand"] * usable / demand_sum) <= max(5, f["waterDemand"] * 0.05)
        for f in fields
    )
    if is_proportional:
        allocation = "proportional"
    elif is_equal:
        allocation = "equal"
    elif any(f["waterAllocated"] > f["waterDemand"] * 1.05 for f in fields):
        allocation = "over-demand"
    elif total < usable * 0.9:
        allocation = "under-total"
    else:
        allocation = "other"

    deficit = [f for f in fields if f["nutrientBase"] < f["nutrientNeed"]]
    compost_total = total_compost(s)
    if not deficit:
        compost = "other"
    elif compost_total == 0:
        compost = "none"
    elif sum(f["compostAllocated"] for f in deficit) * 10 >= compost_total * 8:
        compost = "limiting-field"
    else:
        compost = "spread" if sum(1 for f in fields if f["compostAllocated"] > 0) >= 2 else "other"
    return [
        {"signalId": "harvest.allocation", "outcome": allocation},
        {"signalId": "harvest.compost", "outcome": compost},
    ]


def _explain(s: HarvestState, scenario: Scenario, topic: str | None) -> list[str]:
    lines: list[str] = []
    for f in [x for x in s["fields"] if x["id"] == topic] if topic else s["fields"]:
        w_pct = min(f["waterAllocated"], f["waterDemand"]) * 100 // f["waterDemand"]
        n_pct = min(f["nutrientBase"] + f["compostAllocated"], f["nutrientNeed"]) * 100 // f["nutrientNeed"]
        limit = limiting_factor(f)
        lines.append(
            f"{f['name']}: water covers {w_pct}% of demand, nutrients cover {n_pct}% of need. "
            + (
                f"Both are fully met, so it reaches its potential of {f['potentialYield']} kg."
                if limit == "none"
                else f"The smaller share ({min(w_pct, n_pct)}%, {limit}) sets growth, "
                f"so the harvest is about {projected_yield(f)} kg."
            )
            + (
                f" Extra water above {f['waterDemand']} L runs off and adds nothing."
                if f["waterAllocated"] > f["waterDemand"]
                else ""
            )
        )
    if not topic:
        lines += [f"Model note: {x}" for x in scenario["simplifications"]]
    return lines


def _invariants(s: HarvestState, scenario: Scenario) -> list[str]:
    errs: list[str] = []
    reservoir = s["reservoir"]
    if reservoir["volume"] + sum(f["waterDelivered"] for f in s["fields"]) != reservoir["initial"]:
        errs.append("water conservation violated")
    if reservoir["volume"] < 0:
        errs.append("negative reservoir")
    if total_allocated(s) > reservoir["initial"]:
        errs.append("over-allocation")
    if total_compost(s) + s["compost"]["available"] != s["compost"]["initial"]:
        errs.append("compost conservation violated")
    for f in s["fields"]:
        if f["waterUsed"] + f["runoff"] != f["waterDelivered"]:
            errs.append(f"{f['id']}: used + runoff != delivered")
        if f["waterUsed"] > f["waterDemand"]:
            errs.append(f"{f['id']}: used above demand")
        if f["progress"] > f["potentialYield"] or f["progress"] < 0:
            errs.append(f"{f['id']}: progress out of bounds")
        if f["waterDelivered"] > f["waterAllocated"]:
            errs.append(f"{f['id']}: delivered above allocation")
    return errs


harvest: ScenarioModule[HarvestState] = ScenarioModule(
    kind="harvest",
    init=init_harvest,
    domain=_domain,
    tick=_tick,
    metrics=_metrics,
    entities=_entities,
    signals=harvest_signals,
    signal_outcomes={
        "harvest.allocation": ("proportional", "equal", "over-demand", "under-total", "other"),
        "harvest.compost": ("limiting-field", "spread", "none", "other"),
    },
    explain=_explain,
    invariants=_invariants,
)
