import type { Id } from "./content.js";

/** Accommodation preferences. Combinable; none is evidence about the learner. */
export interface AccessibilityPrefs {
  renderer: "3d" | "structured";
  highContrast: boolean;
  reducedMotion: boolean;
  enhancedFocus: boolean;
  /** Patient mode: no auto-advance, extra confirmation, longer announcement windows. */
  patient: boolean;
  textScale: 1 | 1.25 | 1.5 | 2;
  lineSpacing: "normal" | "relaxed" | "loose";
  font: "default" | "readable" | "mono";
  captions: boolean;
  readAloud: boolean;
}

export const DEFAULT_PREFS: AccessibilityPrefs = {
  renderer: "3d",
  highContrast: false,
  reducedMotion: false,
  enhancedFocus: false,
  patient: false,
  textScale: 1,
  lineSpacing: "normal",
  font: "default",
  captions: true,
  readAloud: false,
};

export type ObservationSource =
  | "assessment"
  | "prediction"
  | "gameplay-signal"
  | "lab"
  | "self-report";

/**
 * One piece of evidence. `id` is an idempotency key: re-submitting the same id
 * never produces a second update.
 */
export interface Observation {
  id: Id;
  source: ObservationSource;
  /** Assessment, scenario, or intervention that produced it. */
  refId: Id;
  scenarioId?: Id;
  /** Concepts this evidence bears on (mastery update). Empty for barrier-only signals. */
  conceptIds: Id[];
  correct?: boolean;
  /** Raw answer for server-side validation (assessments). */
  answer?: unknown;
  signalId?: Id;
  outcome?: string;
  /** Hint or worked example was used before answering. */
  assisted: boolean;
  /** Learner had no scaffolding available (independent retry / transfer). */
  independent: boolean;
  /** Logical order within the session. */
  seq: number;
}

export interface MasteryEntry {
  conceptId: Id;
  p: number;
  n: number;
  nIndependent: number;
  nAssisted: number;
  nCorrect: number;
  history: { obsId: Id; before: number; after: number; correct: boolean; assisted: boolean }[];
}

export interface HypothesisPosterior {
  scenarioId: Id;
  posterior: Record<Id, number>;
  evidence: { obsId: Id; signalId: Id; outcome: string }[];
  probesUsed: number;
}

export interface LearnerState {
  mastery: Record<Id, MasteryEntry>;
  hypotheses: Record<Id, HypothesisPosterior>;
  processed: Id[];
  exposures: Record<Id, number>;
}

export interface Diagnosis {
  scenarioId: Id;
  abstain: boolean;
  leading: { id: Id; p: number } | null;
  runnerUp: { id: Id; p: number } | null;
  ranked: { id: Id; p: number }[];
  entropyBits: number;
  reason: string;
}

export interface RankedIntervention {
  interventionId: Id;
  score: number;
  expectedInfoGainBits: number;
  relevance: number;
  burden: number;
  eligible: boolean;
  excludedReason?: string;
}
