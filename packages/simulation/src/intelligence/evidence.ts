import type { Assessment, ContentBundle, Intervention, Observation, Scenario } from "@aftermath/contracts";
import { predictionSignal } from "../engine.js";
import { moduleFor } from "../registry.js";
import type { BaseState } from "../types.js";
import { checkAnswer, findSignal, type AnswerResult } from "./learner.js";

/**
 * How play becomes evidence. The client and the service both use these rules, so they cannot disagree.
 * Ids are deterministic: the same run, answer or lab always produces the same ids, and applyObservation
 * ignores an id it has seen. Only the first answer to an item and the first run of an attempt count.
 */
export interface EvidenceContext {
  /** Order of the first observation produced; later ones follow in sequence. */
  seq: number;
  /** A hint or worked example was used before this response. */
  assisted?: boolean;
  /** Crisis whose barrier hypotheses this evidence bears on. */
  scenarioId?: string;
}

/**
 * Evidence from one completed run: each diagnostic signal of the committed plan, and each prediction made.
 * Objectives are goals, not evidence: the plan's signals already say what was applied.
 * A run that is not complete yields nothing.
 */
export function runObservations(content: ContentBundle, scenario: Scenario, state: BaseState, attemptId: string, ctx: EvidenceContext): Observation[] {
  if (state.status !== "complete") return [];
  const base = { refId: scenario.id, scenarioId: scenario.id, assisted: ctx.assisted === true, independent: scenario.independent === true && ctx.assisted !== true };
  const out: Omit<Observation, "seq">[] = [];
  for (const g of moduleFor(scenario).signals(state, scenario)) {
    const m = findSignal(content, scenario, g.signalId)?.mastery?.[g.outcome];
    out.push({
      ...base, id: `${attemptId}/signal/${g.signalId}`, source: "gameplay-signal", signalId: g.signalId, outcome: g.outcome,
      conceptIds: m?.conceptIds ?? [], ...(m ? { correct: m.correct } : {}),
    });
  }
  const primary = predictionSignal(scenario, state);
  for (const r of state.resolved) {
    const target = scenario.predictionTargets.find((t) => t.metric === r.metric);
    if (!target) continue;
    const isPrimary = scenario.predictionTargets[0]?.metric === r.metric && primary !== null;
    out.push({
      ...base, id: `${attemptId}/prediction/${r.metric}`, source: "prediction", conceptIds: target.conceptIds, correct: r.correct,
      ...(isPrimary ? { signalId: primary.signalId, outcome: primary.outcome } : {}),
    });
  }
  return out.map((o, i) => ({ ...o, seq: ctx.seq + i }));
}

/** Evidence from an answer, checked against the authored rubric. A hint makes it assisted and not independent. */
export function answerObservation(a: Assessment, answer: unknown, ctx: EvidenceContext): { observation: Observation; result: AnswerResult } {
  const result = checkAnswer(a, answer);
  const assisted = ctx.assisted === true;
  const observation: Observation = {
    id: `answer/${a.id}`, source: "assessment", refId: a.id, conceptIds: a.conceptIds, correct: result.correct, answer,
    assisted, independent: a.independent && !assisted, seq: ctx.seq,
    ...(ctx.scenarioId ? { scenarioId: ctx.scenarioId } : {}),
    ...(a.diagnostic && result.outcome ? { signalId: a.diagnostic.signalId, outcome: result.outcome } : {}),
  };
  return { observation, result };
}

/** Evidence from a lab: the prediction made before its result is shown. Returns null for an intervention without a lab. */
export function labObservation(i: Intervention, optionId: string, ctx: EvidenceContext): Observation | null {
  if (!i.lab || !i.lab.prediction.options.some((o) => o.id === optionId)) return null;
  const sig = i.expectedObservations;
  return {
    id: `lab/${i.id}`, source: "lab", refId: i.id, conceptIds: i.targetConcepts, correct: optionId === i.lab.prediction.correct,
    assisted: false, independent: false, seq: ctx.seq,
    ...(ctx.scenarioId ? { scenarioId: ctx.scenarioId } : {}),
    ...(sig.outcomes.includes(optionId) ? { signalId: sig.id, outcome: optionId } : {}),
  };
}

/** What the learner says about their own experience. It informs the barrier hypotheses and never mastery. */
export function selfReportObservation(refId: string, signalId: string, outcome: string, ctx: EvidenceContext & { scenarioId: string }): Observation {
  return {
    id: `self/${refId}/${signalId}`, source: "self-report", refId, scenarioId: ctx.scenarioId, conceptIds: [],
    signalId, outcome, assisted: false, independent: false, seq: ctx.seq,
  };
}
