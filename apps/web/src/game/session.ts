// The learner's session as plain data, and every way it can change. No React, no storage, no clock:
// each function takes a session and returns a new one, so the whole loop can be tested in Node.
import { DEFAULT_PREFS, type AccessibilityPrefs, type Assessment, type DistrictId, type Intervention, type LearnerState, type Observation, type Scenario } from "@aftermath/contracts";
import {
  answerObservation,
  causesFor,
  checkpoints,
  cityId,
  claimObservation,
  evaluateObjectives,
  fork,
  hashState,
  isPractice,
  judgeClaim,
  labObservation,
  LOWEST_START,
  masteryOf,
  learnerFromLog,
  moduleFor,
  objectsOf,
  rankInterventions,
  replay,
  rootBranch,
  RELEASED_SEEDS,
  runObservations,
  selfReportObservation,
  startFrom,
  transition,
  variantId,
  type AnswerResult,
  type BaseState,
  type Branch,
  type Checkpoint,
  type CityStart,
  type Confidence,
  type DirectorResult,
  type Judgement,
  type ObjectiveStatus,
  type RejectCode,
} from "@aftermath/simulation";
import { causes, content, scenarioById } from "../content.js";

export const SESSION_VERSION = 2;

/** Where the learner is in the loop. Settings, Mirror and About open over any phase and are not phases. */
export type Phase = "landing" | "access" | "awakening" | "world" | "crisis" | "review" | "intervention" | "echo" | "transfer" | "restored";

export interface Attempt {
  /** `${scenarioId}#${n}` */
  id: string;
  scenarioId: string;
  n: number;
  /** branches[0] is the learner's own line. The rest are Echo forks: what-ifs that are never evidence. */
  branches: Branch[];
  activeBranchId: string;
  /** Hash of the main line's state, checked when a saved session is loaded. */
  hash: string;
  /** The same check for each Echo fork, by branch id. */
  forkHashes: Record<string, string>;
  /** Help was asked for during this attempt, so its evidence is marked as assisted. */
  hinted: boolean;
  /** The main line's evidence has been recorded. */
  recorded: boolean;
}

export interface AnswerRecord {
  assessmentId: string;
  answer: unknown;
  correct: boolean;
  assisted: boolean;
  /** Only the first answer to an item is evidence. Later tries are practice. */
  tries: number;
}

/**
 * One measurement the learner took from an object, as it stood at that moment. Readings and claims are the
 * learner's notes about the simulated world. They are not Observations, which are evidence about reasoning.
 */
export interface Reading {
  /** `${attemptId}/r${n}` */
  id: string;
  attemptId: string;
  branchId: string;
  objectId: string;
  label: string;
  /** The engine's own words, with the unit. */
  value: string;
  tick: number;
}

export interface ClaimVersion {
  causeId: string;
  readingIds: string[];
  confidence: Confidence | null;
  /** The step of the learner's timeline at which it was made. */
  tick: number;
}

/** What the learner thinks holds one object back. Changing it adds a version, so the reasoning can be looked back on. */
export interface Claim {
  attemptId: string;
  objectId: string;
  /** Oldest first. The last one is the current claim. */
  versions: ClaimVersion[];
}

export interface Session {
  version: typeof SESSION_VERSION;
  id: string;
  phase: Phase;
  prefs: AccessibilityPrefs;
  /** Research use of anonymous data. null: not asked yet. */
  consent: boolean | null;
  district: DistrictId | null;
  attempts: Attempt[];
  activeAttemptId: string | null;
  /** The intervention open in the "intervention" phase. */
  interventionId: string | null;
  skipped: string[];
  labs: Record<string, { choice: string; done: boolean }>;
  /** Hints shown, by assessment id, before an answer was given. */
  hints: string[];
  answers: Record<string, AnswerRecord>;
  /** Append-only evidence log. The learner model is always recomputed from it. */
  observations: Observation[];
  /** The object in focus, in either view. */
  selectedId: string | null;
  readings: Reading[];
  claims: Claim[];
}

export const newSession = (id: string, prefs: AccessibilityPrefs = DEFAULT_PREFS): Session => ({
  version: SESSION_VERSION, id, phase: "landing", prefs, consent: null, district: null, attempts: [], activeAttemptId: null,
  interventionId: null, skipped: [], labs: {}, hints: [], answers: {}, observations: [], selectedId: null, readings: [], claims: [],
});

// ---------------------------------------------------------------- content lookups

export interface DistrictPlan {
  district: DistrictId;
  /** The crisis itself. */
  main: Scenario;
  /** The independent attempt with different numbers, if one is authored. */
  retry: Scenario | null;
}

/** Districts that have a crisis authored and a simulation module to run it. */
export function districtPlans(): DistrictPlan[] {
  return content.scenarios
    .filter((s) => !s.variantOf)
    .map((main) => ({ district: main.district, main, retry: content.scenarios.find((r) => r.variantOf === main.id && r.independent === true) ?? null }));
}

export const planFor = (district: DistrictId): DistrictPlan | null => districtPlans().find((p) => p.district === district) ?? null;
/** The crisis a scenario belongs to: itself, or the scenario it is a variant of. */
export const mainOf = (scenario: Scenario): Scenario => (scenario.variantOf ? scenarioById(scenario.variantOf) : scenario);
export const assessmentById = (id: string): Assessment | undefined => content.assessments.find((a) => a.id === id);
export const interventionById = (id: string): Intervention | undefined => content.interventions.find((i) => i.id === id);

// ---------------------------------------------------------------- derived state

const stateCache = new WeakMap<readonly unknown[], BaseState>();
/** State of a branch. Branch action lists are never mutated, so the list itself is the cache key. */
export function branchState(scenario: Scenario, branch: Branch): BaseState {
  let s = stateCache.get(branch.actions);
  if (!s) stateCache.set(branch.actions, (s = replay(moduleFor(scenario), scenario, branch.actions).state));
  return s;
}

export const activeAttempt = (s: Session): Attempt | null => s.attempts.find((a) => a.id === s.activeAttemptId) ?? null;
export const mainBranch = (a: Attempt): Branch => a.branches[0]!;
export const activeBranch = (a: Attempt): Branch => a.branches.find((b) => b.id === a.activeBranchId) ?? mainBranch(a);
export const isWhatIf = (a: Attempt): boolean => a.activeBranchId !== mainBranch(a).id;

export interface Play {
  attempt: Attempt;
  scenario: Scenario;
  branch: Branch;
  state: BaseState;
  /** True while looking at an Echo fork instead of the learner's own line. */
  whatIf: boolean;
  objectives: ObjectiveStatus[];
}

/** Everything a crisis screen needs about the attempt in play. */
export function currentPlay(s: Session): Play | null {
  const attempt = activeAttempt(s);
  if (!attempt) return null;
  const scenario = scenarioById(attempt.scenarioId);
  const branch = activeBranch(attempt);
  const state = branchState(scenario, branch);
  return { attempt, scenario, branch, state, whatIf: isWhatIf(attempt), objectives: evaluateObjectives(moduleFor(scenario), scenario, state) };
}

const learnerCache = new WeakMap<readonly Observation[], LearnerState>();
export function learnerOf(s: Session): LearnerState {
  let l = learnerCache.get(s.observations);
  if (!l) learnerCache.set(s.observations, (l = learnerFromLog(content, s.observations)));
  return l;
}

/** What the director would do next for this crisis, given the evidence so far and what was declined. */
export const directorFor = (s: Session, scenario: Scenario): DirectorResult => rankInterventions(content, learnerOf(s), scenario, s.prefs, s.skipped);

/**
 * What there is to say about one idea on the map: nothing yet, some evidence, evidence that it can be used, or that it
 * was used unaided in a problem about something else. It names evidence, never a level of ability.
 */
export type ConceptState = "none" | "some" | "shown" | "transfer";
export function conceptState(s: Session, conceptId: string): ConceptState {
  const carried = content.assessments.some((a) => a.role === "transfer" && a.conceptIds.includes(conceptId) && s.answers[a.id]?.correct === true && s.answers[a.id]?.assisted === false && s.answers[a.id]?.tries === 1);
  const m = masteryOf(content, learnerOf(s), conceptId);
  return carried ? "transfer" : m.n === 0 ? "none" : m.p >= 0.6 ? "shown" : "some";
}

export type MilestoneId = "solved" | "retry" | "transfer";
export interface Milestone {
  id: MilestoneId;
  done: boolean;
}
export type Recovery = "damaged" | "stabilizing" | "restored";

/** The end of the first line of a crisis that met every goal, if there is one. */
function solution(s: Session, scenario: Scenario): BaseState | null {
  for (const a of s.attempts)
    if (a.scenarioId === scenario.id)
      for (const b of a.branches) {
        const st = branchState(scenario, b);
        if (st.status === "complete" && evaluateObjectives(moduleFor(scenario), scenario, st).every((o) => o.met)) return st;
      }
  return null;
}
const solvedIn = (s: Session, scenario: Scenario): boolean => solution(s, scenario) !== null;

/** The districts whose crisis still has to be solved before the finale opens. Practice never counts, here or there. */
export const beforeFinale = (s: Session): DistrictId[] => districtPlans().filter((p) => !solvedIn(s, p.main)).map((p) => p.district);

/** What the city starts the finale with: the learner's own results in the three districts, inside the model's bounds. */
export function finaleStart(s: Session): CityStart {
  const result = (district: DistrictId): Record<string, number> => {
    const main = planFor(district)?.main;
    const end = main && solution(s, main);
    return end ? moduleFor(main).metrics(end) : {};
  };
  const [fields, foundry, exchange] = [result("fields"), result("foundry"), result("exchange")];
  const hours = Number(planFor("foundry")?.main.rules.ticks ?? 1) * Number(planFor("foundry")?.main.rules.hoursPerTick ?? 1);
  return startFrom({ harvestKg: fields.totalYield ?? 0, servedKw: (foundry.servedKwh ?? 0) / hours, profit: exchange.profit ?? 0 });
}

const inFinale = (a: Attempt): boolean => a.scenarioId.startsWith("city~") && !isPractice(a.scenarioId);
export const finaleSolved = (s: Session): boolean => s.attempts.filter(inFinale).some((a) => solvedIn(s, scenarioById(a.scenarioId)));

/**
 * What a district's recovery rests on: a plan that meets every objective, the same in the independent
 * attempt, and the transfer problems attempted. Milestones record what was done, never how well a person scored.
 */
export function milestones(s: Session, district: DistrictId): Milestone[] {
  const plan = planFor(district);
  if (!plan) return [];
  const out: Milestone[] = [{ id: "solved", done: solvedIn(s, plan.main) }];
  if (plan.retry) out.push({ id: "retry", done: solvedIn(s, plan.retry) });
  out.push({ id: "transfer", done: plan.main.transferAssessmentIds.length > 0 && plan.main.transferAssessmentIds.every((id) => s.answers[id]) });
  return out;
}

export function recoveryOf(s: Session, district: DistrictId): Recovery {
  if (district === "nexus") return finaleSolved(s) ? "restored" : s.attempts.some(inFinale) ? "stabilizing" : "damaged";
  const m = milestones(s, district);
  const done = m.filter((x) => x.done).length;
  return m.length > 0 && done === m.length ? "restored" : done > 0 ? "stabilizing" : "damaged";
}

/** How much of the city is back: the share of all milestones that are done, and how many districts are fully restored. */
export function cityRecovery(s: Session): { share: number; restored: number } {
  const all = districtPlans().map((p) => milestones(s, p.district));
  const marks = all.flat();
  return { share: marks.length ? marks.filter((m) => m.done).length / marks.length : 0, restored: all.filter((m) => m.length > 0 && m.every((x) => x.done)).length };
}

/** Checkpoints of the learner's own line, for choosing where to fork in Echo. */
export const echoCheckpoints = (a: Attempt): Checkpoint[] => {
  const scenario = scenarioById(a.scenarioId);
  return checkpoints(moduleFor(scenario), scenario, mainBranch(a).actions);
};

// ---------------------------------------------------------------- changes

const withAttempt = (s: Session, a: Attempt): Session => ({ ...s, attempts: s.attempts.map((x) => (x.id === a.id ? a : x)) });
const record = (s: Session, obs: readonly Observation[]): Session => (obs.length ? { ...s, observations: [...s.observations, ...obs] } : s);
const nextSeq = (s: Session): number => s.observations.reduce((m, o) => Math.max(m, o.seq + 1), 0);

export const setPrefs = (s: Session, patch: Partial<AccessibilityPrefs>): Session => ({ ...s, prefs: { ...s.prefs, ...patch } });
export const setConsent = (s: Session, consent: boolean): Session => ({ ...s, consent });
export const goTo = (s: Session, phase: Phase): Session => ({ ...s, phase });

/** Start a fresh attempt at a scenario and move to the crisis. */
export function startAttempt(s: Session, scenarioId: string): Session {
  const scenario = scenarioById(scenarioId);
  const n = s.attempts.filter((a) => a.scenarioId === scenarioId).length + 1;
  const main = rootBranch();
  const attempt: Attempt = {
    id: `${scenarioId}#${n}`, scenarioId, n, branches: [main], activeBranchId: main.id,
    hash: hashState(branchState(scenario, main)), forkHashes: {}, hinted: false, recorded: false,
  };
  return { ...s, district: scenario.district, attempts: [...s.attempts, attempt], activeAttemptId: attempt.id, selectedId: null, phase: "crisis" };
}

/** Enter a district: continue its crisis where it was left, or begin it. */
export function enterDistrict(s: Session, district: DistrictId): Session {
  const plan = planFor(district);
  if (!plan) return s;
  const latest = [...s.attempts].reverse().find((a) => a.scenarioId === plan.main.id || a.scenarioId === plan.retry?.id);
  return latest ? { ...s, district, activeAttemptId: latest.id, selectedId: null, phase: "crisis" } : startAttempt(s, plan.main.id);
}

/** Open the finale, or go on with the one that is open. It cannot be opened before the three crises are solved. */
export function startFinale(s: Session): Session {
  if (beforeFinale(s).length > 0) return s;
  const open = [...s.attempts].reverse().find(inFinale);
  if (open && branchState(scenarioById(open.scenarioId), mainBranch(open)).status !== "complete") return { ...s, district: "nexus", activeAttemptId: open.id, selectedId: null, phase: "crisis" };
  return startAttempt(s, cityId(finaleStart(s), false));
}

/** Practise: the finale from its lowest start, or a district's crisis with the next set of other numbers. */
export function startPractice(s: Session, district: DistrictId): Session {
  if (district === "nexus") return startAttempt(s, cityId(LOWEST_START, true));
  const plan = planFor(district);
  if (!plan) return s;
  const played = s.attempts.filter((a) => a.scenarioId.startsWith(`${plan.main.id}~`)).length;
  return startAttempt(s, variantId(plan.main.id, (played % RELEASED_SEEDS) + 1));
}

/** Practice and the finale say nothing about the learner: no evidence is taken from them. */
export const isEvidence = (scenario: Scenario): boolean => scenario.kind !== "nexus" && !isPractice(scenario.id);

export interface ActResult {
  session: Session;
  /** The engine's reason when it rejects an action. The session is unchanged in that case. */
  error: RejectCode | null;
}

/**
 * Send one command to the simulation for the branch in play. When the learner's own line completes for
 * the first time, its evidence is recorded: once, and marked assisted if help was used or the numbers were seen before.
 */
export function act(s: Session, action: unknown): ActResult {
  const play = currentPlay(s);
  if (!play) return { session: s, error: { code: "wrong-phase", message: "No crisis is open." } };
  const { attempt, scenario, branch, state, whatIf } = play;
  const r = transition(moduleFor(scenario), scenario, state, action);
  if (!r.ok) return { session: s, error: r.error };
  const actions = [...branch.actions, action];
  stateCache.set(actions, r.state);
  let next: Attempt = { ...attempt, branches: attempt.branches.map((b) => (b.id === branch.id ? { ...b, actions } : b)) };
  let out = s;
  if (whatIf) next = { ...next, forkHashes: { ...next.forkHashes, [branch.id]: hashState(r.state) } };
  else {
    // Starting over after part of the run was seen: the next plan is made knowing some of the outcome.
    const sawRun = (action as { type?: unknown }).type === "reset" && state.tick > 0;
    next = { ...next, hash: hashState(r.state), hinted: next.hinted || sawRun };
    if (r.state.status === "complete" && !attempt.recorded && isEvidence(scenario)) {
      next = { ...next, recorded: true };
      out = record(out, runObservations(content, scenario, r.state, attempt.id, { seq: nextSeq(s), assisted: attempt.hinted || attempt.n > 1 }));
      const claims = s.claims.filter((c) => c.attemptId === attempt.id).flatMap((c) => c.versions.filter((v) => v.tick === 0).slice(-1).map((v) => judgeVersion(s, c.objectId, v).support));
      const claimed = claimObservation(content, scenario, claims, attempt.id, { seq: nextSeq(out), assisted: attempt.hinted || attempt.n > 1 });
      if (claimed) out = record(out, [claimed]);
    }
  }
  return { session: withAttempt(out, next), error: null };
}

/** Put an object in focus, or none. An object the crisis does not have changes nothing. */
export function select(s: Session, objectId: string | null): Session {
  if (objectId === s.selectedId) return s;
  const play = currentPlay(s);
  if (objectId !== null && !(play && objectsOf(play.scenario, play.state).some((o) => o.id === objectId))) return s;
  return { ...s, selectedId: objectId };
}

/** The readings and claims of the attempt in play. */
export const readingsOf = (s: Session): Reading[] => s.readings.filter((r) => r.attemptId === s.activeAttemptId);
export const claimFor = (s: Session, objectId: string): Claim | null => s.claims.find((c) => c.attemptId === s.activeAttemptId && c.objectId === objectId) ?? null;

/** What the cited readings say about one version of a claim. */
export function judgeVersion(s: Session, objectId: string, v: ClaimVersion): Judgement {
  const scenario = currentPlay(s)?.scenario;
  const kind = causes.find((c) => c.id === v.causeId);
  const rivals = kind ? causes.filter((c) => c.kind === kind.kind && c.objectKind === kind.objectKind) : [];
  return judgeClaim(rivals, v.causeId, objectId, v.readingIds.flatMap((id) => s.readings.filter((r) => r.id === id)), scenario);
}

/** The latest reading of each measurement on the learner's current line, oldest first. */
export function latestReadings(s: Session): Reading[] {
  const branchId = currentPlay(s)?.branch.id;
  return [...new Map(readingsOf(s).filter((r) => r.branchId === branchId).map((r) => [`${r.objectId}/${r.label}`, r])).values()];
}

/**
 * Write down what an object shows now. A measurement that has not changed since it was last noted on this
 * timeline is not noted twice. The simulation is not touched, so taking notes never changes a state hash.
 */
export function takeReadings(s: Session, objectId: string): Session {
  const play = currentPlay(s);
  const object = play && objectsOf(play.scenario, play.state).find((o) => o.id === objectId);
  if (!play || !object) return s;
  const { attempt, branch, state } = play;
  const own = readingsOf(s);
  const last = new Map(own.filter((r) => r.branchId === branch.id && r.objectId === objectId).map((r) => [r.label, r.value]));
  const from = own.reduce((m, r) => Math.max(m, Number(r.id.split("/r")[1])), 0);
  const fresh = object.facts
    .filter((f) => last.get(f.label) !== f.value)
    .map((f, i): Reading => ({ id: `${attempt.id}/r${from + i + 1}`, attemptId: attempt.id, branchId: branch.id, objectId, label: f.label, value: f.value, tick: state.tick }));
  return fresh.length ? { ...s, readings: [...s.readings, ...fresh] } : s;
}

/**
 * Say what holds an object back, and which readings say so. A claim without readings is allowed: it is a guess, and is
 * kept as one. A cause that does not apply to the object, or a reading from another attempt, is refused.
 */
export function claim(s: Session, objectId: string, c: { causeId: string; readingIds: readonly string[]; confidence?: Confidence | null }): Session {
  const play = currentPlay(s);
  const object = play && objectsOf(play.scenario, play.state).find((o) => o.id === objectId);
  if (!play || !object || !causesFor(causes, play.scenario, object.kind).some((x) => x.id === c.causeId)) return s;
  const known = new Set(readingsOf(s).map((r) => r.id));
  if (!c.readingIds.every((id) => known.has(id))) return s;
  const version: ClaimVersion = { causeId: c.causeId, readingIds: [...new Set(c.readingIds)], confidence: c.confidence ?? null, tick: play.state.tick };
  const old = claimFor(s, objectId);
  if (!old) return { ...s, claims: [...s.claims, { attemptId: play.attempt.id, objectId, versions: [version] }] };
  const now = old.versions[old.versions.length - 1];
  if (JSON.stringify({ ...now, tick: 0 }) === JSON.stringify({ ...version, tick: 0 })) return s;
  return { ...s, claims: s.claims.map((x) => (x === old ? { ...old, versions: [...old.versions, version] } : x)) };
}

/** Ask for help during a crisis. Honest bookkeeping: what follows in this attempt is assisted evidence. */
export function askForHelp(s: Session): Session {
  const a = activeAttempt(s);
  return a && !a.recorded ? withAttempt(s, { ...a, hinted: true }) : s;
}

/** Leave the outcome: the first crisis goes to Archive's review, the independent attempt to the transfer problems. */
export function leaveOutcome(s: Session): Session {
  const play = currentPlay(s);
  if (!play || play.state.status !== "complete") return s;
  if (play.whatIf) return { ...s, phase: "echo" };
  if (!isEvidence(play.scenario)) return { ...s, phase: "world" };
  return { ...s, phase: play.scenario.independent ? "transfer" : "review" };
}

/** Open an intervention. A worked example shows the method first, so its check question counts as assisted. */
export function openIntervention(s: Session, id: string): Session {
  const i = interventionById(id);
  if (!i) return s;
  const shown = i.kind === "worked-example" && i.assessmentId ? showHint(s, i.assessmentId) : s;
  return { ...shown, interventionId: id, phase: "intervention" };
}
export const skipIntervention = (s: Session, id: string): Session => (s.skipped.includes(id) ? s : { ...s, skipped: [...s.skipped, id] });
export const closeIntervention = (s: Session): Session => ({ ...s, interventionId: null, phase: "review" });

/** The crisis whose barrier hypotheses new evidence bears on: the one the learner is working through. */
const crisisId = (s: Session): string | undefined => {
  const a = activeAttempt(s);
  return a ? mainOf(scenarioById(a.scenarioId)).id : undefined;
};

/** Record a lab's prediction (the evidence), before its result is shown. A second choice changes nothing. */
export function predictInLab(s: Session, interventionId: string, optionId: string): Session {
  const i = interventionById(interventionId);
  if (!i || s.labs[interventionId]) return s;
  const obs = labObservation(i, optionId, { seq: nextSeq(s), scenarioId: crisisId(s) });
  return obs ? record({ ...s, labs: { ...s.labs, [interventionId]: { choice: optionId, done: false } } }, [obs]) : s;
}

export function finishLab(s: Session, interventionId: string): Session {
  const lab = s.labs[interventionId];
  return lab ? { ...s, labs: { ...s.labs, [interventionId]: { ...lab, done: true } } } : s;
}

export function showHint(s: Session, assessmentId: string): Session {
  return s.hints.includes(assessmentId) || s.answers[assessmentId] ? s : { ...s, hints: [...s.hints, assessmentId] };
}

export interface AnswerOutcome {
  session: Session;
  result: AnswerResult | null;
}

/** Answer an item. The answer is checked against the authored rubric here; the first answer is the evidence. */
export function answer(s: Session, assessmentId: string, value: unknown): AnswerOutcome {
  const a = assessmentById(assessmentId);
  if (!a) return { session: s, result: null };
  const assisted = s.hints.includes(assessmentId);
  // Probes belong to a crisis and inform its hypotheses. Baseline, transfer and post items stand alone.
  const { observation, result } = answerObservation(a, value, { seq: nextSeq(s), assisted, scenarioId: a.role === "probe" ? crisisId(s) : undefined });
  const prior = s.answers[assessmentId];
  if (prior) return { session: { ...s, answers: { ...s.answers, [assessmentId]: { ...prior, tries: prior.tries + 1 } } }, result };
  const rec: AnswerRecord = { assessmentId, answer: value, correct: result.correct, assisted, tries: 1 };
  return { session: record({ ...s, answers: { ...s.answers, [assessmentId]: rec } }, [observation]), result };
}

/** What the learner says about their own experience. It can only inform the barrier hypotheses. */
export function selfReport(s: Session, refId: string, signalId: string, outcome: string): Session {
  const scenarioId = crisisId(s);
  return scenarioId ? record(s, [selfReportObservation(refId, signalId, outcome, { seq: nextSeq(s), scenarioId })]) : s;
}

/** Run the same crisis again from the start. Its evidence counts as assisted: the numbers are no longer new. */
export function tryAgain(s: Session): Session {
  const a = activeAttempt(s);
  return a ? startAttempt(s, a.scenarioId) : s;
}

/** Move on to the independent attempt for the district in play. */
export function startRetry(s: Session): Session {
  const plan = s.district ? planFor(s.district) : null;
  return plan?.retry ? startAttempt(s, plan.retry.id) : s;
}

export const openEcho = (s: Session): Session => (activeAttempt(s) ? { ...s, phase: "echo" } : s);

/** A line's season at one step, with what was set at the time. Step 0 is the plan it ran with. The line itself is not touched. */
export function seasonAt(scenario: Scenario, branch: Branch, step: number): BaseState {
  const mod = moduleFor(scenario);
  const apply = (state: BaseState, action: unknown): BaseState => transition(mod, scenario, state, action).state;
  let state: BaseState = mod.init(scenario);
  /** The last state seen at each step. Starting over drops the steps after it. */
  let seen = [state];
  const note = (next: BaseState): void => {
    state = next;
    seen = [...seen.slice(0, state.tick), state];
  };
  for (const action of branch.actions) {
    if ((action as { type?: unknown }).type === "run") while (state.status !== "complete") note(apply(state, { type: "step" }));
    else note(apply(state, action));
  }
  while (seen.length <= step && state.status !== "complete") note(apply(state, { type: "step" }));
  return seen[Math.min(step, seen.length - 1)]!;
}

export interface ObjectDiff {
  objectId: string;
  object: string;
  label: string;
  a: string;
  b: string;
}
/** Every measurement that reads differently in two states of one crisis. */
export function objectDiffs(scenario: Scenario, a: BaseState, b: BaseState): ObjectDiff[] {
  const other = objectsOf(scenario, b);
  return objectsOf(scenario, a).flatMap((o) => {
    const facts = other.find((x) => x.id === o.id)?.facts ?? [];
    return o.facts.flatMap((f) => {
      const value = facts.find((x) => x.label === f.label)?.value;
      return value !== undefined && value !== f.value ? [{ objectId: o.id, object: o.label, label: f.label, a: f.value, b: value }] : [];
    });
  });
}

/** The decisions of a line, and then the season as one entry however it was stepped: a plan is fixed once it runs. In the finale it is not, so every week stands. */
export const decisions = <P extends { status: string }>(points: readonly P[], weekly = false): P[] => points.filter((p, i) => p.status === "planning" || weekly || i === points.length - 1);

/** Fork the learner's own line at a checkpoint and step into the what-if. */
export function forkAt(s: Session, index: number, label: string): Session {
  const a = activeAttempt(s);
  if (!a) return s;
  const main = mainBranch(a);
  if (!Number.isInteger(index) || index < 0 || index > main.actions.length) return s;
  const branch = fork(main, index, `echo-${1 + a.branches.slice(1).reduce((m, b) => Math.max(m, Number(b.id.slice(5))), 0)}`, label);
  return { ...withAttempt(s, { ...a, branches: [...a.branches, branch], activeBranchId: branch.id, forkHashes: { ...a.forkHashes, [branch.id]: hashState(branchState(scenarioById(a.scenarioId), branch)) } }), phase: "crisis" };
}

export function selectBranch(s: Session, branchId: string): Session {
  const a = activeAttempt(s);
  return a && a.branches.some((b) => b.id === branchId) ? withAttempt(s, { ...a, activeBranchId: branchId }) : s;
}

/** Leave Echo and return to the learner's own line. */
export function closeEcho(s: Session): Session {
  const a = activeAttempt(s);
  if (!a) return s;
  const scenario = scenarioById(a.scenarioId);
  const done = branchState(scenario, mainBranch(a)).status === "complete";
  return { ...withAttempt(s, { ...a, activeBranchId: mainBranch(a).id }), phase: done && isEvidence(scenario) ? (scenario.independent ? "transfer" : "review") : "crisis" };
}

// ---------------------------------------------------------------- loading a saved session

const isRecord = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/** Bring a save from an older version up to this one. Version 1 had no notes, no focus and no hashes for forks. */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  if (raw.version !== 1 || !Array.isArray(raw.attempts)) return raw;
  const attempts = (raw.attempts as Omit<Attempt, "forkHashes">[]).map((a) => ({
    ...a,
    forkHashes: Object.fromEntries(a.branches.slice(1).map((b) => [b.id, hashState(branchState(scenarioById(a.scenarioId), b))])),
  }));
  return { ...raw, version: 2, attempts, selectedId: null, readings: [], claims: [] };
}

/**
 * Check a saved session before trusting it: the version, and that replaying each attempt's own line gives the hash
 * that was stored. Returns null when it cannot be restored. An Echo fork that fails the same check is dropped on
 * its own, with the readings taken in it: it was never evidence, and the rest of the session is still sound.
 */
export function restore(raw: unknown): Session | null {
  if (!isRecord(raw)) return null;
  try {
    const s = migrate(raw) as unknown as Session;
    if (s.version !== SESSION_VERSION) return null;
    const lists = [s.attempts, s.observations, s.skipped, s.hints, s.readings, s.claims];
    if (!lists.every(Array.isArray) || ![s.labs, s.answers, s.prefs].every(isRecord)) return null;
    if (!s.claims.every((c) => Array.isArray(c.versions) && c.versions.length > 0 && c.versions.every((v) => Array.isArray(v.readingIds)))) return null;
    const dropped = new Set<string>();
    const attempts = s.attempts.map((a) => {
      const scenario = scenarioById(a.scenarioId);
      const main = mainBranch(a);
      if (hashState(branchState(scenario, main)) !== a.hash) throw new Error("the saved line does not replay");
      const branches = a.branches.filter((b) => b === main || hashState(branchState(scenario, b)) === a.forkHashes[b.id]);
      if (branches.length === a.branches.length) return a;
      for (const b of a.branches) if (!branches.includes(b)) dropped.add(`${a.id}/${b.id}`);
      return { ...a, branches, activeBranchId: branches.some((b) => b.id === a.activeBranchId) ? a.activeBranchId : main.id };
    });
    const out: Session = { ...s, attempts, prefs: { ...DEFAULT_PREFS, ...s.prefs } };
    if (dropped.size) {
      const gone = new Set(s.readings.filter((r) => dropped.has(`${r.attemptId}/${r.branchId}`)).map((r) => r.id));
      out.readings = s.readings.filter((r) => !gone.has(r.id));
      out.claims = s.claims.map((c) => ({ ...c, versions: c.versions.map((v) => ({ ...v, readingIds: v.readingIds.filter((id) => !gone.has(id)) })) }));
    }
    learnerOf(out);
    return out;
  } catch {
    return null;
  }
}
