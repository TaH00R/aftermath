import type { Assessment, ContentBundle, Intervention, Scenario, Signal } from "@aftermath/contracts";
import { PREDICTION_OUTCOMES } from "../engine.js";
import { moduleFor, supportedKinds } from "../registry.js";

/**
 * Semantic validation of authored content (runs after JSON Schema validation).
 * Checks references, prerequisite cycles, reachability (no orphaned content),
 * probability tables, and that every scenario can be initialised by its reducer.
 * Returns a list of human-readable errors; an empty list means the bundle is valid.
 */

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const EXECUTABLE = /<\s*(script|iframe|object|embed)|javascript:|\bon[a-z]+\s*=/i;

function dupes(ids: string[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
}

function checkSignal(where: string, sig: Signal, hypIds: string[] | null, errs: string[], conceptIds?: ReadonlySet<string>): void {
  for (const [outcome, m] of Object.entries(sig.mastery ?? {})) {
    if (!sig.outcomes.includes(outcome)) errs.push(`${where}: mastery evidence for unknown outcome ${outcome}`);
    for (const c of m.conceptIds) if (conceptIds && !conceptIds.has(c)) errs.push(`${where}: mastery evidence names unknown concept ${c}`);
  }
  if (new Set(sig.outcomes).size !== sig.outcomes.length) errs.push(`${where}: duplicate outcomes`);
  for (const [h, row] of Object.entries(sig.likelihoods)) {
    if (row.length !== sig.outcomes.length)
      errs.push(`${where}: row ${h} has ${row.length} entries for ${sig.outcomes.length} outcomes`);
    if (row.some((p) => !(p > 0 && p < 1))) errs.push(`${where}: row ${h} has a probability outside (0, 1)`);
    if (!near(sum(row), 1)) errs.push(`${where}: row ${h} sums to ${sum(row).toFixed(6)}, expected 1`);
  }
  if (hypIds) {
    for (const h of hypIds) if (!sig.likelihoods[h]) errs.push(`${where}: no likelihood row for hypothesis ${h}`);
    for (const h of Object.keys(sig.likelihoods)) if (!hypIds.includes(h)) errs.push(`${where}: likelihood row for unknown hypothesis ${h}`);
  }
}

function walkStrings(value: unknown, path: string, visit: (s: string, path: string) => void): void {
  if (typeof value === "string") visit(value, path);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, `${path}[${i}]`, visit));
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      visit(k, `${path}.<key>`);
      walkStrings(v, `${path}.${k}`, visit);
    }
}

function checkAssessment(a: Assessment, conceptIds: Set<string>, errs: string[]): void {
  const w = `assessment ${a.id}`;
  for (const c of a.conceptIds) if (!conceptIds.has(c)) errs.push(`${w}: unknown concept ${c}`);
  const v = a.answerValidator;
  if (v.type === "choice") {
    const ids = v.options.map((o) => o.id);
    if (dupes(ids).length) errs.push(`${w}: duplicate option ids`);
    if (!ids.includes(v.correct)) errs.push(`${w}: correct option ${v.correct} is not an option`);
  } else if (v.type === "vector") {
    if (v.labels.length !== v.target.length) errs.push(`${w}: ${v.labels.length} labels for ${v.target.length} targets`);
    if (v.total !== undefined && sum(v.target) > v.total + 1e-9) errs.push(`${w}: target sums above the stated total`);
  }
  if (a.role === "transfer" && !a.independent) errs.push(`${w}: transfer assessments must be independent`);
  if (a.diagnostic) {
    const keys = Object.keys(a.diagnostic.outcomes);
    const optionIds = v.type === "choice" ? v.options.map((o) => o.id) : [];
    for (const k of keys)
      if (k !== "correct" && k !== "incorrect" && !optionIds.includes(k)) errs.push(`${w}: diagnostic key ${k} is not an option, "correct" or "incorrect"`);
    const covered = (answerKey: string | null, correct: boolean) =>
      (answerKey !== null && keys.includes(answerKey)) || keys.includes(correct ? "correct" : "incorrect");
    if (v.type === "choice") {
      for (const o of optionIds) if (!covered(o, o === v.correct)) errs.push(`${w}: option ${o} maps to no diagnostic outcome`);
    } else if (!covered(null, true) || !covered(null, false)) errs.push(`${w}: diagnostic needs both "correct" and "incorrect" outcomes`);
  }
}

function checkIntervention(i: Intervention, b: ContentBundle, conceptIds: Set<string>, errs: string[]): void {
  const w = `intervention ${i.id}`;
  for (const c of [...i.targetConcepts, ...i.prerequisites]) if (!conceptIds.has(c)) errs.push(`${w}: unknown concept ${c}`);
  if (!i.representations.includes("text")) errs.push(`${w}: must offer a "text" representation (equivalent access)`);
  checkSignal(`${w} expectedObservations`, i.expectedObservations, null, errs, conceptIds);
  const outcomes = i.expectedObservations.outcomes;
  if (i.kind === "lab") {
    if (!i.lab) errs.push(`${w}: lab interventions need a lab spec`);
    else {
      const ids = i.lab.prediction.options.map((o) => o.id);
      if (!ids.includes(i.lab.prediction.correct)) errs.push(`${w}: correct prediction is not an option`);
      // A lab's observed outcome is the chosen prediction option, so the two sets must match exactly.
      if ([...ids].sort().join() !== [...outcomes].sort().join()) errs.push(`${w}: prediction option ids must equal expectedObservations outcomes`);
    }
  }
  if ((i.kind === "probe" || i.kind === "worked-example") && !i.assessmentId) errs.push(`${w}: ${i.kind} needs an assessmentId`);
  if ((i.kind === "clarification" || i.kind === "worked-example") && !i.body?.length) errs.push(`${w}: ${i.kind} needs body text`);
  if (i.assessmentId) {
    const a = b.assessments.find((x) => x.id === i.assessmentId);
    if (!a) errs.push(`${w}: unknown assessment ${i.assessmentId}`);
    else if (!a.diagnostic) errs.push(`${w}: assessment ${a.id} has no diagnostic mapping`);
    else {
      if (a.diagnostic.signalId !== i.expectedObservations.id)
        errs.push(`${w}: assessment ${a.id} reports signal ${a.diagnostic.signalId}, expected ${i.expectedObservations.id}`);
      for (const o of Object.values(a.diagnostic.outcomes)) if (!outcomes.includes(o)) errs.push(`${w}: assessment ${a.id} maps to unknown outcome ${o}`);
    }
  }
}

function checkScenario(s: Scenario, b: ContentBundle, conceptIds: Set<string>, errs: string[]): void {
  const w = `scenario ${s.id}`;
  for (const c of s.conceptIds) if (!conceptIds.has(c)) errs.push(`${w}: unknown concept ${c}`);
  const own = new Set(s.conceptIds);
  for (const o of [...s.objectives, ...s.predictionTargets])
    for (const c of o.conceptIds) if (!own.has(c)) errs.push(`${w}: ${"id" in o ? o.id : o.metric} references concept ${c} outside the scenario`);
  if (dupes(s.objectives.map((o) => o.id)).length) errs.push(`${w}: duplicate objective ids`);

  const assessments = new Map(b.assessments.map((a) => [a.id, a]));
  for (const id of s.assessmentIds) if (!assessments.has(id)) errs.push(`${w}: unknown assessment ${id}`);
  if (s.transferAssessmentIds.length === 0) errs.push(`${w}: every crisis needs at least one transfer assessment`);
  for (const id of s.transferAssessmentIds) {
    const a = assessments.get(id);
    if (!a) errs.push(`${w}: unknown transfer assessment ${id}`);
    else if (a.role !== "transfer") errs.push(`${w}: ${id} is listed as transfer but has role ${a.role}`);
  }

  const d = s.diagnostics;
  const hypIds = d.hypotheses.map((h) => h.id);
  if (dupes(hypIds).length) errs.push(`${w}: duplicate hypothesis ids`);
  if (!near(sum(d.hypotheses.map((h) => h.prior)), 1)) errs.push(`${w}: hypothesis priors sum to ${sum(d.hypotheses.map((h) => h.prior)).toFixed(6)}, expected 1`);
  for (const kind of ["sound", "uncertain"] as const)
    if (d.hypotheses.filter((h) => h.kind === kind).length !== 1) errs.push(`${w}: needs exactly one "${kind}" hypothesis`);
  if (!d.hypotheses.some((h) => h.kind === "barrier")) errs.push(`${w}: needs at least one non-conceptual barrier hypothesis`);
  for (const h of d.hypotheses) {
    if (h.kind === "misconception") {
      if (!h.misconceptionId || !b.misconceptions.some((m) => m.id === h.misconceptionId)) errs.push(`${w}: hypothesis ${h.id} needs a valid misconceptionId`);
    } else if (h.misconceptionId) errs.push(`${w}: hypothesis ${h.id} is not a misconception but has a misconceptionId`);
  }
  if (dupes(d.signals.map((g) => g.id)).length) errs.push(`${w}: duplicate signal ids`);
  for (const g of d.signals) checkSignal(`${w} signal ${g.id}`, g, hypIds, errs, conceptIds);

  for (const id of s.interventionIds) {
    const i = b.interventions.find((x) => x.id === id);
    if (!i) {
      errs.push(`${w}: unknown intervention ${id}`);
      continue;
    }
    for (const h of i.hypothesisIds) if (!hypIds.includes(h)) errs.push(`${w}: intervention ${id} addresses unknown hypothesis ${h}`);
    checkSignal(`${w} intervention ${id}`, i.expectedObservations, hypIds, errs, conceptIds);
  }
  // Every hypothesis the learner can be told about should have at least one intervention that addresses it.
  for (const h of d.hypotheses.filter((x) => x.kind === "misconception" || x.kind === "barrier")) {
    const addressed = s.interventionIds.some((id) => b.interventions.find((i) => i.id === id)?.hypothesisIds.includes(h.id));
    if (!addressed) errs.push(`${w}: no intervention addresses hypothesis ${h.id}`);
  }

  if (!supportedKinds().includes(s.kind)) {
    errs.push(`${w}: no simulation module for kind ${s.kind}`);
    return;
  }
  const mod = moduleFor(s);
  let state;
  try {
    state = mod.init(s);
  } catch (e) {
    errs.push(`${w}: initial state rejected by the ${s.kind} reducer: ${(e as Error).message}`);
    return;
  }
  for (const problem of mod.invariants(state, s)) errs.push(`${w}: initial state violates invariant: ${problem}`);
  const metrics = mod.metrics(state);
  for (const o of s.objectives) if (!(o.metric in metrics)) errs.push(`${w}: objective ${o.id} uses unknown metric ${o.metric}`);
  for (const p of s.predictionTargets) if (!(p.metric in metrics)) errs.push(`${w}: prediction target uses unknown metric ${p.metric}`);
  // Gameplay signals the reducer can emit must have authored likelihood tables with exactly those outcomes.
  const emitted: Record<string, readonly string[]> = { ...mod.signalOutcomes, [`${s.kind}.prediction`]: PREDICTION_OUTCOMES };
  for (const [signalId, outcomes] of Object.entries(emitted)) {
    const sig = d.signals.find((g) => g.id === signalId);
    if (!sig) errs.push(`${w}: reducer emits signal ${signalId} but the diagnostics define no likelihood table for it`);
    else if ([...sig.outcomes].sort().join() !== [...outcomes].sort().join())
      errs.push(`${w}: signal ${signalId} outcomes [${sig.outcomes.join(", ")}] differ from the reducer's [${outcomes.join(", ")}]`);
  }
}

export function validateContent(b: ContentBundle): string[] {
  const errs: string[] = [];
  const conceptIds = new Set(b.concepts.map((c) => c.id));

  const allIds = [...b.concepts, ...b.scenarios, ...b.misconceptions, ...b.interventions, ...b.assessments].map((x) => x.id);
  for (const id of dupes(allIds)) errs.push(`duplicate id ${id}`);

  walkStrings(b, "content", (str, path) => {
    if (EXECUTABLE.test(str)) errs.push(`${path}: content must not contain executable markup`);
  });

  // Concept graph: references, cycles, BKT identifiability.
  for (const c of b.concepts) {
    for (const p of c.prerequisites) if (!conceptIds.has(p)) errs.push(`concept ${c.id}: unknown prerequisite ${p}`);
    if (c.bkt.guess + c.bkt.slip >= 1) errs.push(`concept ${c.id}: guess + slip must be below 1 (otherwise evidence is uninformative)`);
  }
  const byId = new Map(b.concepts.map((c) => [c.id, c]));
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, trail: string[]): void => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      errs.push(`concept prerequisite cycle: ${[...trail.slice(trail.indexOf(id)), id].join(" -> ")}`);
      return;
    }
    state.set(id, 1);
    for (const p of byId.get(id)?.prerequisites ?? []) if (byId.has(p)) visit(p, [...trail, id]);
    state.set(id, 2);
  };
  for (const c of b.concepts) visit(c.id, []);

  for (const a of b.assessments) checkAssessment(a, conceptIds, errs);
  for (const i of b.interventions) checkIntervention(i, b, conceptIds, errs);
  for (const s of b.scenarios) checkScenario(s, b, conceptIds, errs);

  // Misconceptions: references and evidence strings ("signalId:outcome").
  const signalOutcomes = new Map<string, Set<string>>();
  for (const g of [...b.scenarios.flatMap((s) => s.diagnostics.signals), ...b.interventions.map((i) => i.expectedObservations)])
    signalOutcomes.set(g.id, new Set([...(signalOutcomes.get(g.id) ?? []), ...g.outcomes]));
  const allHypIds = new Set(b.scenarios.flatMap((s) => s.diagnostics.hypotheses.map((h) => h.id)));
  for (const m of b.misconceptions) {
    const w = `misconception ${m.id}`;
    if (!conceptIds.has(m.conceptId)) errs.push(`${w}: unknown concept ${m.conceptId}`);
    for (const e of m.evidence) {
      const [sig, outcome] = e.split(":");
      if (!sig || !outcome || !signalOutcomes.get(sig)?.has(outcome)) errs.push(`${w}: evidence ${e} matches no signal outcome`);
    }
    for (const h of m.competingHypotheses) if (!allHypIds.has(h)) errs.push(`${w}: unknown competing hypothesis ${h}`);
    for (const p of m.probes) if (!b.interventions.some((i) => i.id === p)) errs.push(`${w}: unknown probe ${p}`);
  }

  // Reachability: nothing authored may be orphaned.
  const usedConcepts = new Set(b.scenarios.flatMap((s) => s.conceptIds));
  const assessedConcepts = new Set([
    ...b.assessments.flatMap((a) => a.conceptIds),
    ...b.interventions.filter((i) => i.kind === "lab").flatMap((i) => i.targetConcepts),
  ]);
  for (const c of b.concepts) {
    if (!usedConcepts.has(c.id)) errs.push(`concept ${c.id}: not used by any scenario`);
    if (!assessedConcepts.has(c.id)) errs.push(`concept ${c.id}: no assessment or lab gives evidence about it`);
  }
  const usedAssessments = new Set([
    ...b.scenarios.flatMap((s) => [...s.assessmentIds, ...s.transferAssessmentIds]),
    ...b.interventions.flatMap((i) => (i.assessmentId ? [i.assessmentId] : [])),
  ]);
  for (const a of b.assessments) if (!usedAssessments.has(a.id)) errs.push(`assessment ${a.id}: not referenced by any scenario or intervention`);
  const usedInterventions = new Set(b.scenarios.flatMap((s) => s.interventionIds));
  for (const i of b.interventions) if (!usedInterventions.has(i.id)) errs.push(`intervention ${i.id}: not referenced by any scenario`);
  const usedMisconceptions = new Set(b.scenarios.flatMap((s) => s.diagnostics.hypotheses.flatMap((h) => (h.misconceptionId ? [h.misconceptionId] : []))));
  for (const m of b.misconceptions) if (!usedMisconceptions.has(m.id)) errs.push(`misconception ${m.id}: no hypothesis refers to it`);

  // Parallel forms (pre/post): every form A needs a form B with the same concepts and answer type.
  const forms = new Map<string, Assessment[]>();
  for (const a of b.assessments)
    if (a.form) {
      const group = a.form.split(":")[0] ?? a.form;
      forms.set(group, [...(forms.get(group) ?? []), a]);
    }
  for (const [group, members] of forms) {
    if (members.length < 2) errs.push(`parallel form group ${group}: needs at least two forms`);
    const [first, ...rest] = members;
    for (const m of rest)
      if (first && ([...m.conceptIds].sort().join() !== [...first.conceptIds].sort().join() || m.answerValidator.type !== first.answerValidator.type))
        errs.push(`parallel form group ${group}: ${m.id} and ${first.id} must share concepts and answer type`);
  }
  return errs;
}
