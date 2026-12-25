/**
 * Engineering checks that can be measured without a browser or a server: deterministic replay and fork,
 * conservation, rejection of invalid actions, idempotent observations. Plans are seeded and random; none is a learner.
 * Timing is measured separately because it is the one part of the results that differs from run to run.
 */
import { cpus } from "node:os";
import type { ContentBundle, Observation, Scenario } from "@aftermath/contracts";
import {
  applyObservation,
  fork,
  hashState,
  learnerFromLog,
  moduleFor,
  mulberry32,
  randInt,
  rankInterventions,
  replay,
  rootBranch,
  runObservations,
  totalAllocated,
  totalCompost,
  transition,
  type BaseState,
  type HarvestState,
} from "@aftermath/simulation";
import { PREFS, crisisOf } from "./cases.js";

/** A random valid plan: the planning actions, then how the season is advanced. */
function randomPlan(rand: () => number, scenario: Scenario): { setup: unknown[]; tail: unknown[] } {
  const s = moduleFor(scenario).init(scenario) as unknown as HarvestState;
  const setup: unknown[] = [];
  let water = s.reservoir.volume;
  let compost = s.compost.initial;
  for (const f of s.fields) {
    const liters = randInt(rand, 0, water);
    const units = randInt(rand, 0, compost);
    water -= liters;
    compost -= units;
    setup.push({ type: "allocate", fieldId: f.id, liters }, { type: "compost", fieldId: f.id, units });
  }
  if (rand() < 0.5) setup.push({ type: "inspect", target: s.fields[randInt(rand, 0, s.fields.length - 1)]!.id });
  for (const t of scenario.predictionTargets) if (rand() < 0.5) setup.push({ type: "predict", metric: t.metric, value: randInt(rand, 0, 3000) });
  const steps = randInt(rand, 0, s.maxTicks - 1);
  const tail: unknown[] = Array.from({ length: steps }, () => ({ type: "step" }));
  if (steps > 0 && rand() < 0.3) tail.push({ type: "pause" });
  tail.push({ type: "run" });
  return { setup, tail };
}

/** Actions the engine must refuse in this state. */
function invalidActions(state: BaseState, scenario: Scenario): unknown[] {
  const s = state as unknown as HarvestState;
  const f = s.fields[0]!;
  const metric = scenario.predictionTargets[0]!.metric;
  const always: unknown[] = [null, "run", 42, {}, { type: 7 }, { type: "teleport" }, { type: "inspect", target: "nowhere" }];
  if (s.status === "planning")
    return [
      ...always,
      { type: "allocate", fieldId: f.id, liters: s.reservoir.volume - (totalAllocated(s) - f.waterAllocated) + 1 },
      { type: "allocate", fieldId: f.id, liters: -1 },
      { type: "allocate", fieldId: f.id, liters: 10.5 },
      { type: "allocate", fieldId: f.id, liters: "100" },
      { type: "allocate", fieldId: "Z", liters: 10 },
      { type: "compost", fieldId: f.id, units: s.compost.initial - (totalCompost(s) - f.compostAllocated) + 1 },
      { type: "compost", fieldId: f.id, units: -1 },
      { type: "compost", fieldId: "Z", units: 1 },
      { type: "predict", metric: "nonsense", value: 1 },
      { type: "predict", metric, value: 1.5 },
      { type: "predict", metric, value: 5, confidence: "certain" },
      { type: "predict", metric, value: 2_000_000_000 },
      { type: "pause" },
    ];
  const locked = [{ type: "allocate", fieldId: f.id, liters: 1 }, { type: "compost", fieldId: f.id, units: 1 }, { type: "clear" }, { type: "predict", metric, value: 1 }];
  return s.status === "running" ? [...always, ...locked] : [...always, ...locked, { type: "run" }, { type: "step" }, { type: "pause" }];
}

export function engineeringChecks(content: ContentBundle, logs: readonly (readonly Observation[])[], seed: number, plansPerScenario: number) {
  const rand = mulberry32(seed);
  const c = {
    plans: 0, actions: 0,
    replayedTwiceSameHashes: 0, steppedSameAsRun: 0, forkPrefixSameHash: 0, forkSameRemainderSameHash: 0,
    statesChecked: 0, invariantViolations: 0,
    invalidTried: 0, invalidRejected: 0, invalidSameStateObject: 0, statesProbed: 0, statesChangedByInvalid: 0,
    runsResubmitted: 0, runsChangedByResubmission: 0,
  };
  const rejectCodes: Record<string, number> = {};
  // The plan generator knows the Harvest state only: a scenario of another kind is not covered and is not listed.
  const scenarios = content.scenarios.filter((s) => s.kind === "harvest");
  for (const scenario of scenarios) {
    const mod = moduleFor(scenario);
    const start = hashState(mod.init(scenario));
    for (let n = 0; n < plansPerScenario; n++) {
      const { setup, tail } = randomPlan(rand, scenario);
      const plan = [...setup, ...tail];
      c.plans++;
      c.actions += plan.length;

      // Walk the plan once: invariants after every action, and invalid actions in the planning, running and complete states.
      let state = mod.init(scenario);
      plan.forEach((action, i) => {
        const r = transition(mod, scenario, state, action);
        if (!r.ok) throw new Error(`a generated plan was rejected: ${r.error.message}`);
        state = r.state;
        c.statesChecked++;
        c.invariantViolations += mod.invariants(state, scenario).length;
        if (i !== setup.length - 1 && i !== setup.length && i !== plan.length - 1) return;
        const before = hashState(state);
        for (const bad of invalidActions(state, scenario)) {
          const refused = transition(mod, scenario, state, bad);
          c.invalidTried++;
          c.invalidSameStateObject += Number(refused.state === state);
          if (!refused.ok) {
            c.invalidRejected++;
            rejectCodes[refused.error.code] = (rejectCodes[refused.error.code] ?? 0) + 1;
          }
        }
        c.statesProbed++;
        c.statesChangedByInvalid += Number(hashState(state) !== before);
      });

      const first = replay(mod, scenario, plan);
      const second = replay(mod, scenario, plan);
      const end = first.hashes.at(-1)!;
      c.replayedTwiceSameHashes += Number(first.hashes.length === plan.length && first.hashes.every((h, i) => h === second.hashes[i]));
      c.steppedSameAsRun += Number(hashState(replay(mod, scenario, [...setup, { type: "run" }]).state) === end);
      const k = randInt(rand, 0, plan.length);
      const child = fork({ ...rootBranch(), actions: plan }, k, "what-if", "same remainder");
      c.forkPrefixSameHash += Number(hashState(replay(mod, scenario, child.actions).state) === (k ? first.hashes[k - 1] : start));
      c.forkSameRemainderSameHash += Number(hashState(replay(mod, scenario, [...child.actions, ...plan.slice(k)]).state) === end);

      const obs = runObservations(content, scenario, state, `${scenario.id}#1`, { seq: 0 });
      const once = learnerFromLog(content, obs);
      c.runsResubmitted++;
      c.runsChangedByResubmission += Number(obs.reduce((l, o) => applyObservation(content, l, o), once) !== once);
    }
  }

  // The authored cases' evidence logs: sent again, and rebuilt from a reordered log with every item twice.
  const crisis = crisisOf(content);
  const cases = { logs: logs.length, resubmissionChangedNothing: 0, reorderedDuplicatedSameState: 0, sameRecommendationInStructuredView: 0 };
  for (const log of logs) {
    const once = learnerFromLog(content, log);
    cases.resubmissionChangedNothing += Number(log.reduce((l, o) => applyObservation(content, l, o), once) === once);
    cases.reorderedDuplicatedSameState += Number(JSON.stringify(learnerFromLog(content, [...log].reverse().concat(log))) === JSON.stringify(once));
    const a = rankInterventions(content, once, crisis, PREFS);
    const b = rankInterventions(content, once, crisis, { renderer: "structured" });
    cases.sameRecommendationInStructuredView += Number(JSON.stringify([a.recommended, a.ranked]) === JSON.stringify([b.recommended, b.ranked]));
  }
  return { plansPerScenario, scenarios: scenarios.map((s) => s.id), ...c, rejectCodes, cases };
}

const WARMUP = 2000;
const SAMPLES = 200;
const CALLS = 200;

/** Per-call time in nanoseconds: the median and the 95th percentile over SAMPLES batches of CALLS calls each. */
function measure(fn: () => object) {
  let used = 0; // every result is read, so the calls cannot be optimised away
  for (let i = 0; i < WARMUP; i++) used += Object.keys(fn()).length;
  const perCall: number[] = [];
  for (let s = 0; s < SAMPLES; s++) {
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < CALLS; i++) used += Object.keys(fn()).length;
    perCall.push(Number(process.hrtime.bigint() - t0) / CALLS);
  }
  if (used === 0) throw new Error("the measured function returned nothing");
  perCall.sort((a, b) => a - b);
  return { medianNs: Math.round(perCall[SAMPLES >> 1]!), p95Ns: Math.round(perCall[Math.floor(SAMPLES * 0.95)]!) };
}

/** Time of the reducer and the director on one fixed plan. No rendering, no browser, no network. */
export function timing(content: ContentBundle) {
  const crisis = crisisOf(content);
  const mod = moduleFor(crisis);
  const fields = (mod.init(crisis) as unknown as HarvestState).fields;
  const share = Math.floor((mod.init(crisis) as unknown as HarvestState).reservoir.volume / fields.length);
  const setup: unknown[] = [...fields.map((f) => ({ type: "allocate", fieldId: f.id, liters: share })), { type: "predict", metric: crisis.predictionTargets[0]!.metric, value: 1900 }];
  const planned = replay(mod, crisis, setup).state;
  const done = replay(mod, crisis, [...setup, { type: "run" }]).state;
  const learner = learnerFromLog(content, runObservations(content, crisis, done, `${crisis.id}#1`, { seq: 0 }));
  const allocate = { type: "allocate", fieldId: fields[0]!.id, liters: share };
  return {
    method: {
      clock: "process.hrtime.bigint()",
      warmupCalls: WARMUP,
      samples: SAMPLES,
      callsPerSample: CALLS,
      statistic: "time per call in each sample; the median and the 95th percentile over the samples",
      note: "each result is read with Object.keys so the call cannot be optimised away; that read is inside the measured time",
      plan: "an equal split of the reservoir with one prediction",
    },
    environment: { cpu: cpus()[0]?.model ?? "unknown", logicalCores: cpus().length, node: process.version, platform: `${process.platform} ${process.arch}` },
    results: {
      reducerOneAction: { what: "transition(): one allocate action on a planned state", ...measure(() => transition(mod, crisis, planned, allocate)) },
      reducerFullSeason: { what: `transition(): run, all ${planned.maxTicks} ticks of a season from a planned state`, ...measure(() => transition(mod, crisis, planned, { type: "run" })) },
      director: { what: `rankInterventions(): ${crisis.interventionIds.length} candidates, learner with ${learner.hypotheses[crisis.id]?.evidence.length ?? 0} pieces of evidence`, ...measure(() => rankInterventions(content, learner, crisis, PREFS)) },
    },
  };
}
