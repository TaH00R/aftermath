// Real seasons and real evidence for the tests in this folder. Every observation is produced by the engine
// from the authored content, the way the game produces it. None of it is a person, and none of it is data.
import type { Observation, Scenario } from "@aftermath/contracts";
import {
  answerObservation,
  labObservation,
  learnerFromLog,
  moduleFor,
  posteriorFor,
  rankInterventions,
  replay,
  runObservations,
  selfReportObservation,
  type BaseState,
  type DirectorResult,
} from "@aftermath/simulation";
import { content, scenarioById } from "../content.js";

export const HARVEST = scenarioById("harvest");
export const RETRY = scenarioById("harvest-retry");

export const water = (a: number, b: number, c: number): unknown[] => [
  { type: "allocate", fieldId: "A", liters: a },
  { type: "allocate", fieldId: "B", liters: b },
  { type: "allocate", fieldId: "C", liters: c },
];
export const compost = (a: number, b: number, c: number): unknown[] => [
  { type: "compost", fieldId: "A", units: a },
  { type: "compost", fieldId: "B", units: b },
  { type: "compost", fieldId: "C", units: c },
];
export const predict = (metric: string, value: number, confidence?: "low" | "medium" | "high"): unknown => ({ type: "predict", metric, value, ...(confidence ? { confidence } : {}) });

/** Play a season to its end with the real engine. Throws if the engine rejects an action. */
export function play(scenario: Scenario, actions: readonly unknown[]): BaseState {
  const r = replay(moduleFor(scenario), scenario, [...actions, { type: "run" }]);
  if (r.rejected.length > 0) throw new Error(`the engine rejected action ${r.rejected[0]!.index} (${r.rejected[0]!.code})`);
  return r.state;
}

/** An evidence log built the way the session builds it: one engine function per kind of evidence. */
export class Log {
  readonly observations: Observation[] = [];

  /** A finished season. `n` is the attempt number; a second attempt or a hint makes its evidence assisted. */
  season(scenario: Scenario, actions: readonly unknown[], opts: { n?: number; hinted?: boolean } = {}): this {
    const n = opts.n ?? 1;
    this.observations.push(...runObservations(content, scenario, play(scenario, actions), `${scenario.id}#${n}`, { seq: this.observations.length, assisted: opts.hinted === true || n > 1 }));
    return this;
  }

  /** What the learner says about the season (`self.clarity`) or about the other way to enter amounts (`self.controls`). */
  say(signalId: string, outcome: string, refId = HARVEST.id): this {
    this.observations.push(selfReportObservation(refId, signalId, outcome, { seq: this.observations.length, scenarioId: HARVEST.id }));
    return this;
  }

  /** A lab's prediction, made before its result is shown. */
  lab(interventionId: string, optionId: string): this {
    const i = content.interventions.find((x) => x.id === interventionId);
    const obs = i && labObservation(i, optionId, { seq: this.observations.length, scenarioId: HARVEST.id });
    if (!obs) throw new Error(`no lab ${interventionId} with option ${optionId}`);
    this.observations.push(obs);
    return this;
  }

  /** A first answer to an item, checked by the engine against the authored rubric. */
  answer(assessmentId: string, value: unknown, assisted = false): this {
    const a = content.assessments.find((x) => x.id === assessmentId);
    if (!a) throw new Error(`no assessment ${assessmentId}`);
    this.observations.push(answerObservation(a, value, { seq: this.observations.length, assisted, scenarioId: a.role === "probe" ? HARVEST.id : undefined }).observation);
    return this;
  }

  get learner() {
    return learnerFromLog(content, this.observations);
  }
  /** Pieces of diagnostic evidence about the Harvest crisis, as the director counts them. */
  get evidence(): number {
    return posteriorFor(content, this.learner, HARVEST).evidence;
  }
  director(renderer: "3d" | "structured" = "structured", skipped: readonly string[] = []): DirectorResult {
    return rankInterventions(content, this.learner, HARVEST, { renderer }, skipped);
  }
  find(idPart: string): Observation {
    const o = this.observations.find((x) => x.id.includes(idPart));
    if (!o) throw new Error(`no observation matching ${idPart}`);
    return o;
  }
}

/** Plans that the engine classifies into each outcome of the two plan signals. */
export const PLANS = {
  proportional: water(200, 300, 500),
  equal: water(333, 333, 334),
  overDemand: water(200, 500, 300),
  underTotal: water(20, 30, 50),
  otherWater: water(150, 300, 500),
} as const;
export const COMPOST = {
  limitingField: compost(0, 15, 0),
  spread: compost(5, 5, 5),
  none: [] as unknown[],
  other: compost(15, 0, 0),
} as const;
