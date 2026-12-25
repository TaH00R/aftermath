// Authored content contracts. JSON files under /content must satisfy these types
// and the JSON Schemas in /content/schemas. No executable code is allowed in content.

export type Id = string;
export type DistrictId = "fields" | "foundry" | "exchange" | "nexus";
export type ScenarioKind = "harvest" | "blackout" | "exchange" | "nexus";
export type Representation = "visual3d" | "text" | "table" | "manipulative";

/** Bayesian knowledge tracing parameters, authored (not fitted). */
export interface BktParams {
  prior: number;
  slip: number;
  guess: number;
  transit: number;
}

export interface Concept {
  id: Id;
  version: number;
  title: string;
  district: DistrictId;
  summary: string;
  prerequisites: Id[];
  objectives: string[];
  bkt: BktParams;
}

export type HypothesisKind = "sound" | "misconception" | "barrier" | "uncertain";

export interface Hypothesis {
  id: Id;
  kind: HypothesisKind;
  /** Misconception id when kind === "misconception". */
  misconceptionId?: Id;
  label: string;
  /** Plain-language description shown by ARCHIVE. */
  plain: string;
  prior: number;
}

/**
 * A diagnostic signal: a categorical observation with an authored likelihood table.
 * likelihoods[hypothesisId][i] = P(outcomes[i] | hypothesis). Rows sum to 1.
 */
export interface Signal {
  id: Id;
  description: string;
  outcomes: string[];
  likelihoods: Record<Id, number[]>;
  /**
   * Mastery evidence carried by an outcome: the concepts it bears on and whether it shows them applied
   * correctly. Outcomes left out carry none: missing evidence is not failure.
   */
  mastery?: Record<string, { conceptIds: Id[]; correct: boolean }>;
}

export interface DiagnosticModel {
  hypotheses: Hypothesis[];
  signals: Signal[];
  /** Abstain unless the leading hypothesis reaches this posterior... */
  abstainBelow: number;
  /** ...and leads the runner-up by at least this margin. */
  minMargin: number;
  /** Cap on diagnostic probes per crisis attempt. */
  maxProbes: number;
}

export type MetricOp = ">=" | "<=" | "==";

export interface Objective {
  id: Id;
  description: string;
  metric: string;
  op: MetricOp;
  value: number;
  conceptIds: Id[];
}

export interface PredictionTarget {
  metric: string;
  label: string;
  unit: string;
  conceptIds: Id[];
  /** Correct when |predicted - actual| <= max(absTolerance, actual * tolerancePct / 100). */
  tolerancePct: number;
  absTolerance: number;
}

export interface ActionSpec {
  type: string;
  description: string;
  params: Record<string, "integer" | "string" | "enum">;
}

export interface Scenario {
  id: Id;
  /** Variant scenarios inherit every field they do not override (resolved by the loader). */
  variantOf?: Id;
  /** Independent attempt: no hints, labs or ARCHIVE suggestions during play. */
  independent?: boolean;
  version: number;
  seed: number;
  kind: ScenarioKind;
  district: DistrictId;
  title: string;
  briefing: string;
  /** Kind-specific initial state; validated by the kind's reducer. */
  initialState: Record<string, unknown>;
  rules: Record<string, number | string | boolean>;
  actionSchema: ActionSpec[];
  conceptIds: Id[];
  objectives: Objective[];
  predictionTargets: PredictionTarget[];
  assessmentIds: Id[];
  transferAssessmentIds: Id[];
  interventionIds: Id[];
  accessibleDescriptions: Record<string, string>;
  /** Scientific simplifications disclosed to the learner. */
  simplifications: string[];
  diagnostics: DiagnosticModel;
}

export interface Misconception {
  id: Id;
  conceptId: Id;
  title: string;
  description: string;
  /** Signal outcomes that are evidence for this misconception, e.g. "harvest.allocation:equal". */
  evidence: string[];
  competingHypotheses: Id[];
  probes: Id[];
}

export type AnswerValidator =
  | { type: "numeric"; target: number; tolerance: number; unit: string }
  | { type: "choice"; options: { id: Id; label: string }[]; correct: Id }
  | { type: "vector"; labels: string[]; target: number[]; tolerance: number; total?: number; unit: string };

export interface Assessment {
  id: Id;
  version: number;
  conceptIds: Id[];
  context: string;
  prompt: string;
  /** Independent assessments never show hints unless requested (then marked assisted). */
  independent: boolean;
  /** "baseline" | "probe" | "retry" | "transfer" | "post" */
  role: "baseline" | "probe" | "retry" | "transfer" | "post";
  /** Parallel-form group, e.g. "harvest-ratio" form A vs B. */
  form?: string;
  rubric: string[];
  answerValidator: AnswerValidator;
  hint?: string;
  /** Maps validator results to diagnostic signal outcomes. Keys: option ids, "correct", "incorrect". */
  diagnostic?: { signalId: Id; outcomes: Record<string, string> };
  explanation: string;
}

export type LabType =
  | "ratio-blocks"
  | "limiting-factor"
  | "depletion"
  | "power-energy"
  | "dependency-trace"
  | "bottleneck"
  | "percent-change"
  | "supply-demand"
  | "budget-tradeoff";

export interface LabSpec {
  type: LabType;
  hypothesis: string;
  params: Record<string, number | number[] | string | string[]>;
  prediction: { prompt: string; options: { id: Id; label: string }[]; correct: Id };
  takeaway: string;
}

export interface Intervention {
  id: Id;
  version: number;
  kind: "lab" | "probe" | "worked-example" | "clarification";
  title: string;
  summary: string;
  targetConcepts: Id[];
  /** Hypotheses this intervention addresses (remediation relevance). */
  hypothesisIds: Id[];
  /** The diagnostic signal produced by completing it, with authored likelihoods. */
  expectedObservations: Signal;
  /** 0..1 relative effort/time cost to the learner. */
  burden: number;
  representations: Representation[];
  prerequisites: Id[];
  lab?: LabSpec;
  assessmentId?: Id;
  /** Clarification text for worked-example / clarification kinds. */
  body?: string[];
}

export interface ContentBundle {
  concepts: Concept[];
  scenarios: Scenario[];
  misconceptions: Misconception[];
  interventions: Intervention[];
  assessments: Assessment[];
}

/**
 * Something a learner can claim is holding an object back. It is about the simulated world, and is kept apart from
 * the barrier hypotheses, which are about the learner's own reasoning. A cause does not say whether it is true.
 */
export interface Cause {
  id: Id;
  kind: ScenarioKind;
  /** The kind of object it can be claimed for, as the engine names it. */
  objectKind: string;
  label: string;
  /** The measurements that bear on it, whichever way they point. */
  readings: { objectKind: string; label: string }[];
  /** How readings can support it. Without one, claims of this cause are not judged yet. */
  test?: CauseTest;
}

/**
 * compare: one measurement of the object against another. parts: a measurement of the form "15 / 30", which holds
 * when the first is below the second. lowest: the object has less than every other one whose reading is cited.
 * The rest follow a network from the generators to a load: a line that is cut, a line too small for what lies beyond
 * it, a store too small for the hours, and generation too small for the loads. The last four judge a good on sale:
 * fewer made than wanted, on the shelf too late, dearer than list price, and sold with too little gain.
 */
export type CauseTest = { type: "compare"; left: string; op: "<" | ">"; right: string } | { type: "parts"; label: string } | { type: "lowest"; label: string } | { type: "cut-off" | "narrow-line" | "store-empty" | "short-supply" } | { type: "too-few" | "late" | "price-high" | "no-gain" };
