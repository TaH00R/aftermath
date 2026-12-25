/**
 * Study 1: the held-out authored cases, run through the real pipeline.
 * Explanations are scored on the whole case. The director and the fixed baseline are scored at the first
 * point where they would be asked: after the crisis evidence and before any follow-up in the story.
 */
import type { ContentBundle, LearnerState } from "@aftermath/contracts";
import { fixedBaseline, priorOf, rankInterventions } from "@aftermath/simulation";
import { AMBIGUOUS, CRISIS, PREFS, addresses, beforeFollowUps, crisisOf, judge, observe, stepsUntil, type Case } from "./cases.js";
import { abstention, brier, calibration, countBy, logLoss, stepsSummary, tally, topK, type Scored } from "./metrics.js";

/** Confidence buckets for the authored cases. A bucket shows its accuracy only from MIN_BUCKET cases up. */
export const EDGES = [0, 0.4, 0.55, 0.7, 0.85, 1];
export const MIN_BUCKET = 5;

type Policy = (l: LearnerState) => string | null;

export function authoredStudy(content: ContentBundle, cases: readonly Case[]) {
  const crisis = crisisOf(content);
  const kindOf = (truth: string) => crisis.diagnostics.hypotheses.find((h) => h.id === truth)?.kind;
  const policies: Record<"director" | "baseline", Policy> = {
    director: (l) => rankInterventions(content, l, crisis, PREFS).recommended,
    baseline: (l) => fixedBaseline(crisis, l),
  };

  const rows = cases.map((c) => {
    const log = observe(content, c.steps);
    const { learner, director } = judge(content, log);
    const d = director.diagnosis;
    const start = judge(content, observe(content, beforeFollowUps(c))).learner;
    const targeted = c.nextStep.length > 0;
    const offer = (policy: Policy) => {
      const first = policy(start);
      return { first, relevant: targeted ? addresses(content, first, c.nextStep) : null, steps: targeted ? stepsUntil(content, c, start, policy) : null };
    };
    return {
      id: c.id, category: c.category, story: c.story, truth: c.truth, nextStep: c.nextStep,
      evidence: learner.hypotheses[CRISIS]?.evidence.map((e) => `${e.signalId}:${e.outcome}`) ?? [],
      /** How many of those the director had when it made its first offer. */
      evidenceAtOffer: start.hypotheses[CRISIS]?.evidence.length ?? 0,
      assisted: log.some((o) => o.assisted),
      leading: d.leading, runnerUp: d.runnerUp, abstain: d.abstain, reason: d.reason, ranked: d.ranked,
      director: offer(policies.director), baseline: offer(policies.baseline),
    };
  });
  type Row = (typeof rows)[number];

  const scored = (r: Row): Scored => ({ truth: r.truth === AMBIGUOUS ? null : r.truth, ranked: r.ranked, abstain: r.abstain });
  const explanations = (rs: readonly Row[]) => {
    const s = rs.map(scored);
    return { n: rs.length, top1: topK(s, 1), top2: topK(s, 2), ...abstention(s), brier: brier(s), logLoss: logLoss(s) };
  };
  const offers = (rs: readonly Row[], who: "director" | "baseline") => {
    const targeted = rs.filter((r) => r[who].relevant !== null);
    const sound = rs.filter((r) => kindOf(r.truth) === "sound");
    return {
      /** The first offer addresses a hypothesis the case names as a good next step. */
      firstRelevant: tally(targeted.filter((r) => r[who].relevant).length, targeted.length),
      /** Nothing was offered although the case names a next step. */
      firstNothing: tally(targeted.filter((r) => r[who].first === null).length, targeted.length),
      steps: stepsSummary(targeted.map((r) => r[who].steps)),
      nothingWhenSound: tally(sound.filter((r) => r[who].first === null).length, sound.length),
      offered: countBy(rs, (r) => r[who].first ?? "nothing"),
    };
  };
  const categories = [...new Set(rows.map((r) => r.category))];
  const withTruth = rows.filter((r) => r.truth !== AMBIGUOUS);
  // The same scores for a model that never looks at the evidence: the authored prior, and a flat guess.
  const ranked = (post: Record<string, number>) => Object.entries(post).map(([id, p]) => ({ id, p })).sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
  const prior = priorOf(crisis.diagnostics.hypotheses);
  const flat = Object.fromEntries(Object.keys(prior).map((h) => [h, 1 / Object.keys(prior).length]));
  const reference = (post: Record<string, number>) => {
    const s = withTruth.map((r) => ({ ...scored(r), ranked: ranked(post) }));
    return { top1: topK(s, 1), brier: brier(s), logLoss: logLoss(s) };
  };

  // Assisted evidence against the same evidence with the assisted flag cleared.
  const helped = cases.map((c) => observe(content, c.steps)).filter((log) => log.some((o) => o.assisted));
  const assisted = { cases: helped.length, posteriorSame: 0, recommendationSame: 0, masteryLower: 0, masterySame: 0, masteryHigher: 0 };
  for (const log of helped) {
    const a = judge(content, log);
    const b = judge(content, log.map((o) => ({ ...o, assisted: false })));
    assisted.posteriorSame += Number(JSON.stringify(a.learner.hypotheses) === JSON.stringify(b.learner.hypotheses));
    assisted.recommendationSame += Number(a.director.recommended === b.director.recommended);
    for (const [concept, m] of Object.entries(a.learner.mastery)) {
      const plain = b.learner.mastery[concept]!.p;
      if (m.p < plain) assisted.masteryLower++;
      else if (m.p > plain) assisted.masteryHigher++;
      else assisted.masterySame++;
    }
  }

  return {
    counts: {
      cases: rows.length,
      withOneExplanation: withTruth.length,
      ambiguous: rows.length - withTruth.length,
      byCategory: countBy(rows, (r) => r.category),
      byTruth: countBy(rows, (r) => r.truth),
      distinctEvidencePatterns: new Set(rows.map((r) => r.evidence.join(" | "))).size,
      noEvidence: rows.filter((r) => r.evidence.length === 0).length,
    },
    overall: explanations(rows),
    byCategory: categories.map((category) => {
      const rs = rows.filter((r) => r.category === category);
      return { category, ...explanations(rs), directorFirstRelevant: offers(rs, "director").firstRelevant, baselineFirstRelevant: offers(rs, "baseline").firstRelevant };
    }),
    reference: { prior: reference(prior), uniform: reference(flat) },
    calibration: calibration(rows.map(scored), EDGES, MIN_BUCKET),
    calibrationMinCount: MIN_BUCKET,
    /** Cases where the model named an explanation that is not the authored one, or named one in an ambiguous case. */
    namedWrongly: rows.filter((r) => !r.abstain && r.leading?.id !== r.truth).map((r) => ({ id: r.id, truth: r.truth, named: r.leading!.id, p: r.leading!.p })),
    director: offers(rows, "director"),
    baseline: offers(rows, "baseline"),
    /** Reference with no model at all: the same intervention offered first in every case. */
    constantFirstOffer: crisis.interventionIds.map((id) => {
      const targeted = rows.filter((r) => r.nextStep.length > 0);
      return { id, relevant: tally(targeted.filter((r) => addresses(content, id, r.nextStep)).length, targeted.length) };
    }),
    assisted,
    cases: rows,
  };
}
