/**
 * Study 2: simulated learners sampled from the model's own authored tables.
 * This can only show that the inference code is consistent with its own assumptions. It cannot show that the
 * tables are right, and it says nothing about people.
 */
import type { ContentBundle, Signal } from "@aftermath/contracts";
import { diagnose, likelihood, mulberry32, priorOf, updatePosterior } from "@aftermath/simulation";
import { crisisOf, interventionOf } from "./cases.js";
import { abstention, brier, calibration, expectedCalibrationError, logLoss, mean, topK, type Scored } from "./metrics.js";

export const TENTHS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

/** Every diagnostic signal of the crisis in the order the game meets them: the plan, the prediction, the self-report, then each follow-up in authored order. */
export const signalsOf = (content: ContentBundle): Signal[] => {
  const crisis = crisisOf(content);
  return [...crisis.diagnostics.signals, ...crisis.interventionIds.map((id) => interventionOf(content, id).expectedObservations)];
};

/** Index drawn from a discrete distribution. */
export function sample(rand: () => number, probs: readonly number[]): number {
  let u = rand();
  for (let i = 0; i < probs.length - 1; i++) {
    u -= probs[i]!;
    if (u < 0) return i;
  }
  return probs.length - 1;
}

export function simulatedStudy(content: ContentBundle, seed: number, learners: number) {
  const crisis = crisisOf(content);
  const model = crisis.diagnostics;
  const prior = priorOf(model.hypotheses);
  const ids = model.hypotheses.map((h) => h.id);
  const signals = signalsOf(content);
  const rand = mulberry32(seed);
  // rows[k] holds every simulated learner after k + 1 pieces of evidence.
  const rows: Scored[][] = signals.map(() => []);
  for (let n = 0; n < learners; n++) {
    const truth = ids[sample(rand, ids.map((h) => prior[h]!))]!;
    let post = prior;
    signals.forEach((signal, k) => {
      const outcome = signal.outcomes[sample(rand, signal.outcomes.map((_, i) => likelihood(signal, truth, i)))]!;
      post = updatePosterior(post, signal, outcome);
      const d = diagnose(model, crisis.id, post, k + 1);
      rows[k]!.push({ truth, ranked: d.ranked, abstain: d.abstain });
    });
  }
  const summary = (rs: readonly Scored[]) => ({
    top1: topK(rs, 1), top2: topK(rs, 2), ...abstention(rs), brier: brier(rs), logLoss: logLoss(rs),
    meanConfidence: mean(rs.map((r) => r.ranked[0]!.p)),
    calibrationError: expectedCalibrationError(calibration(rs, TENTHS)),
  });
  return {
    learners,
    /** Signals of the crisis itself; the rest of the signals come from the interventions. */
    crisisSignals: model.signals.length,
    truthCounts: Object.fromEntries(ids.map((h) => [h, rows[0]!.filter((r) => r.truth === h).length])),
    byEvidence: rows.map((rs, k) => ({ evidence: k + 1, added: signals[k]!.id, ...summary(rs) })),
    /** After the plan, after the crisis signals, and after every follow-up. */
    byTruth: [...new Set([2, model.signals.length, signals.length])].map((evidence) => ({
      evidence,
      rows: ids.map((h) => {
        const a = abstention(rows[evidence - 1]!.filter((r) => r.truth === h));
        return { truth: h, n: a.whenKnown.n, namedRight: a.namedRight, namedWrong: a.namedWrong, abstained: a.whenKnown };
      }),
    })),
    /** Pooled over every evidence count, so each simulated learner appears once per count. */
    calibration: calibration(rows.flat(), TENTHS),
  };
}
