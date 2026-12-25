import type { DiagnosticModel, Diagnosis, Hypothesis, Signal } from "@aftermath/contracts";

/**
 * Barrier hypotheses: a normalised categorical posterior over "why this was hard":
 * sound reasoning, specific misconceptions, unclear instructions, interaction friction,
 * or uncertain/other. Updated by Bayes' rule with authored likelihood tables.
 * Missing evidence produces no update (never treated as failure).
 */

export type Posterior = Record<string, number>;

export function priorOf(hypotheses: Hypothesis[]): Posterior {
  const total = hypotheses.reduce((a, h) => a + h.prior, 0);
  return Object.fromEntries(hypotheses.map((h) => [h.id, h.prior / total]));
}

/** P(outcome | h); hypotheses absent from the table are uninformative (uniform). */
export function likelihood(signal: Signal, hypothesisId: string, outcomeIndex: number): number {
  const row = signal.likelihoods[hypothesisId];
  return row ? (row[outcomeIndex] ?? 0) : 1 / signal.outcomes.length;
}

export function updatePosterior(post: Posterior, signal: Signal, outcome: string): Posterior {
  const i = signal.outcomes.indexOf(outcome);
  if (i < 0) throw new Error(`signal ${signal.id} has no outcome ${outcome}`);
  const raw = Object.fromEntries(Object.entries(post).map(([h, p]) => [h, p * likelihood(signal, h, i)]));
  const z = Object.values(raw).reduce((a, b) => a + b, 0);
  if (z <= 0) return post; // impossible under every hypothesis: keep prior (content validation forbids this)
  return Object.fromEntries(Object.entries(raw).map(([h, p]) => [h, p / z]));
}

export function entropyBits(post: Posterior): number {
  let h = 0;
  for (const p of Object.values(post)) if (p > 0) h -= p * Math.log2(p);
  return h;
}

/** Distribution of outcomes under the current posterior: P(o) = sum_h P(h) P(o|h). */
export function outcomeDistribution(post: Posterior, signal: Signal): number[] {
  return signal.outcomes.map((_, i) => Object.entries(post).reduce((a, [h, p]) => a + p * likelihood(signal, h, i), 0));
}

/** Expected reduction in posterior entropy (bits) from observing `signal`. */
export function expectedInfoGain(post: Posterior, signal: Signal): number {
  const h0 = entropyBits(post);
  const dist = outcomeDistribution(post, signal);
  let expected = 0;
  signal.outcomes.forEach((o, i) => {
    const po = dist[i] ?? 0;
    if (po > 0) expected += po * entropyBits(updatePosterior(post, signal, o));
  });
  return Math.max(0, h0 - expected);
}

export function diagnose(model: DiagnosticModel, scenarioId: string, post: Posterior, evidenceCount: number): Diagnosis {
  const ranked = Object.entries(post)
    .map(([id, p]) => ({ id, p }))
    .sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
  const leading = ranked[0] ?? null;
  const runnerUp = ranked[1] ?? null;
  const kind = model.hypotheses.find((h) => h.id === leading?.id)?.kind;
  let reason: string;
  let abstain = true;
  if (evidenceCount < 2) reason = "Fewer than two pieces of diagnostic evidence so far.";
  else if (!leading || leading.p < model.abstainBelow)
    reason = `No explanation reaches ${Math.round(model.abstainBelow * 100)}% plausibility yet.`;
  else if (runnerUp && leading.p - runnerUp.p < model.minMargin) reason = "Two explanations remain similarly plausible.";
  else if (kind === "uncertain") reason = "The evidence does not fit any specific explanation well.";
  else {
    abstain = false;
    reason = "One explanation is clearly more consistent with the evidence than the others.";
  }
  return { scenarioId, abstain, leading, runnerUp, ranked, entropyBits: entropyBits(post), reason };
}
