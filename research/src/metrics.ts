/**
 * Metrics for the synthetic evaluation. Pure functions over scored cases: nothing here touches the engine,
 * so each one is checked against a hand calculation in test/metrics.test.ts.
 */

export interface Scored {
  /** The authored explanation, or null when the case is authored as ambiguous. */
  truth: string | null;
  /** The posterior, most probable first. */
  ranked: readonly { id: string; p: number }[];
  abstain: boolean;
}

export interface Tally {
  k: number;
  n: number;
  /** k / n, or null when n is 0. */
  rate: number | null;
}

export const tally = (k: number, n: number): Tally => ({ k, n, rate: n > 0 ? k / n : null });
export const mean = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function median(xs: readonly number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const known = (rows: readonly Scored[]) => rows.filter((r) => r.truth !== null);
const leads = (r: Scored) => r.ranked[0]?.id === r.truth;

/** Cases with an authored explanation where it is among the k most probable. Abstention plays no part. */
export function topK(rows: readonly Scored[], k: number): Tally {
  const ks = known(rows);
  return tally(ks.filter((r) => r.ranked.slice(0, k).some((x) => x.id === r.truth)).length, ks.length);
}

/** What the model did, split by what the case called for. */
export function abstention(rows: readonly Scored[]) {
  const ks = known(rows);
  const ambiguous = rows.filter((r) => r.truth === null);
  const named = ks.filter((r) => !r.abstain);
  const right = named.filter(leads).length;
  return {
    abstained: tally(rows.filter((r) => r.abstain).length, rows.length),
    /** Abstained when it should: the case is authored as ambiguous. */
    whenAmbiguous: tally(ambiguous.filter((r) => r.abstain).length, ambiguous.length),
    /** Abstained when it should not: the case has one authored explanation. */
    whenKnown: tally(ks.length - named.length, ks.length),
    /** Named the authored explanation, of the cases that have one. */
    namedRight: tally(right, ks.length),
    /** Named a different explanation, of the cases that have one. */
    namedWrong: tally(named.length - right, ks.length),
    /** Of the cases where it named an explanation, how often that was the authored one. */
    rightWhenNamed: tally(right, named.length),
  };
}

/** Mean multi-class Brier score: the sum over explanations of (p - 1[truth])^2. 0 is perfect, 2 is the worst. */
export const brier = (rows: readonly Scored[]): number | null =>
  mean(known(rows).map((r) => r.ranked.reduce((a, x) => a + (x.p - (x.id === r.truth ? 1 : 0)) ** 2, 0)));

/** Mean log loss in nats: -ln p(truth). Probabilities are floored at 1e-12 so the result stays finite. */
export const logLoss = (rows: readonly Scored[]): number | null =>
  mean(known(rows).map((r) => -Math.log(Math.max(r.ranked.find((x) => x.id === r.truth)?.p ?? 0, 1e-12))));

export interface Bucket {
  lo: number;
  hi: number;
  n: number;
  /** Mean leading probability in the bucket; null when the bucket has fewer than minCount cases. */
  confidence: number | null;
  /** Share of the bucket where the leading explanation is the authored one; null as above. */
  accuracy: number | null;
}

/** Calibration by confidence bucket. Buckets are [lo, hi), and the last one includes its upper edge. */
export function calibration(rows: readonly Scored[], edges: readonly number[], minCount = 1): Bucket[] {
  const ks = known(rows).filter((r) => r.ranked.length > 0);
  return edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1]!;
    const last = i === edges.length - 2;
    const inside = ks.filter((r) => r.ranked[0]!.p >= lo && (r.ranked[0]!.p < hi || (last && r.ranked[0]!.p <= hi)));
    const enough = inside.length > 0 && inside.length >= minCount;
    return {
      lo, hi, n: inside.length,
      confidence: enough ? mean(inside.map((r) => r.ranked[0]!.p)) : null,
      accuracy: enough ? inside.filter(leads).length / inside.length : null,
    };
  });
}

/** Expected calibration error: the mean of |accuracy - confidence| over buckets, weighted by bucket size. */
export function expectedCalibrationError(buckets: readonly Bucket[]): number | null {
  const used = buckets.filter((b) => b.confidence !== null && b.accuracy !== null);
  const n = used.reduce((a, b) => a + b.n, 0);
  return n ? used.reduce((a, b) => a + b.n * Math.abs(b.accuracy! - b.confidence!), 0) / n : null;
}

/** Offers a policy needed before one addressed the target. null: it stopped offering before any did. */
export function stepsSummary(steps: readonly (number | null)[]) {
  const reached = steps.filter((s): s is number => s !== null);
  return {
    n: steps.length,
    atFirst: reached.filter((s) => s === 1).length,
    reached: reached.length,
    never: steps.length - reached.length,
    median: median(reached),
    mean: mean(reached),
    max: reached.length ? Math.max(...reached) : null,
  };
}

export function countBy<T>(items: readonly T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of items) out[key(x)] = (out[key(x)] ?? 0) + 1;
  return out;
}
