// View-models for the showcase sites. Every number a site shows comes from the same engine
// the game uses (@aftermath/simulation) and the same authored content. Sites style these
// results; they never compute or invent results themselves.
import type { ContentBundle, Scenario } from "@aftermath/contracts";
import {
  bktUpdate,
  emptyLearner,
  applyObservation,
  evaluateObjectives,
  harvest,
  harvestSignals,
  hashState,
  limitingFactor,
  predictionSignal,
  rankInterventions,
  resolveBundle,
  transition,
  type HarvestState,
  type RawBundle,
} from "@aftermath/simulation";
import { rawContent } from "../../content/index.js";

export const content: ContentBundle = resolveBundle(rawContent as unknown as RawBundle);
export const harvestScenario: Scenario = content.scenarios.find((s) => s.id === "harvest")!;

// ------------------------------------------------------------------ Harvest

export interface HarvestDemoInput {
  /** Litres for Terrace A, Terrace B, Lowland C. */
  water: [number, number, number];
  /** Compost units for the same three fields. */
  compost: [number, number, number];
  /** Optional predicted total harvest in kg. */
  prediction?: number | null;
}

export interface HarvestFieldResult {
  id: string;
  name: string;
  crop: string;
  waterAllocated: number;
  waterDemand: number;
  nutrients: number;
  nutrientNeed: number;
  harvest: number;
  potential: number;
  /** Harvest as a share of potential, 0..1. */
  growth: number;
  runoff: number;
  limiting: "water" | "nutrients" | "none";
  status: string;
}

export interface HarvestDemoResult {
  ok: boolean;
  /** Plain-language reason from the engine when a plan is rejected. */
  error: string | null;
  fields: HarvestFieldResult[];
  totalYield: number;
  target: number;
  runoff: number;
  reservoirStart: number;
  reservoirLeft: number;
  objectives: { description: string; met: boolean; actual: number; target: number }[];
  explanation: string[];
  signals: { signalId: string; outcome: string }[];
  prediction: { value: number; actual: number; correct: boolean } | null;
  /** Canonical state hash: the same plan always gives the same hash. */
  hash: string;
}

export const harvestLimits = (() => {
  const s = harvest.init(harvestScenario);
  return {
    reservoir: s.reservoir.volume,
    compost: s.compost.initial,
    target: Number(harvestScenario.rules.harvestTarget),
    fields: s.fields.map((f) => ({ id: f.id, name: f.name, crop: f.crop, waterDemand: f.waterDemand, nutrientNeed: f.nutrientNeed, nutrientBase: f.nutrientBase, potential: f.potentialYield })),
  };
})();

function summarise(state: HarvestState, error: string | null, signals: HarvestDemoResult["signals"]): HarvestDemoResult {
  const entities = harvest.entities(state, harvestScenario);
  const metrics = harvest.metrics(state);
  const done = state.status === "complete";
  const resolved = state.resolved[0];
  return {
    ok: error === null,
    error,
    fields: state.fields.map((f) => ({
      id: f.id,
      name: f.name,
      crop: f.crop,
      waterAllocated: f.waterAllocated,
      waterDemand: f.waterDemand,
      nutrients: f.nutrientBase + f.compostAllocated,
      nutrientNeed: f.nutrientNeed,
      harvest: f.progress,
      potential: f.potentialYield,
      growth: f.progress / f.potentialYield,
      runoff: f.runoff,
      limiting: limitingFactor(f),
      status: entities.find((e) => e.id === f.id)?.statusText ?? "",
    })),
    totalYield: metrics.totalYield ?? 0,
    target: harvestLimits.target,
    runoff: metrics.runoff ?? 0,
    reservoirStart: state.reservoir.initial,
    reservoirLeft: state.reservoir.volume,
    objectives: done ? evaluateObjectives(harvest, harvestScenario, state).map((o) => ({ description: o.description, met: o.met, actual: o.actual, target: o.value })) : [],
    explanation: harvest.explain(state, harvestScenario),
    signals,
    prediction: resolved ? { value: resolved.value, actual: resolved.actual, correct: resolved.correct } : null,
    hash: hashState(state),
  };
}

/** Run one season of the real Harvest crisis. Invalid plans are rejected by the engine, with its message. */
export function runHarvestDemo(input: HarvestDemoInput): HarvestDemoResult {
  let state = harvest.init(harvestScenario);
  const actions: unknown[] = [];
  state.fields.forEach((f, i) => {
    actions.push({ type: "allocate", fieldId: f.id, liters: input.water[i] });
    actions.push({ type: "compost", fieldId: f.id, units: input.compost[i] });
  });
  if (input.prediction !== null && input.prediction !== undefined) actions.push({ type: "predict", metric: "totalYield", value: input.prediction });
  for (const action of actions) {
    const r = transition(harvest, harvestScenario, state, action);
    if (!r.ok) return summarise(state, r.error.message, []);
    state = r.state;
  }
  const signals = harvestSignals(state);
  const run = transition(harvest, harvestScenario, state, { type: "run" });
  if (!run.ok) return summarise(state, run.error.message, []);
  const predicted = predictionSignal(harvestScenario, run.state);
  return summarise(run.state, null, predicted ? [...signals, predicted] : signals);
}

// ------------------------------------------------------------------ Barrier hypotheses

/** Things a learner might be observed doing in Harvest, in plain words. Keys match the authored signal outcomes. */
export const EVIDENCE_OPTIONS: { signalId: string; question: string; outcomes: { id: string; label: string }[] }[] = [
  {
    signalId: "harvest.allocation",
    question: "How did they share the water?",
    outcomes: [
      { id: "proportional", label: "In proportion to what each terrace needs" },
      { id: "equal", label: "The same amount for every terrace" },
      { id: "over-demand", label: "More than a terrace can use" },
      { id: "under-total", label: "Left a lot of water unused" },
      { id: "other", label: "Some other way" },
    ],
  },
  {
    signalId: "harvest.compost",
    question: "Where did the compost go?",
    outcomes: [
      { id: "limiting-field", label: "To the terrace short of nutrients" },
      { id: "spread", label: "Spread across the terraces" },
      { id: "none", label: "They used none" },
      { id: "other", label: "Somewhere else" },
    ],
  },
  {
    signalId: "harvest.prediction",
    question: "How close was their prediction?",
    outcomes: [
      { id: "accurate", label: "Close to the real harvest" },
      { id: "over", label: "They expected more" },
      { id: "under", label: "They expected less" },
    ],
  },
  {
    signalId: "self.clarity",
    question: "What did they say made it hard?",
    outcomes: [
      { id: "clear", label: "Nothing, it was clear" },
      { id: "instructions-unclear", label: "The instructions were unclear" },
      { id: "controls-hard", label: "The controls were hard to use" },
      { id: "unsure", label: "They were not sure" },
    ],
  },
];

export interface DiagnosisDemo {
  /** Explanations ranked by probability. */
  hypotheses: { id: string; kind: string; label: string; plain: string; p: number }[];
  evidenceCount: number;
  abstain: boolean;
  reason: string;
  entropyBits: number;
  /** True when the evidence points to sound reasoning: nothing to remediate. */
  proceed: boolean;
  recommended: { id: string; title: string; summary: string } | null;
  ranked: { id: string; title: string; kind: string; score: number; infoGainBits: number; relevance: number; burden: number }[];
}

/** Update the real posterior with the chosen observations and ask the real director what it would do next. */
export function diagnoseDemo(evidence: { signalId: string; outcome: string }[]): DiagnosisDemo {
  let learner = emptyLearner();
  evidence.forEach((e, i) => {
    learner = applyObservation(content, learner, {
      id: `demo-${i}-${e.signalId}`, source: e.signalId.startsWith("self.") ? "self-report" : "gameplay-signal", refId: "harvest", scenarioId: "harvest",
      conceptIds: [], signalId: e.signalId, outcome: e.outcome, assisted: false, independent: false, seq: i,
    });
  });
  const director = rankInterventions(content, learner, harvestScenario, { renderer: "structured" });
  const d = director.diagnosis;
  const meta = new Map(harvestScenario.diagnostics.hypotheses.map((h) => [h.id, h]));
  const intervention = (id: string) => content.interventions.find((i) => i.id === id)!;
  return {
    hypotheses: d.ranked.map((r) => ({ id: r.id, kind: meta.get(r.id)!.kind, label: meta.get(r.id)!.label, plain: meta.get(r.id)!.plain, p: r.p })),
    evidenceCount: learner.hypotheses.harvest?.evidence.length ?? 0,
    abstain: d.abstain,
    reason: d.reason,
    entropyBits: d.entropyBits,
    proceed: director.proceed,
    recommended: director.recommended ? { id: director.recommended, title: intervention(director.recommended).title, summary: intervention(director.recommended).summary } : null,
    ranked: director.ranked.map((r) => ({
      id: r.interventionId, title: intervention(r.interventionId).title, kind: intervention(r.interventionId).kind,
      score: r.score, infoGainBits: r.expectedInfoGainBits, relevance: r.relevance, burden: r.burden,
    })),
  };
}

// ------------------------------------------------------------------ Knowledge tracing

export interface MasteryStep {
  correct: boolean;
  assisted: boolean;
  before: number;
  after: number;
}

export interface MasteryDemo {
  conceptId: string;
  title: string;
  /** Authored, not fitted. */
  params: { prior: number; slip: number; guess: number; transit: number };
  steps: MasteryStep[];
  current: number;
  /** Plain-language band, deliberately coarse: the estimate is not precise enough for more. */
  band: "No evidence yet" | "Still forming" | "Developing" | "Demonstrated";
}

export const masteryConcepts = content.concepts.map((c) => ({ id: c.id, title: c.title }));

/** Replay a sequence of responses through the real BKT update for one concept. */
export function traceMasteryDemo(conceptId: string, responses: { correct: boolean; assisted: boolean }[]): MasteryDemo {
  const concept = content.concepts.find((c) => c.id === conceptId);
  if (!concept) throw new Error(`unknown concept ${conceptId}`);
  let p = concept.bkt.prior;
  const steps = responses.map((r) => {
    const before = p;
    p = bktUpdate(p, r.correct, concept.bkt, r.assisted);
    return { correct: r.correct, assisted: r.assisted, before, after: p };
  });
  const independentCorrect = responses.some((r) => r.correct && !r.assisted);
  const band = steps.length === 0 ? "No evidence yet" : p >= 0.85 && independentCorrect ? "Demonstrated" : p >= 0.6 ? "Developing" : "Still forming";
  return { conceptId, title: concept.title, params: { ...concept.bkt }, steps, current: p, band };
}
