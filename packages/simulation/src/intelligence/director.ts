import type { AccessibilityPrefs, ContentBundle, Diagnosis, Intervention, LearnerState, RankedIntervention, Scenario } from "@aftermath/contracts";
import { diagnose, expectedInfoGain, priorOf, type Posterior } from "./hypotheses.js";
import { masteryOf } from "./learner.js";

/**
 * Director: ranks candidate interventions by
 *   score = expected information gain (bits) + W_REL * relevance - W_BURDEN * burden
 * relevance = P(intervention addresses the true barrier) * mean concept need (1 - p_mastery).
 * Weights are authored design choices; see docs/intelligence.md for sensitivity analysis.
 */
export const W_REL = 1.0;
export const W_BURDEN = 0.5;
/** A prerequisite blocks only when there is evidence it is weak (missing evidence is not failure). */
export const PREREQ_MIN = 0.4;

export interface DirectorResult {
  diagnosis: Diagnosis;
  ranked: RankedIntervention[];
  /** Null when nothing is worth the learner's time: continue to the independent task. */
  recommended: string | null;
  /** True when the evidence points to sound reasoning, so no remediation is suggested. */
  proceed: boolean;
  capped: boolean;
}

export function posteriorFor(content: ContentBundle, s: LearnerState, scenario: Scenario): { post: Posterior; evidence: number; probes: number } {
  const h = s.hypotheses[scenario.id];
  return h
    ? { post: h.posterior, evidence: h.evidence.length, probes: h.probesUsed }
    : { post: priorOf(scenario.diagnostics.hypotheses), evidence: 0, probes: 0 };
}

export function suitsPrefs(i: Intervention, prefs: Pick<AccessibilityPrefs, "renderer">): boolean {
  return prefs.renderer === "3d" || i.representations.some((r) => r === "text" || r === "table" || r === "manipulative");
}

export function rankInterventions(
  content: ContentBundle,
  s: LearnerState,
  scenario: Scenario,
  prefs: Pick<AccessibilityPrefs, "renderer">,
  /** Interventions the learner declined for now. They stay listed but are not recommended. */
  skipped: readonly string[] = [],
): DirectorResult {
  const { post, evidence, probes } = posteriorFor(content, s, scenario);
  const diagnosis = diagnose(scenario.diagnostics, scenario.id, post, evidence);
  const capped = probes >= scenario.diagnostics.maxProbes;
  const ranked: RankedIntervention[] = scenario.interventionIds.map((id) => {
    const i = content.interventions.find((x) => x.id === id);
    if (!i) return { interventionId: id, score: -Infinity, expectedInfoGainBits: 0, relevance: 0, burden: 1, eligible: false, excludedReason: "missing content" };
    const ig = expectedInfoGain(post, i.expectedObservations);
    const pAddresses = i.hypothesisIds.reduce((a, h) => a + (post[h] ?? 0), 0);
    // Interventions without target concepts remove a non-conceptual barrier: their value is P(barrier) alone.
    const need =
      i.targetConcepts.length === 0
        ? 1
        : i.targetConcepts.reduce((a, c) => a + (1 - masteryOf(content, s, c).p), 0) / i.targetConcepts.length;
    const relevance = pAddresses * need;
    const score = ig + W_REL * relevance - W_BURDEN * i.burden;
    let excludedReason: string | undefined;
    const weakPrereq = i.prerequisites.find((c) => {
      const m = masteryOf(content, s, c);
      return m.n > 0 && m.p < PREREQ_MIN;
    });
    if ((s.exposures[i.id] ?? 0) > 0) excludedReason = "already completed";
    else if (!suitsPrefs(i, prefs)) excludedReason = "no representation for the chosen access settings";
    else if (weakPrereq) excludedReason = `prerequisite ${weakPrereq} not yet demonstrated`;
    else if (capped && (i.kind === "probe" || i.kind === "lab")) excludedReason = "diagnostic probe limit reached";
    else if (skipped.includes(i.id)) excludedReason = "skipped for now";
    return { interventionId: i.id, score, expectedInfoGainBits: ig, relevance, burden: i.burden, eligible: !excludedReason, excludedReason };
  });
  ranked.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || (a.interventionId < b.interventionId ? -1 : 1));
  const top = ranked.find((r) => r.eligible);
  const leadingKind = scenario.diagnostics.hypotheses.find((h) => h.id === diagnosis.leading?.id)?.kind;
  const proceed = !diagnosis.abstain && leadingKind === "sound";
  // Recommend only when the expected benefit outweighs the burden; otherwise the learner simply continues.
  const recommended = top && top.score > 0 && !proceed ? top.interventionId : null;
  return { diagnosis, ranked, recommended, proceed, capped };
}

/** Fixed baseline for evaluation: always the same authored order, no adaptation. */
export function fixedBaseline(scenario: Scenario, s: LearnerState): string | null {
  return scenario.interventionIds.find((id) => (s.exposures[id] ?? 0) === 0) ?? null;
}
