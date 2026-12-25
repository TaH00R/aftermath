import type { Assessment, ContentBundle, LearnerState, MasteryEntry, Observation, Scenario, Signal } from "@aftermath/contracts";
import { bktUpdate } from "./bkt.js";
import { priorOf, updatePosterior } from "./hypotheses.js";

export const emptyLearner = (): LearnerState => ({ mastery: {}, hypotheses: {}, processed: [], exposures: {} });

export function initialMastery(content: ContentBundle, conceptId: string): MasteryEntry {
  const c = content.concepts.find((x) => x.id === conceptId);
  if (!c) throw new Error(`unknown concept ${conceptId}`);
  return { conceptId, p: c.bkt.prior, n: 0, nIndependent: 0, nAssisted: 0, nCorrect: 0, history: [] };
}

export const masteryOf = (content: ContentBundle, s: LearnerState, conceptId: string): MasteryEntry =>
  s.mastery[conceptId] ?? initialMastery(content, conceptId);

/** Find a signal definition in a scenario's diagnostic model or in an intervention. */
export function findSignal(content: ContentBundle, scenario: Scenario, signalId: string): Signal | undefined {
  return (
    scenario.diagnostics.signals.find((s) => s.id === signalId) ??
    content.interventions.find((i) => i.expectedObservations.id === signalId)?.expectedObservations
  );
}

/**
 * Apply one observation. Idempotent: an observation id already processed is ignored,
 * so duplicate submissions never double-count evidence.
 */
export function applyObservation(content: ContentBundle, state: LearnerState, obs: Observation): LearnerState {
  if (state.processed.includes(obs.id)) return state;
  const next: LearnerState = {
    mastery: { ...state.mastery },
    hypotheses: { ...state.hypotheses },
    processed: [...state.processed, obs.id],
    exposures: { ...state.exposures },
  };
  if (typeof obs.correct === "boolean") {
    for (const cid of obs.conceptIds) {
      const c = content.concepts.find((x) => x.id === cid);
      if (!c) continue;
      const m = masteryOf(content, next, cid);
      const after = bktUpdate(m.p, obs.correct, c.bkt, obs.assisted);
      next.mastery[cid] = {
        ...m,
        p: after,
        n: m.n + 1,
        nIndependent: m.nIndependent + (obs.independent && !obs.assisted ? 1 : 0),
        nAssisted: m.nAssisted + (obs.assisted ? 1 : 0),
        nCorrect: m.nCorrect + (obs.correct ? 1 : 0),
        history: [...m.history, { obsId: obs.id, before: m.p, after, correct: obs.correct, assisted: obs.assisted }],
      };
    }
  }
  if (obs.signalId && obs.outcome && obs.scenarioId) {
    const scenario = content.scenarios.find((s) => s.id === obs.scenarioId);
    const signal = scenario && findSignal(content, scenario, obs.signalId);
    if (scenario && signal && signal.outcomes.includes(obs.outcome)) {
      const h = next.hypotheses[scenario.id] ?? {
        scenarioId: scenario.id,
        posterior: priorOf(scenario.diagnostics.hypotheses),
        evidence: [],
        probesUsed: 0,
      };
      const isProbe = obs.source === "lab" || (obs.source === "assessment" && isProbeAssessment(content, obs.refId));
      next.hypotheses[scenario.id] = {
        ...h,
        posterior: updatePosterior(h.posterior, signal, obs.outcome),
        evidence: [...h.evidence, { obsId: obs.id, signalId: signal.id, outcome: obs.outcome }],
        probesUsed: h.probesUsed + (isProbe ? 1 : 0),
      };
    }
  }
  // Exposure is tracked per intervention (labs report their own id; probes report their assessment id).
  const exposed =
    obs.source === "lab" ? [obs.refId] : obs.source === "assessment" ? content.interventions.filter((i) => i.assessmentId === obs.refId).map((i) => i.id) : [];
  for (const id of exposed) next.exposures[id] = (next.exposures[id] ?? 0) + 1;
  return next;
}

const isProbeAssessment = (content: ContentBundle, id: string) => content.assessments.find((a) => a.id === id)?.role === "probe";

/** Replay a full observation log in sequence order (used for audit and server recomputation). */
export function learnerFromLog(content: ContentBundle, log: readonly Observation[]): LearnerState {
  return [...log].sort((a, b) => a.seq - b.seq).reduce((s, o) => applyObservation(content, s, o), emptyLearner());
}

export interface AnswerResult {
  correct: boolean;
  /** Diagnostic outcome for assessment.diagnostic, if any. */
  outcome: string | null;
  feedback: string;
}

/** Validate an answer against the authored rubric. Never trusts a client-side "correct" flag. */
export function checkAnswer(a: Assessment, answer: unknown): AnswerResult {
  const v = a.answerValidator;
  let correct = false;
  let key: string | null = null;
  if (v.type === "numeric") {
    const n = typeof answer === "number" ? answer : typeof answer === "string" ? Number(answer.trim()) : NaN;
    correct = Number.isFinite(n) && Math.abs(n - v.target) <= v.tolerance;
  } else if (v.type === "choice") {
    key = typeof answer === "string" && v.options.some((o) => o.id === answer) ? answer : null;
    correct = key === v.correct;
  } else {
    const xs = Array.isArray(answer) ? answer.map(Number) : [];
    correct =
      xs.length === v.target.length &&
      xs.every((x, i) => Number.isFinite(x) && Math.abs(x - (v.target[i] ?? 0)) <= v.tolerance) &&
      (v.total === undefined || xs.reduce((s, x) => s + x, 0) <= v.total);
  }
  const d = a.diagnostic;
  const outcome = d ? ((key !== null ? d.outcomes[key] : undefined) ?? d.outcomes[correct ? "correct" : "incorrect"] ?? null) : null;
  return { correct, outcome, feedback: correct ? "Consistent with the rubric." : "Not consistent with the rubric yet." };
}
