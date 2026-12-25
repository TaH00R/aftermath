"""Semantic validation of authored content, after the JSON Schemas. A port of content/validate.ts.

It checks references, prerequisite cycles, reachability, probability tables, and that every scenario
can be initialised by its reducer. An empty list means the bundle is valid.
"""

from __future__ import annotations

import re
from collections.abc import Callable, Iterable

from .engine import PREDICTION_OUTCOMES
from .jsinterop import WHITESPACE, js_items, js_keys, js_sum, to_fixed, utf16_key
from .registry import module_for, supported_kinds
from .types import Assessment, ContentBundle, Intervention, Scenario, Signal

# Kinds whose engine exists in TypeScript only so far.
TYPESCRIPT_ONLY = {"blackout", "exchange"}

_BLANK = f"[{re.escape(WHITESPACE)}]*"
# The flags give the regular expression of the TypeScript source its meaning: ASCII word boundaries and case folding.
_EXECUTABLE = re.compile(
    rf"<{_BLANK}(script|iframe|object|embed)|javascript:|\bon[a-z]+{_BLANK}=", re.ASCII | re.IGNORECASE
)


def _near(a: float, b: float) -> bool:
    return abs(a - b) <= 1e-6


def _dupes(ids: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for i in ids:
        if i in seen:
            out.append(i)
        seen.add(i)
    return out


def _joined(xs: Iterable[str]) -> str:
    return ",".join(sorted(xs, key=utf16_key))


def _check_signal(where: str, sig: Signal, hyp_ids: list[str] | None, errs: list[str], concept_ids: set[str]) -> None:
    for outcome, m in js_items(sig.get("mastery") or {}):
        if outcome not in sig["outcomes"]:
            errs.append(f"{where}: mastery evidence for unknown outcome {outcome}")
        errs += [
            f"{where}: mastery evidence names unknown concept {c}" for c in m["conceptIds"] if c not in concept_ids
        ]
    count = len(sig["outcomes"])
    if len(set(sig["outcomes"])) != count:
        errs.append(f"{where}: duplicate outcomes")
    for h, row in js_items(sig["likelihoods"]):
        if len(row) != count:
            errs.append(f"{where}: row {h} has {len(row)} entries for {count} outcomes")
        if any(not 0 < p < 1 for p in row):
            errs.append(f"{where}: row {h} has a probability outside (0, 1)")
        if not _near(js_sum(row), 1):
            errs.append(f"{where}: row {h} sums to {to_fixed(js_sum(row), 6)}, expected 1")
    if hyp_ids is not None:
        errs += [f"{where}: no likelihood row for hypothesis {h}" for h in hyp_ids if sig["likelihoods"].get(h) is None]
        errs += [
            f"{where}: likelihood row for unknown hypothesis {h}"
            for h in js_keys(sig["likelihoods"])
            if h not in hyp_ids
        ]


def _walk_strings(value: object, path: str, visit: Callable[[str, str], None]) -> None:
    if isinstance(value, str):
        visit(value, path)
    elif isinstance(value, list):
        for i, v in enumerate(value):
            _walk_strings(v, f"{path}[{i}]", visit)
    elif isinstance(value, dict):
        for k, v in js_items(value):
            visit(k, f"{path}.<key>")
            _walk_strings(v, f"{path}.{k}", visit)


def _check_assessment(a: Assessment, concept_ids: set[str], errs: list[str]) -> None:
    w = f"assessment {a['id']}"
    errs += [f"{w}: unknown concept {c}" for c in a["conceptIds"] if c not in concept_ids]
    v = a["answerValidator"]
    option_ids: list[str] = []
    correct_option: str | None = None
    if v["type"] == "choice":
        option_ids = [o["id"] for o in v["options"]]
        correct_option = v["correct"]
        if _dupes(option_ids):
            errs.append(f"{w}: duplicate option ids")
        if correct_option not in option_ids:
            errs.append(f"{w}: correct option {correct_option} is not an option")
    elif v["type"] == "vector":
        if len(v["labels"]) != len(v["target"]):
            errs.append(f"{w}: {len(v['labels'])} labels for {len(v['target'])} targets")
        if "total" in v and js_sum(v["target"]) > v["total"] + 1e-9:
            errs.append(f"{w}: target sums above the stated total")
    if a["role"] == "transfer" and not a["independent"]:
        errs.append(f"{w}: transfer assessments must be independent")
    diagnostic = a.get("diagnostic")
    if diagnostic is not None:
        keys = js_keys(diagnostic["outcomes"])
        errs += [
            f'{w}: diagnostic key {k} is not an option, "correct" or "incorrect"'
            for k in keys
            if k not in ("correct", "incorrect", *option_ids)
        ]

        def covered(answer_key: str | None, correct: bool) -> bool:
            return (answer_key is not None and answer_key in keys) or ("correct" if correct else "incorrect") in keys

        if v["type"] == "choice":
            errs += [
                f"{w}: option {o} maps to no diagnostic outcome"
                for o in option_ids
                if not covered(o, o == correct_option)
            ]
        elif not covered(None, True) or not covered(None, False):
            errs.append(f'{w}: diagnostic needs both "correct" and "incorrect" outcomes')


def _check_intervention(i: Intervention, b: ContentBundle, concept_ids: set[str], errs: list[str]) -> None:
    w = f"intervention {i['id']}"
    errs += [f"{w}: unknown concept {c}" for c in [*i["targetConcepts"], *i["prerequisites"]] if c not in concept_ids]
    if "text" not in i["representations"]:
        errs.append(f'{w}: must offer a "text" representation (equivalent access)')
    _check_signal(f"{w} expectedObservations", i["expectedObservations"], None, errs, concept_ids)
    outcomes = i["expectedObservations"]["outcomes"]
    kind = i["kind"]
    if kind == "lab":
        lab = i.get("lab")
        if lab is None:
            errs.append(f"{w}: lab interventions need a lab spec")
        else:
            ids = [o["id"] for o in lab["prediction"]["options"]]
            if lab["prediction"]["correct"] not in ids:
                errs.append(f"{w}: correct prediction is not an option")
            # The outcome a lab reports is the chosen prediction option, so the two sets must be the same.
            if _joined(ids) != _joined(outcomes):
                errs.append(f"{w}: prediction option ids must equal expectedObservations outcomes")
    assessment_id = i.get("assessmentId")
    if kind in ("probe", "worked-example") and not assessment_id:
        errs.append(f"{w}: {kind} needs an assessmentId")
    if kind in ("clarification", "worked-example") and not i.get("body"):
        errs.append(f"{w}: {kind} needs body text")
    if assessment_id:
        a = next((x for x in b["assessments"] if x["id"] == assessment_id), None)
        diagnostic = a.get("diagnostic") if a is not None else None
        if a is None:
            errs.append(f"{w}: unknown assessment {assessment_id}")
        elif diagnostic is None:
            errs.append(f"{w}: assessment {a['id']} has no diagnostic mapping")
        else:
            expected = i["expectedObservations"]["id"]
            if diagnostic["signalId"] != expected:
                errs.append(f"{w}: assessment {a['id']} reports signal {diagnostic['signalId']}, expected {expected}")
            errs += [
                f"{w}: assessment {a['id']} maps to unknown outcome {o}"
                for _, o in js_items(diagnostic["outcomes"])
                if o not in outcomes
            ]


def _check_scenario(s: Scenario, b: ContentBundle, concept_ids: set[str], errs: list[str]) -> None:
    w = f"scenario {s['id']}"
    errs += [f"{w}: unknown concept {c}" for c in s["conceptIds"] if c not in concept_ids]
    own = set(s["conceptIds"])
    named = [
        *((o["id"], o["conceptIds"]) for o in s["objectives"]),
        *((t["metric"], t["conceptIds"]) for t in s["predictionTargets"]),
    ]
    errs += [
        f"{w}: {name} references concept {c} outside the scenario" for name, cs in named for c in cs if c not in own
    ]
    if _dupes(o["id"] for o in s["objectives"]):
        errs.append(f"{w}: duplicate objective ids")

    assessments = {a["id"]: a for a in b["assessments"]}
    errs += [f"{w}: unknown assessment {i}" for i in s["assessmentIds"] if i not in assessments]
    if not s["transferAssessmentIds"]:
        errs.append(f"{w}: every crisis needs at least one transfer assessment")
    for i in s["transferAssessmentIds"]:
        a = assessments.get(i)
        if a is None:
            errs.append(f"{w}: unknown transfer assessment {i}")
        elif a["role"] != "transfer":
            errs.append(f"{w}: {i} is listed as transfer but has role {a['role']}")

    d = s["diagnostics"]
    hypotheses = d["hypotheses"]
    hyp_ids = [h["id"] for h in hypotheses]
    if _dupes(hyp_ids):
        errs.append(f"{w}: duplicate hypothesis ids")
    priors = js_sum(h["prior"] for h in hypotheses)
    if not _near(priors, 1):
        errs.append(f"{w}: hypothesis priors sum to {to_fixed(priors, 6)}, expected 1")
    errs += [
        f'{w}: needs exactly one "{kind}" hypothesis'
        for kind in ("sound", "uncertain")
        if sum(1 for h in hypotheses if h["kind"] == kind) != 1
    ]
    if not any(h["kind"] == "barrier" for h in hypotheses):
        errs.append(f"{w}: needs at least one non-conceptual barrier hypothesis")
    for h in hypotheses:
        misconception_id = h.get("misconceptionId")
        if h["kind"] == "misconception":
            if not misconception_id or not any(m["id"] == misconception_id for m in b["misconceptions"]):
                errs.append(f"{w}: hypothesis {h['id']} needs a valid misconceptionId")
        elif misconception_id:
            errs.append(f"{w}: hypothesis {h['id']} is not a misconception but has a misconceptionId")
    if _dupes(g["id"] for g in d["signals"]):
        errs.append(f"{w}: duplicate signal ids")
    for g in d["signals"]:
        _check_signal(f"{w} signal {g['id']}", g, hyp_ids, errs, concept_ids)

    for intervention_id in s["interventionIds"]:
        intervention = next((x for x in b["interventions"] if x["id"] == intervention_id), None)
        if intervention is None:
            errs.append(f"{w}: unknown intervention {intervention_id}")
            continue
        errs += [
            f"{w}: intervention {intervention_id} addresses unknown hypothesis {h}"
            for h in intervention["hypothesisIds"]
            if h not in hyp_ids
        ]
        _check_signal(
            f"{w} intervention {intervention_id}", intervention["expectedObservations"], hyp_ids, errs, concept_ids
        )
    # Every hypothesis the learner can be told about needs at least one intervention that addresses it.
    offered = [
        x
        for i in s["interventionIds"]
        if (x := next((y for y in b["interventions"] if y["id"] == i), None)) is not None
    ]
    errs += [
        f"{w}: no intervention addresses hypothesis {h['id']}"
        for h in hypotheses
        if h["kind"] in ("misconception", "barrier") and not any(h["id"] in x["hypothesisIds"] for x in offered)
    ]

    if s["kind"] in TYPESCRIPT_ONLY:
        return  # this port has no engine for it; the TypeScript validator runs its engine checks
    if s["kind"] not in supported_kinds():
        errs.append(f"{w}: no simulation module for kind {s['kind']}")
        return
    mod = module_for(s)
    try:
        state = mod.init(s)
    except Exception as e:  # the TypeScript validator reports whatever the reducer throws
        errs.append(f"{w}: initial state rejected by the {s['kind']} reducer: {e}")
        return
    errs += [f"{w}: initial state violates invariant: {problem}" for problem in mod.invariants(state, s)]
    metrics = mod.metrics(state)
    errs += [
        f"{w}: objective {o['id']} uses unknown metric {o['metric']}"
        for o in s["objectives"]
        if o["metric"] not in metrics
    ]
    errs += [
        f"{w}: prediction target uses unknown metric {t['metric']}"
        for t in s["predictionTargets"]
        if t["metric"] not in metrics
    ]
    # The signals the reducer can emit need authored likelihood tables with exactly those outcomes.
    emitted = {**mod.signal_outcomes, f"{s['kind']}.prediction": PREDICTION_OUTCOMES}
    for signal_id, outcomes in emitted.items():
        sig = next((g for g in d["signals"] if g["id"] == signal_id), None)
        if sig is None:
            errs.append(f"{w}: reducer emits signal {signal_id} but the diagnostics define no likelihood table for it")
        elif _joined(sig["outcomes"]) != _joined(outcomes):
            errs.append(
                f"{w}: signal {signal_id} outcomes [{', '.join(sig['outcomes'])}] "
                f"differ from the reducer's [{', '.join(outcomes)}]"
            )


def validate_content(b: ContentBundle) -> list[str]:
    errs: list[str] = []
    concepts, scenarios, interventions, assessments = (
        b["concepts"],
        b["scenarios"],
        b["interventions"],
        b["assessments"],
    )
    concept_ids = {c["id"] for c in concepts}

    all_ids = [
        x["id"] for group in (concepts, scenarios, b["misconceptions"], interventions, assessments) for x in group
    ]
    errs += [f"duplicate id {i}" for i in _dupes(all_ids)]

    def refuse_markup(text: str, path: str) -> None:
        if _EXECUTABLE.search(text):
            errs.append(f"{path}: content must not contain executable markup")

    _walk_strings(b, "content", refuse_markup)

    # Concept graph: references, cycles, and BKT parameters that leave evidence informative.
    for c in concepts:
        errs += [f"concept {c['id']}: unknown prerequisite {p}" for p in c["prerequisites"] if p not in concept_ids]
        if c["bkt"]["guess"] + c["bkt"]["slip"] >= 1:
            errs.append(f"concept {c['id']}: guess + slip must be below 1 (otherwise evidence is uninformative)")
    by_id = {c["id"]: c for c in concepts}
    visited: dict[str, int] = {}

    def visit(concept_id: str, trail: list[str]) -> None:
        if visited.get(concept_id) == 2:
            return
        if visited.get(concept_id) == 1:
            errs.append(f"concept prerequisite cycle: {' -> '.join([*trail[trail.index(concept_id) :], concept_id])}")
            return
        visited[concept_id] = 1
        for p in by_id[concept_id]["prerequisites"]:
            if p in by_id:
                visit(p, [*trail, concept_id])
        visited[concept_id] = 2

    for c in concepts:
        visit(c["id"], [])

    for a in assessments:
        _check_assessment(a, concept_ids, errs)
    for i in interventions:
        _check_intervention(i, b, concept_ids, errs)
    for s in scenarios:
        _check_scenario(s, b, concept_ids, errs)

    # Misconceptions: references and evidence strings ("signalId:outcome").
    signal_outcomes: dict[str, set[str]] = {}
    for g in [
        *(g for s in scenarios for g in s["diagnostics"]["signals"]),
        *(i["expectedObservations"] for i in interventions),
    ]:
        signal_outcomes.setdefault(g["id"], set()).update(g["outcomes"])
    all_hyp_ids = {h["id"] for s in scenarios for h in s["diagnostics"]["hypotheses"]}
    for m in b["misconceptions"]:
        w = f"misconception {m['id']}"
        if m["conceptId"] not in concept_ids:
            errs.append(f"{w}: unknown concept {m['conceptId']}")
        for e in m["evidence"]:
            sig, outcome = (*e.split(":"), "")[:2]
            if not sig or not outcome or outcome not in signal_outcomes.get(sig, ()):
                errs.append(f"{w}: evidence {e} matches no signal outcome")
        errs += [f"{w}: unknown competing hypothesis {h}" for h in m["competingHypotheses"] if h not in all_hyp_ids]
        errs += [f"{w}: unknown probe {p}" for p in m["probes"] if not any(i["id"] == p for i in interventions)]

    # Reachability: nothing authored may be left without a use.
    used_concepts = {c for s in scenarios for c in s["conceptIds"]}
    assessed = {c for a in assessments for c in a["conceptIds"]} | {
        c for i in interventions if i["kind"] == "lab" for c in i["targetConcepts"]
    }
    for c in concepts:
        if c["id"] not in used_concepts:
            errs.append(f"concept {c['id']}: not used by any scenario")
        if c["id"] not in assessed:
            errs.append(f"concept {c['id']}: no assessment or lab gives evidence about it")
    used_assessments = {x for s in scenarios for x in [*s["assessmentIds"], *s["transferAssessmentIds"]]} | {
        i.get("assessmentId") for i in interventions
    }
    errs += [
        f"assessment {a['id']}: not referenced by any scenario or intervention"
        for a in assessments
        if a["id"] not in used_assessments
    ]
    used_interventions = {x for s in scenarios for x in s["interventionIds"]}
    errs += [
        f"intervention {i['id']}: not referenced by any scenario"
        for i in interventions
        if i["id"] not in used_interventions
    ]
    used_misconceptions = {h.get("misconceptionId") for s in scenarios for h in s["diagnostics"]["hypotheses"]}
    errs += [
        f"misconception {m['id']}: no hypothesis refers to it"
        for m in b["misconceptions"]
        if m["id"] not in used_misconceptions
    ]

    # Parallel forms (before and after): every group needs two forms with the same concepts and answer type.
    forms: dict[str, list[Assessment]] = {}
    for a in assessments:
        form = a.get("form")
        if form:
            forms.setdefault(form.split(":")[0], []).append(a)
    for group, members in forms.items():
        if len(members) < 2:
            errs.append(f"parallel form group {group}: needs at least two forms")
        first = members[0]
        errs += [
            f"parallel form group {group}: {m['id']} and {first['id']} must share concepts and answer type"
            for m in members[1:]
            if _joined(m["conceptIds"]) != _joined(first["conceptIds"])
            or m["answerValidator"]["type"] != first["answerValidator"]["type"]
        ]
    return errs
