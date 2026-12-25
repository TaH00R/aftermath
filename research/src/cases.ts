/**
 * Held-out authored cases: descriptions, written one at a time, of what an imagined learner did, with the
 * explanation the author gave them. They are not people and are not sampled from the model's tables. This file turns a case into
 * evidence using only the engine's own evidence functions, so the evaluation runs the real pipeline.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ContentBundle, Intervention, LearnerState, Observation, Scenario } from "@aftermath/contracts";
import {
  answerObservation,
  applyObservation,
  labObservation,
  learnerFromLog,
  moduleFor,
  rankInterventions,
  replay,
  runObservations,
  selfReportObservation,
  type DirectorResult,
} from "@aftermath/simulation";

/** The crisis every case is about. Its barrier hypotheses are the ones scored. */
export const CRISIS = "harvest";
export const AMBIGUOUS = "ambiguous";
/** The default view. Access settings do not change a recommendation (counted in engineering.ts). */
export const PREFS = { renderer: "3d" } as const;
/** How a learner answers the "was that easier?" self-report when the story does not say. */
const NEUTRAL_REPORT = "same";

export type Step =
  /** One attempt at a scenario, as engine actions from a fresh state. `helped`: help was asked for. `rejects`: actions the engine should refuse. */
  | { run: unknown[]; scenario?: string; helped?: boolean; rejects?: number }
  /** The optional self-report after the season (signal self.clarity). */
  | { report: string }
  /** A completed follow-up: the lab option chosen, the answer given, or the self-report. */
  | { intervention: string; response: unknown }
  /** An answer to a baseline, transfer or post item. `hinted`: the hint was shown first. */
  | { answer: string; value: unknown; hinted?: boolean };

export interface Case {
  id: string;
  category: string;
  /** One line: what the learner did. */
  story: string;
  steps: Step[];
  /** A hypothesis id, or "ambiguous" when the right behaviour is to abstain. */
  truth: string;
  /** Hypotheses a good next step would address. Empty: none in particular (for sound reasoning: none at all). */
  nextStep: string[];
}

function find<T extends { id: string }>(xs: readonly T[], id: string, what: string): T {
  const x = xs.find((y) => y.id === id);
  if (!x) throw new Error(`unknown ${what} ${id}`);
  return x;
}

export const crisisOf = (content: ContentBundle): Scenario => find(content.scenarios, CRISIS, "scenario");
export const interventionOf = (content: ContentBundle, id: string): Intervention => find(content.interventions, id, "intervention");

/** The observation a completed follow-up produces, with the same context the app passes (apps/web/src/game/session.ts). */
export function followUp(content: ContentBundle, id: string, response: unknown, seq: number): Observation {
  const i = interventionOf(content, id);
  const ctx = { seq, scenarioId: CRISIS };
  if (i.lab) {
    const obs = labObservation(i, String(response), ctx);
    if (!obs?.outcome) throw new Error(`${id}: ${String(response)} is not one of its options`);
    return obs;
  }
  if (i.assessmentId) {
    // A worked example shows the method first, so its check question counts as assisted.
    const { observation } = answerObservation(find(content.assessments, i.assessmentId, "assessment"), response, { ...ctx, assisted: i.kind === "worked-example" });
    if (!observation.outcome) throw new Error(`${id}: the answer ${String(response)} maps to no outcome`);
    return observation;
  }
  if (!i.expectedObservations.outcomes.includes(String(response))) throw new Error(`${id}: ${String(response)} is not one of its outcomes`);
  return selfReportObservation(i.id, i.expectedObservations.id, String(response), ctx);
}

/** The answer a learner with no difficulty of this kind would give. */
export function correctResponse(content: ContentBundle, id: string): unknown {
  const i = interventionOf(content, id);
  if (i.lab) return i.lab.prediction.correct;
  if (!i.assessmentId) return NEUTRAL_REPORT;
  const v = find(content.assessments, i.assessmentId, "assessment").answerValidator;
  return v.type === "choice" ? v.correct : v.target;
}

/** The evidence a list of steps produces. A season that did not finish, or a step that was skipped, produces none. */
export function observe(content: ContentBundle, steps: readonly Step[]): Observation[] {
  const out: Observation[] = [];
  const attempts: Record<string, number> = {};
  for (const step of steps) {
    const seq = out.length;
    if ("run" in step) {
      const scenario = find(content.scenarios, step.scenario ?? CRISIS, "scenario");
      const n = (attempts[scenario.id] = (attempts[scenario.id] ?? 0) + 1);
      const played = replay(moduleFor(scenario), scenario, step.run);
      if (played.rejected.length !== (step.rejects ?? 0))
        throw new Error(`the engine rejected ${played.rejected.length} actions of a run, the case expects ${step.rejects ?? 0}`);
      // As in the app: help during an attempt, or a second attempt at the same numbers, makes its evidence assisted.
      out.push(...runObservations(content, scenario, played.state, `${scenario.id}#${n}`, { seq, assisted: step.helped === true || n > 1 }));
    } else if ("report" in step) {
      if (!find(crisisOf(content).diagnostics.signals, "self.clarity", "signal").outcomes.includes(step.report)) throw new Error(`self.clarity has no outcome ${step.report}`);
      out.push(selfReportObservation(CRISIS, "self.clarity", step.report, { seq, scenarioId: CRISIS }));
    } else if ("intervention" in step) out.push(followUp(content, step.intervention, step.response, seq));
    else out.push(answerObservation(find(content.assessments, step.answer, "assessment"), step.value, { seq, assisted: step.hinted === true }).observation);
  }
  return out;
}

/** The steps before the first follow-up: the first point at which the director would be asked. */
export function beforeFollowUps(c: Case): Step[] {
  const cut = c.steps.findIndex((s) => "intervention" in s);
  return cut < 0 ? c.steps : c.steps.slice(0, cut);
}

export interface Judged {
  learner: LearnerState;
  director: DirectorResult;
}

/** The learner model's reading of an evidence log: mastery, hypotheses, diagnosis and the director's ranking. */
export function judge(content: ContentBundle, log: readonly Observation[]): Judged {
  const learner = learnerFromLog(content, log);
  return { learner, director: rankInterventions(content, learner, crisisOf(content), PREFS) };
}

export const addresses = (content: ContentBundle, interventionId: string | null, targets: readonly string[]): boolean =>
  content.interventions.find((i) => i.id === interventionId)?.hypothesisIds.some((h) => targets.includes(h)) ?? false;

/**
 * Follow a policy from a learner state, completing each follow-up it offers, until one addresses a target.
 * The learner answers as in the story when it covers that follow-up, and correctly otherwise.
 * Returns the number of offers this took, or null when the policy stopped offering first.
 */
export function stepsUntil(content: ContentBundle, c: Case, start: LearnerState, policy: (l: LearnerState) => string | null): number | null {
  let learner = start;
  for (let n = 1; n <= crisisOf(content).interventionIds.length; n++) {
    const id = policy(learner);
    if (!id) return null;
    if (addresses(content, id, c.nextStep)) return n;
    const told = c.steps.find((s) => "intervention" in s && s.intervention === id) as { response: unknown } | undefined;
    learner = applyObservation(content, learner, followUp(content, id, told ? told.response : correctResponse(content, id), 1000 + n));
  }
  return null;
}

/** Problems that make a case unusable. An empty list means every case can be scored. */
export function checkCases(content: ContentBundle, cases: readonly Case[]): string[] {
  const problems: string[] = [];
  const hypotheses = crisisOf(content).diagnostics.hypotheses;
  const ids = new Set(hypotheses.map((h) => h.id));
  const seen = new Set<string>();
  for (const c of cases) {
    const bad = (why: string) => problems.push(`${c.id}: ${why}`);
    if (seen.has(c.id)) bad("duplicate id");
    seen.add(c.id);
    if (!c.story?.trim()) bad("no story");
    if (c.truth !== AMBIGUOUS && !ids.has(c.truth)) bad(`truth ${c.truth} is not a hypothesis`);
    for (const h of c.nextStep) if (!ids.has(h)) bad(`next step names unknown hypothesis ${h}`);
    if (hypotheses.find((h) => h.id === c.truth)?.kind === "sound" && c.nextStep.length) bad("sound reasoning needs no next step");
    try {
      observe(content, c.steps);
    } catch (e) {
      bad((e as Error).message);
    }
  }
  return problems;
}

/** Read every case file in a folder. Each file is { category, about, cases: [...] }. */
export function loadCases(dir: string, content: ContentBundle): Case[] {
  const cases = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .flatMap((file) => {
      const { category, cases } = JSON.parse(readFileSync(join(dir, file), "utf8")) as { category: string; cases: Omit<Case, "category">[] };
      return cases.map((c): Case => ({ ...c, category }));
    });
  const problems = checkCases(content, cases);
  if (problems.length) throw new Error(`invalid cases:\n${problems.join("\n")}`);
  return cases;
}
