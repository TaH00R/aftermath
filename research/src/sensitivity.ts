/**
 * Sensitivity of the authored-case results to the authored parameters, and what each signal's table can
 * tell apart. Everything here is synthetic: the same authored cases, re-scored with perturbed parameters.
 */
import type { BktParams, ContentBundle, Observation } from "@aftermath/contracts";
import { W_BURDEN, W_REL, bktUpdate, expectedInfoGain, likelihood, mulberry32, priorOf, type DirectorResult } from "@aftermath/simulation";
import { beforeFollowUps, crisisOf, judge, observe, type Case } from "./cases.js";
import { tally } from "./metrics.js";
import { signalsOf } from "./simulated.js";

export const GROUPS = ["priors", "likelihoods", "thresholds", "weights", "bkt"] as const;
export type Group = (typeof GROUPS)[number];
/** Each parameter in a group is multiplied by 1 + level * u, with u drawn uniformly from [-1, 1]. */
export const LEVELS = [0.1, 0.25, 0.5];

/**
 * The director's selection rule, re-applied with other weights. director.ts keeps its weights as constants,
 * so this copy is the only way to vary them from here. It is checked against the engine at the authored weights.
 */
export function recommend(r: DirectorResult, wRel = W_REL, wBurden = W_BURDEN): string | null {
  const top = r.ranked
    .map((x) => ({ ...x, score: x.expectedInfoGainBits + wRel * x.relevance - wBurden * x.burden }))
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || (a.interventionId < b.interventionId ? -1 : 1))
    .find((x) => x.eligible);
  return top && top.score > 0 && !r.proceed ? top.interventionId : null;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const normalise = (xs: readonly number[]) => {
  const z = xs.reduce((a, b) => a + b, 0);
  return xs.map((x) => x / z);
};

/** A copy of the content with one group of parameters perturbed. Priors and likelihood rows are renormalised. */
export function perturb(content: ContentBundle, group: Group, level: number, rand: () => number) {
  const copy = structuredClone(content);
  const jitter = (x: number) => x * (1 + level * (2 * rand() - 1));
  const weights = { rel: W_REL, burden: W_BURDEN };
  // A variant scenario shares its diagnostic model with the crisis it comes from: perturb each model once.
  const models = [...new Set(copy.scenarios.map((s) => s.diagnostics))];
  if (group === "priors") {
    for (const m of models) normalise(m.hypotheses.map((h) => jitter(h.prior))).forEach((p, i) => (m.hypotheses[i]!.prior = p));
  } else if (group === "likelihoods") {
    for (const signal of [...models.flatMap((m) => m.signals), ...copy.interventions.map((i) => i.expectedObservations)])
      for (const h of Object.keys(signal.likelihoods)) signal.likelihoods[h] = normalise(signal.likelihoods[h]!.map(jitter));
  } else if (group === "thresholds") {
    for (const m of models) {
      m.abstainBelow = clamp(jitter(m.abstainBelow), 0, 1);
      m.minMargin = clamp(jitter(m.minMargin), 0, 1);
    }
  } else if (group === "weights") {
    weights.rel = jitter(W_REL);
    weights.burden = jitter(W_BURDEN);
  } else {
    // Slip and guess stay below one half so that guess + slip < 1, as the content validator requires.
    for (const c of copy.concepts)
      for (const key of ["prior", "slip", "guess", "transit"] as const) c.bkt[key] = clamp(jitter(c.bkt[key]), 0.01, key === "slip" || key === "guess" ? 0.49 : 0.99);
  }
  return { content: copy, weights };
}

/**
 * How often the leading explanation, the decision to abstain and the first recommendation change when a
 * group of parameters is perturbed. The explanation is read on the whole case and the recommendation at the
 * decision point, as in study 1.
 */
export function sensitivityStudy(content: ContentBundle, cases: readonly Case[], seed: number, replicates: number) {
  const logs = cases.map((c) => ({ whole: observe(content, c.steps), start: observe(content, beforeFollowUps(c)) }));
  const read = (cont: ContentBundle, w: { rel: number; burden: number }, log: { whole: Observation[]; start: Observation[] }) => {
    const whole = judge(cont, log.whole).director;
    const start = log.start.length === log.whole.length ? whole : judge(cont, log.start).director;
    return { leading: whole.diagnosis.leading?.id ?? null, abstain: whole.diagnosis.abstain, recommendation: recommend(start, w.rel, w.burden) };
  };
  const base = logs.map((log) => read(content, { rel: W_REL, burden: W_BURDEN }, log));
  const keys = ["leading", "abstain", "recommendation"] as const;
  const engine = logs.flatMap((log) => [judge(content, log.whole).director, judge(content, log.start).director]);
  /** The copied selection rule gives the engine's own recommendation at the authored weights. */
  const selectionRuleMatchesEngine = tally(engine.filter((d) => recommend(d) === d.recommended).length, engine.length);
  const rows = GROUPS.flatMap((group, g) =>
    LEVELS.map((level, l) => {
      const rand = mulberry32(seed + 100 * g + l);
      const changes = { leading: 0, abstain: 0, recommendation: 0 };
      const ever = { leading: new Set<number>(), abstain: new Set<number>(), recommendation: new Set<number>() };
      for (let r = 0; r < replicates; r++) {
        const p = perturb(content, group, level, rand);
        logs.forEach((log, i) => {
          const now = read(p.content, p.weights, log);
          for (const k of keys)
            if (now[k] !== base[i]![k]) {
              changes[k]++;
              ever[k].add(i);
            }
        });
      }
      const n = replicates * cases.length;
      return {
        group, level, replicates,
        leading: tally(changes.leading, n), abstain: tally(changes.abstain, n), recommendation: tally(changes.recommendation, n),
        /** Cases that changed in at least one replicate. */
        casesEver: { leading: ever.leading.size, abstain: ever.abstain.size, recommendation: ever.recommendation.size },
      };
    }),
  );
  return { selectionRuleMatchesEngine, rows };
}

/** What each signal's likelihood table can tell apart, read from the tables alone. */
export function signalInformation(content: ContentBundle) {
  const hypotheses = crisisOf(content).diagnostics.hypotheses;
  const prior = priorOf(hypotheses);
  const ids = hypotheses.map((h) => h.id);
  const signals = signalsOf(content);
  /** Total variation distance between two hypotheses' rows: 0 means the signal cannot tell them apart, 1 means it always can. */
  const distance = (s: (typeof signals)[number], a: string, b: string) => s.outcomes.reduce((t, _, i) => t + Math.abs(likelihood(s, a, i) - likelihood(s, b, i)), 0) / 2;
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as const));
  return {
    signals: signals.map((s) => ({
      signal: s.id,
      outcomes: s.outcomes.length,
      /** Expected reduction in uncertainty about the explanation when this signal is the first evidence, in bits. */
      infoGainBits: expectedInfoGain(prior, s),
      identicalRows: pairs.filter(([a, b]) => distance(s, a, b) < 1e-9).map(([a, b]) => `${a} = ${b}`),
    })),
    /** For each pair of explanations, the single signal that separates them best, weakest pairs first. */
    pairs: pairs
      .map(([a, b]) => {
        const best = signals.map((s) => ({ signal: s.id, distance: distance(s, a, b) })).sort((x, y) => y.distance - x.distance)[0]!;
        return { a, b, bestSignal: best.signal, distance: best.distance };
      })
      .sort((x, y) => x.distance - y.distance || (x.a + x.b < y.a + y.b ? -1 : 1)),
  };
}

/** Answer sequences for the mastery trajectories. 1 correct, 0 incorrect, A assisted correct, a assisted incorrect. */
export const SEQUENCES: Record<string, string> = {
  "four correct": "1111",
  "four incorrect": "0000",
  "two incorrect, then two correct": "0011",
  "two correct, then two incorrect": "1100",
  "four correct with a hint": "AAAA",
  "four incorrect with a hint": "aaaa",
};
/** Each BKT parameter is tried at these multiples of its authored value, one at a time. */
export const BKT_SCALES = [0.5, 1.5];

export const trajectory = (params: BktParams, sequence: string): number[] =>
  [...sequence].reduce<number[]>((ps, ch) => [...ps, bktUpdate(ps.at(-1)!, ch === "1" || ch === "A", params, ch === "A" || ch === "a")], [params.prior]);

/** Mastery after each answer, for fixed answer sequences, at the authored parameters and with one parameter scaled. */
export function bktTrajectories(content: ContentBundle) {
  const conceptId = crisisOf(content).predictionTargets[0]!.conceptIds[0]!;
  const authored = content.concepts.find((c) => c.id === conceptId)!.bkt;
  const settings = [
    { setting: "authored", params: authored },
    ...(["prior", "slip", "guess", "transit"] as const).flatMap((key) => BKT_SCALES.map((f) => ({ setting: `${key} x${f}`, params: { ...authored, [key]: authored[key] * f } }))),
  ];
  return {
    concept: conceptId,
    authored,
    rows: Object.entries(SEQUENCES).flatMap(([sequence, code]) => settings.map((s) => ({ sequence, ...s, p: trajectory(s.params, code) }))),
  };
}
