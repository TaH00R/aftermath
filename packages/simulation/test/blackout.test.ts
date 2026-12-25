import { describe, expect, it } from "vitest";
import type { Observation, Scenario } from "@aftermath/contracts";
import { blackout, blackoutSignals, usableKw, type BlackoutState } from "../src/blackout.js";
import { hashState } from "../src/canonical.js";
import { validateContent } from "../src/content/validate.js";
import { checkpoints, compare, diffStates, evaluateObjectives, fork, predictionSignal, replay, rootBranch, transition } from "../src/engine.js";
import { rankInterventions } from "../src/intelligence/director.js";
import { answerObservation, labObservation, runObservations, selfReportObservation } from "../src/intelligence/evidence.js";
import { applyObservation, checkAnswer, emptyLearner, learnerFromLog } from "../src/intelligence/learner.js";
import { mulberry32, randInt } from "../src/rng.js";
import { MISCONCEPTION_PLANS, PLANS, content, contentErrors, deepFreeze, play, scenario } from "./blackout.helpers.js";

const S = scenario("blackout");
const R = scenario("blackout-retry");
const RUN = { type: "run" };
const STEP = { type: "step" };
const m = (s: BlackoutState) => blackout.metrics(s);
const met = (sc: Scenario, s: BlackoutState) => Object.fromEntries(evaluateObjectives(blackout, sc, s).map((o) => [o.id, o.met]));
const signals = (s: BlackoutState) => Object.fromEntries(blackoutSignals(s).map((g) => [g.signalId.replace("blackout.", ""), g.outcome]));
const load = (s: BlackoutState, id: string) => s.loads.find((l) => l.id === id)!;
const entity = (sc: Scenario, s: BlackoutState, id: string) => blackout.entities(s, sc).find((e) => e.id === id)!;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ALL_MET = { "o.critical": true, "o.promise": true, "o.energy": true, "o.balance": true };
const NONE_MET = { "o.critical": false, "o.promise": false, "o.energy": false, "o.balance": false };

/** Step a plan to the end and record one value after every tick. */
function perTick<T>(sc: Scenario, plan: readonly unknown[], read: (s: BlackoutState) => T): T[] {
  let s = play(sc, plan);
  const out: T[] = [];
  while (s.status !== "complete") {
    s = play(sc, [STEP], s);
    out.push(read(s));
  }
  return out;
}

describe("Blackout model: authored numbers, 6 hours in ticks of 1 hour", () => {
  it("the sound plan delivers 70 kW in every hour, 420 kWh in all, with nothing unused", () => {
    expect(perTick(S, PLANS.blackout.sound, (s) => m(s).servedKw)).toEqual([70, 70, 70, 70, 70, 70]);
    const s = play(S, [...PLANS.blackout.sound, RUN]);
    expect(m(s)).toMatchObject({
      servedKwh: 420, generatedKwh: 420, surplusKwh: 0, criticalHoursMissed: 0, brokenPromiseHours: 0, storeLeftKwh: 0,
      "gen:G1:kwh": 300, "gen:G2:kwh": 120, "gen:G2:hours": 6, "load:clinic:kwh": 90, "load:pump:kwh": 150, "load:workshop:kwh": 180, "load:homes:hours": 0,
    });
    // Turbine 50 kW and diesel 20 kW in; 40 kW crosses the spare link (pump 25 + clinic 15); 15 kW goes on to the clinic.
    expect(s.lines.map((l) => [l.id, l.flowKw])).toEqual([["L1", 50], ["L2", 40], ["L3", 15], ["L4", 20]]);
    expect(s.substations.map((x) => x.live)).toEqual([true, true, true]);
    expect(met(S, s)).toEqual(ALL_MET);
  });
  it("energy read as power: 40 kW from a 120 kWh store lasts 3 hours, then the workshop loses its power", () => {
    const plan = PLANS.blackout.energyIsPower;
    expect(perTick(S, plan, (s) => s.generators[1]!.storeLeftKwh)).toEqual([80, 40, 0, 0, 0, 0]);
    expect(perTick(S, plan, (s) => m(s).servedKw)).toEqual([70, 70, 70, 40, 40, 40]);
    const s = play(S, [...plan, RUN]);
    // Delivered 3 x 70 + 3 x 40 = 330 kWh. Unused 3 x 20 + 3 x 10 = 90 kWh.
    expect(m(s)).toMatchObject({ servedKwh: 330, generatedKwh: 420, surplusKwh: 90, criticalHoursMissed: 0, brokenPromiseHours: 3, "gen:G2:hours": 3 });
    expect(load(s, "workshop")).toMatchObject({ hoursServed: 3, hoursMissed: 3, reason: "short", cause: "G2", missTick: 6 });
    expect(met(S, s)).toEqual({ "o.critical": true, "o.promise": false, "o.energy": false, "o.balance": false });
  });
  it("the link on the symptom line changes nothing: both yards stay dark behind the failed line", () => {
    const s = play(S, [...PLANS.blackout.symptomIsCause, RUN]);
    expect(s.substations.map((x) => x.live)).toEqual([true, false, false]);
    expect(m(s)).toMatchObject({ servedKwh: 180, surplusKwh: 240, criticalHoursMissed: 12, brokenPromiseHours: 12 });
    expect(load(s, "clinic")).toMatchObject({ reason: "dark", cause: "L2", hoursMissed: 6 });
    expect(load(s, "pump")).toMatchObject({ reason: "dark", cause: "L2" });
    expect(met(S, s)).toEqual(NONE_MET);
  });
  it("more generation without a path: 90 kW is made, 30 kW is used", () => {
    const plan = PLANS.blackout.moreGeneration;
    expect(perTick(S, plan, (s) => [m(s).generatedKw, m(s).servedKw])).toEqual([[90, 30], [90, 30], [90, 30], [50, 30], [50, 30], [50, 30]]);
    const s = play(S, [...plan, RUN]);
    expect(m(s)).toMatchObject({ servedKwh: 180, surplusKwh: 240, criticalHoursMissed: 12, brokenPromiseHours: 18, "gen:G2:hours": 3 });
    expect(met(S, s)).toEqual(NONE_MET);
  });
  it("the untouched start serves only the workshop", () => {
    const s = play(S, [RUN]);
    expect(m(s)).toMatchObject({ servedKwh: 180, surplusKwh: 120, criticalHoursMissed: 12, brokenPromiseHours: 18, storeLeftKwh: 120, "gen:G2:hours": 0 });
  });
  it("the homes do not fit behind the 40 kW line, whatever is generated (bottleneck)", () => {
    const homesNotWorkshop = [{ type: "bridge", lineId: "L2" }, { type: "closeLine", lineId: "L4" }, { type: "dispatch", generatorId: "G2", kw: 20 }, { type: "shed", loadId: "workshop" }];
    const s = play(S, [...homesNotWorkshop, RUN]);
    // Demand switched on is 70 kW and generation is 70 kW, but clinic 15 + homes 30 = 45 kW is more than the 40 kW line carries.
    expect(load(s, "homes")).toMatchObject({ reason: "bottleneck", cause: "L3", hoursMissed: 6 });
    expect(m(s)).toMatchObject({ servedKwh: 240, surplusKwh: 180, criticalHoursMissed: 0, brokenPromiseHours: 6 });
    expect(met(S, s)).toEqual({ "o.critical": true, "o.promise": false, "o.energy": false, "o.balance": false });
  });
  it("the spare link adds its 45 kW alongside one line; an open line carries nothing", () => {
    const line = (s: BlackoutState, id: string) => usableKw(s, s.lines.find((l) => l.id === id)!);
    const start = blackout.init(S);
    expect([line(start, "L1"), line(start, "L2"), line(start, "L3"), line(start, "L4")]).toEqual([60, 0, 40, 0]);
    expect(line(play(S, [{ type: "bridge", lineId: "L2" }]), "L2")).toBe(45);
    expect(line(play(S, [{ type: "bridge", lineId: "L3" }]), "L3")).toBe(85);
    expect(line(play(S, [{ type: "bridge", lineId: "L4" }]), "L4")).toBe(0);
    expect(line(play(S, [{ type: "bridge", lineId: "L2" }, { type: "bridge", lineId: "none" }]), "L2")).toBe(0);
  });
});

describe("Blackout retry: authored numbers, 8 hours in ticks of 2 hours", () => {
  it("the sound plan delivers 75 kW throughout, 600 kWh in all", () => {
    expect(perTick(R, PLANS["blackout-retry"].sound, (s) => m(s).servedKw)).toEqual([75, 75, 75, 75]);
    const s = play(R, [...PLANS["blackout-retry"].sound, RUN]);
    expect(m(s)).toMatchObject({ servedKwh: 600, generatedKwh: 600, surplusKwh: 0, criticalHoursMissed: 0, brokenPromiseHours: 0, storeLeftKwh: 0, "gen:G2:hours": 8, hoursElapsed: 8 });
    expect(s.lines.map((l) => [l.id, l.flowKw])).toEqual([["L1", 45], ["L2", 50], ["L3", 20], ["L4", 20], ["L5", 30]]);
    expect(met(R, s)).toEqual(ALL_MET);
  });
  it("energy read as power: 50 kW from a 240 kWh store gives 50, 50, 20 and 0 kW, and the pump goes without", () => {
    const plan = PLANS["blackout-retry"].energyIsPower;
    expect(perTick(R, plan, (s) => [s.generators[1]!.outputKw, s.generators[1]!.storeLeftKwh])).toEqual([[50, 140], [50, 40], [20, 0], [0, 0]]);
    expect(perTick(R, plan, (s) => m(s).servedKw)).toEqual([75, 75, 50, 45]);
    const s = play(R, [...plan, RUN]);
    // Delivered 2 x (75 + 75 + 50 + 45) = 490 kWh. Unused 2 x (20 + 20 + 15 + 0) = 110 kWh.
    expect(m(s)).toMatchObject({ servedKwh: 490, surplusKwh: 110, criticalHoursMissed: 2, brokenPromiseHours: 4, "gen:G2:hours": 6 });
    // The workshop drops in tick 3 and comes back in tick 4, when the pump no longer fits and 25 kW is free again.
    expect(load(s, "workshop")).toMatchObject({ servedKw: 25, hoursMissed: 2, reason: "short", cause: "G2", missTick: 3 });
    expect(load(s, "pump")).toMatchObject({ servedKw: 0, hoursMissed: 2, reason: "short", cause: "G2", missTick: 4 });
    expect(met(R, s)).toEqual(NONE_MET);
  });
  it("the link on the symptom line leaves the clinic dark; more generation without a path does the same", () => {
    const symptom = play(R, [...PLANS["blackout-retry"].symptomIsCause, RUN]);
    expect(m(symptom)).toMatchObject({ servedKwh: 440, surplusKwh: 160, criticalHoursMissed: 8, brokenPromiseHours: 8 });
    expect(load(symptom, "clinic")).toMatchObject({ reason: "dark", cause: "L3" });
    expect(met(R, symptom)).toEqual(NONE_MET);
    const more = play(R, [...PLANS["blackout-retry"].moreGeneration, RUN]);
    expect(perTick(R, PLANS["blackout-retry"].moreGeneration, (s) => [m(s).generatedKw, m(s).servedKw])).toEqual([[95, 55], [95, 55], [65, 55], [45, 30]]);
    expect(m(more)).toMatchObject({ servedKwh: 390, surplusKwh: 210, criticalHoursMissed: 8, brokenPromiseHours: 18 });
    expect(met(R, more)).toEqual(NONE_MET);
  });
});

/** A random plan: every control set once, within its bounds. */
function randomPlan(rand: () => number, s: BlackoutState): unknown[] {
  const pick = randInt(rand, 0, s.lines.length);
  return [
    ...s.lines.map((l) => ({ type: rand() < 0.7 ? "closeLine" : "openLine", lineId: l.id })),
    ...s.generators.map((g) => ({ type: "dispatch", generatorId: g.id, kw: randInt(rand, 0, g.capacityKw) })),
    ...s.loads.map((l) => ({ type: rand() < 0.7 ? "serve" : "shed", loadId: l.id })),
    { type: "bridge", lineId: s.lines[pick]?.id ?? "none" },
  ];
}

/** Conservation and bounds, written here independently of the module's own invariants(). */
function checkPhysics(sc: Scenario, s: BlackoutState): void {
  const h = s.hoursPerTick;
  expect(blackout.invariants(s, sc)).toEqual([]);
  // Power in equals power delivered plus the stated surplus; the model has no line losses.
  expect(sum(s.generators.map((g) => g.outputKw))).toBe(sum(s.loads.map((l) => l.servedKw)) + s.surplusKw);
  expect(sum(s.generators.map((g) => g.energyKwh))).toBe(sum(s.loads.map((l) => l.energyKwh)) + s.surplusKwh);
  expect(s.surplusKw).toBeGreaterThanOrEqual(0);
  for (const g of s.generators) {
    expect(g.outputKw).toBeLessThanOrEqual(Math.min(g.dispatchKw, g.capacityKw));
    expect(g.energyKwh).toBeLessThanOrEqual(g.capacityKw * s.tick * h);
    // Energy drawn from a store equals energy made, and a store never goes below zero.
    if (g.storeKwh !== null) {
      expect(g.storeLeftKwh).toBeGreaterThanOrEqual(0);
      expect(g.storeKwh - g.storeLeftKwh!).toBe(g.energyKwh);
    }
  }
  for (const l of s.lines) {
    const cap = l.closed ? (l.failed ? 0 : l.capacityKw) + (s.link.lineId === l.id ? s.link.capacityKw : 0) : 0;
    expect(l.flowKw).toBeGreaterThanOrEqual(0);
    expect(l.flowKw).toBeLessThanOrEqual(cap);
  }
  for (const x of s.substations) {
    const arrives = sum(s.lines.filter((l) => l.to === x.id).map((l) => l.flowKw));
    const leaves = sum(s.lines.filter((l) => l.from === x.id).map((l) => l.flowKw)) + sum(s.loads.filter((l) => l.at === x.id).map((l) => l.servedKw));
    expect(leaves).toBeLessThanOrEqual(arrives);
  }
  for (const l of s.loads) {
    expect([0, l.demandKw]).toContain(l.servedKw);
    if (!l.on) expect(l.servedKw).toBe(0);
    expect(l.hoursServed + l.hoursMissed).toBe(s.tick * h);
    expect(l.energyKwh).toBe(l.demandKw * l.hoursServed);
  }
}

describe("Blackout reducer: determinism and invariants", () => {
  it("holds conservation and bounds for 300 seeded random plans per scenario at every tick, with signals that never change", () => {
    for (const sc of [S, R]) {
      const rand = mulberry32(sc.seed);
      for (let n = 0; n < 300; n++) {
        let s = play(sc, randomPlan(rand, blackout.init(sc)));
        const planned = blackoutSignals(s);
        checkPhysics(sc, s);
        while (s.status !== "complete") {
          s = play(sc, [STEP], s);
          checkPhysics(sc, s);
          expect(blackoutSignals(s)).toEqual(planned);
        }
        expect(s.tick).toBe(sc.rules.ticks);
      }
    }
  });
  it("holds the same invariants on 200 random networks (failed lines, capacities, stores, demands, tick lengths)", () => {
    const rand = mulberry32(S.seed + 1);
    type Init = { generators: { storeKwh: number | null }[]; lines: { failed: boolean; closed: boolean; capacityKw: number }[]; loads: { demandKw: number; priority: number }[] };
    for (let n = 0; n < 200; n++) {
      const sc = structuredClone(n % 2 ? S : R);
      const init = sc.initialState as unknown as Init;
      for (const l of init.lines) Object.assign(l, { failed: rand() < 0.3, closed: rand() < 0.8, capacityKw: randInt(rand, 5, 90) });
      for (const g of init.generators) g.storeKwh = rand() < 0.4 ? null : randInt(rand, 0, 300);
      for (const l of init.loads) Object.assign(l, { demandKw: randInt(rand, 1, 60), priority: randInt(rand, 1, 4) });
      sc.rules = { ...sc.rules, linkKw: randInt(rand, 0, 60), hoursPerTick: randInt(rand, 1, 3) };
      // replay() skips the bridge action when this network has no spare link.
      let s = replay(blackout, sc, randomPlan(rand, blackout.init(sc))).state;
      checkPhysics(sc, s);
      while (s.status !== "complete") {
        s = play(sc, [STEP], s);
        checkPhysics(sc, s);
      }
    }
  });
  it("stepping tick by tick equals one run (same canonical hash)", () => {
    for (const [sc, plans] of [[S, PLANS.blackout], [R, PLANS["blackout-retry"]]] as const)
      for (const plan of Object.values(plans)) {
        const run = play(sc, [...plan, RUN]);
        const stepped = play(sc, [...plan, ...Array.from({ length: Number(sc.rules.ticks) }, () => STEP)]);
        expect(stepped.status).toBe("complete");
        expect(hashState(stepped)).toBe(hashState(run));
        // A pause in the middle changes nothing about the result.
        expect(hashState(play(sc, [...plan, STEP, { type: "pause" }, RUN]))).toBe(hashState(run));
      }
  });
  it("never mutates its input (frozen scenario and frozen states pass through every action)", () => {
    const sc = deepFreeze(structuredClone(S));
    let s = deepFreeze(blackout.init(sc));
    const actions = [
      ...PLANS.blackout.energyIsPower,
      { type: "openLine", lineId: "L3" },
      { type: "closeLine", lineId: "L3" },
      { type: "serve", loadId: "homes" },
      { type: "bridge", lineId: "none" },
      { type: "bridge", lineId: "L2" },
      { type: "predict", metric: "servedKwh", value: 420, confidence: "medium" },
      { type: "inspect", target: "L2" },
      { type: "explain" },
      STEP,
      { type: "inspect", target: "clinic" },
      { type: "explain", topic: "homes" },
      { type: "pause" },
      RUN,
      { type: "explain" },
      { type: "reset" },
    ];
    for (const a of actions) {
      const r = transition(blackout, sc, s, a);
      expect(r.ok, JSON.stringify(a)).toBe(true);
      blackout.entities(r.state, sc);
      blackout.signals(r.state, sc);
      s = deepFreeze(r.state);
    }
    expect(hashState(s)).toBe(hashState(blackout.init(sc)));
  });
  it("rejects every illegal action with a plain message and returns the same state object", () => {
    const start = play(S, PLANS.blackout.sound);
    const bad: [unknown, string][] = [
      [{ type: "dispatch", generatorId: "G2", kw: 41 }, "out-of-bounds"],
      [{ type: "dispatch", generatorId: "G2", kw: -1 }, "bad-params"],
      [{ type: "dispatch", generatorId: "G2", kw: 10.5 }, "bad-params"],
      [{ type: "dispatch", generatorId: "G2", kw: "20" }, "bad-params"],
      [{ type: "dispatch", generatorId: "G2" }, "bad-params"],
      [{ type: "dispatch", generatorId: "G9", kw: 10 }, "unknown-target"],
      [{ type: "dispatch", generatorId: "L1", kw: 10 }, "unknown-target"],
      [{ type: "closeLine", lineId: "L9" }, "unknown-target"],
      [{ type: "openLine", lineId: "G1" }, "unknown-target"],
      [{ type: "openLine" }, "unknown-target"],
      [{ type: "bridge", lineId: "S1" }, "unknown-target"],
      [{ type: "bridge" }, "unknown-target"],
      [{ type: "serve", loadId: "school" }, "unknown-target"],
      [{ type: "shed", loadId: 7 }, "unknown-target"],
      [{ type: "predict", metric: "nonsense", value: 1 }, "unknown-target"],
      [{ type: "predict", metric: "servedKwh", value: 1.5 }, "bad-params"],
      [{ type: "predict", metric: "servedKwh", value: 5, confidence: "certain" }, "bad-params"],
      [{ type: "inspect", target: "nowhere" }, "unknown-target"],
      [{ type: "pause" }, "wrong-phase"],
      [{ type: "repair", lineId: "L2" }, "unknown-action"],
      [null, "bad-params"],
      ["run", "bad-params"],
    ];
    const before = hashState(start);
    for (const [action, code] of bad) {
      const r = transition(blackout, S, start, action);
      expect(r.ok, JSON.stringify(action)).toBe(false);
      if (!r.ok) {
        expect(r.error.code, JSON.stringify(action)).toBe(code);
        expect(r.error.message).toMatch(/^[A-Z].*\.$/);
      }
      expect(r.state).toBe(start);
      expect(hashState(r.state)).toBe(before);
    }
    const tooMuch = transition(blackout, S, start, { type: "dispatch", generatorId: "G2", kw: 41 });
    expect(!tooMuch.ok && tooMuch.error.message).toBe("Diesel set can make at most 40 kW.");
    // A crisis with no spare link refuses to place one.
    const noLink = { ...S, rules: { ...S.rules, linkKw: 0 } };
    const none = blackout.init(noLink);
    const r = transition(blackout, noLink, none, { type: "bridge", lineId: "L2" });
    expect(!r.ok && r.error).toEqual({ code: "insufficient-resource", message: "There is no spare link in this crisis." });
    expect(r.state).toBe(none);
  });
  it("locks the plan once the interval starts", () => {
    const running = play(S, [...PLANS.blackout.sound, STEP]);
    const late = [
      { type: "bridge", lineId: "L3" }, { type: "closeLine", lineId: "L2" }, { type: "openLine", lineId: "L1" }, { type: "dispatch", generatorId: "G2", kw: 40 },
      { type: "serve", loadId: "homes" }, { type: "shed", loadId: "clinic" }, { type: "predict", metric: "servedKwh", value: 1 },
    ];
    for (const a of late) {
      const r = transition(blackout, S, running, a);
      expect(!r.ok && r.error.code, JSON.stringify(a)).toBe("wrong-phase");
      expect(r.state).toBe(running);
    }
    const done = play(S, [RUN], running);
    expect(transition(blackout, S, done, RUN).ok).toBe(false);
    expect(transition(blackout, S, done, STEP).ok).toBe(false);
  });
  it("refuses a malformed network when the scenario is loaded", () => {
    type Init = { generators: Record<string, unknown>[]; substations: Record<string, unknown>[]; lines: Record<string, unknown>[]; loads: Record<string, unknown>[] };
    const broken = (mutate: (init: Init, sc: Scenario) => void) => () => {
      const sc = structuredClone(S);
      mutate(sc.initialState as unknown as Init, sc);
      blackout.init(sc);
    };
    expect(broken((i) => void i.lines.push({ id: "L9", name: "Second feed", from: "S1", to: "S3", capacityKw: 10, closed: false, failed: false }))).toThrow(/radial/);
    expect(broken((i) => void (i.lines[2]!.from = "S3"))).toThrow(/listed before its end/);
    expect(broken((i) => void (i.lines[0]!.to = "G2"))).toThrow(/must end at a substation/);
    expect(broken((i) => void (i.lines[3]!.from = "S1"))).toThrow(/needs exactly one line/);
    expect(broken((i) => void (i.generators[1]!.dispatchKw = 41))).toThrow(/between 0 and its capacity/);
    expect(broken((i) => void (i.generators[1]!.storeKwh = 1.5))).toThrow(/storeKwh/);
    expect(broken((i) => void (i.loads[0]!.at = "S9"))).toThrow(/must sit at a substation/);
    expect(broken((i) => void (i.loads[0]!.demandKw = 0))).toThrow(/demandKw/);
    expect(broken((i) => void (i.loads[1]!.id = "clinic"))).toThrow(/unique/);
    expect(broken((_, sc) => void (sc.rules = { ...sc.rules, ticks: 0 }))).toThrow(/rules\.ticks/);
    expect(broken((_, sc) => void (sc.rules = { ...sc.rules, hoursPerTick: 0.5 }))).toThrow(/hoursPerTick/);
  });
});

describe("Blackout replay, fork and diff (Echo)", () => {
  const actions = [...PLANS.blackout.energyIsPower, { type: "predict", metric: "servedKwh", value: 540 }, RUN];
  it("replay reproduces the canonical hash and skips rejected actions", () => {
    const direct = play(S, actions);
    const r = replay(blackout, S, actions);
    expect(hashState(r.state)).toBe(hashState(direct));
    expect(r.hashes).toHaveLength(actions.length);
    expect(r.hashes.at(-1)).toBe(hashState(direct));
    expect(replay(blackout, S, actions).hashes).toEqual(r.hashes);
    const withJunk = replay(blackout, S, [{ type: "dispatch", generatorId: "G2", kw: 999 }, ...actions, RUN]);
    expect(hashState(withJunk.state)).toBe(hashState(direct));
    expect(withJunk.rejected).toEqual([{ index: 0, code: "out-of-bounds" }, { index: actions.length + 1, code: "wrong-phase" }]);
  });
  it("a fork that repeats the parent's actions reaches the same hash; a changed fork diverges", () => {
    const main = { ...rootBranch(), actions };
    const same = fork(main, 2, "b1", "Same plan");
    same.actions.push(...actions.slice(2));
    expect(hashState(replay(blackout, S, same.actions).state)).toBe(hashState(replay(blackout, S, main.actions).state));

    // Keep the link and the closed diesel line, then budget the store instead of spending it in 3 hours.
    const changed = fork(main, 2, "b2", "Diesel at 20 kW");
    changed.actions.push({ type: "dispatch", generatorId: "G2", kw: 20 }, { type: "shed", loadId: "homes" }, RUN);
    const a = replay(blackout, S, main.actions).state;
    const b = replay(blackout, S, changed.actions).state;
    expect(hashState(a)).not.toBe(hashState(b));
    expect(hashState(b)).toBe(hashState(play(S, [...PLANS.blackout.sound, RUN])));
    expect(changed).toMatchObject({ parentId: "main", forkIndex: 2 });
    const diff = diffStates(blackout, S, a, b);
    expect(diff.find((d) => d.label === "servedKwh")).toMatchObject({ a: "330", b: "420", delta: 90 });
    expect(diff.find((d) => d.label === "surplusKwh")).toMatchObject({ a: "90", b: "0", delta: -90 });
    expect(diff.find((d) => d.label === "Workshop: Hours with power")).toMatchObject({ a: "3 of 6", b: "6 of 6" });
    expect(() => fork(main, 99, "x", "bad")).toThrow(RangeError);
  });
  it("lists checkpoints with a hash after every state-changing action", () => {
    const cps = checkpoints(blackout, S, actions);
    expect(cps).toHaveLength(actions.length + 1);
    expect(cps[0]).toMatchObject({ index: 0, label: "Start", status: "planning" });
    expect(cps.at(-1)).toMatchObject({ status: "complete", tick: 6 });
    expect(new Set(cps.map((c) => c.hash)).size).toBe(cps.length);
  });
});

describe("Blackout predictions and gameplay signals", () => {
  const predict = (value: number, metric = "servedKwh") => ({ type: "predict", metric, value });
  const sig = (sc: Scenario, plan: readonly unknown[]) => signals(play(sc, plan));
  const bridge = (lineId: string) => ({ type: "bridge", lineId });
  const diesel = (kw: number) => [{ type: "closeLine", lineId: "L4" }, { type: "dispatch", generatorId: "G2", kw }];

  it("resolves the energy prediction against the authored tolerance", () => {
    // Tolerance is the larger of 10 kWh and 5% of the actual value: 21 kWh at 420 kWh.
    const good = play(S, [...PLANS.blackout.sound, predict(400), RUN]);
    expect(good.resolved).toEqual([{ metric: "servedKwh", value: 400, confidence: null, actual: 420, correct: true }]);
    expect(predictionSignal(S, good)).toEqual({ signalId: "blackout.prediction", outcome: "accurate" });
    expect(predictionSignal(S, play(S, [...PLANS.blackout.sound, predict(398), RUN]))?.outcome).toBe("under");
    // 70 kW quoted as if it were the energy: far under 420 kWh.
    expect(predictionSignal(S, play(S, [...PLANS.blackout.sound, predict(70), RUN]))?.outcome).toBe("under");
    // 90 kW for 6 hours would be 540 kWh, but the store is empty after 3 hours: 330 kWh.
    const over = play(S, [...PLANS.blackout.energyIsPower, predict(540), predict(6, "gen:G2:hours"), predict(0, "surplusKwh"), RUN]);
    expect(predictionSignal(S, over)?.outcome).toBe("over");
    expect(over.resolved.map((r) => [r.metric, r.actual, r.correct])).toEqual([["gen:G2:hours", 3, false], ["servedKwh", 330, false], ["surplusKwh", 90, false]]);
  });
  it("treats a missing prediction as missing evidence, not as an outcome", () => {
    expect(predictionSignal(S, play(S, [...PLANS.blackout.sound, RUN]))).toBeNull();
  });
  it("classifies the authored plans, the same in both scenarios", () => {
    for (const [sc, plans] of [[S, PLANS.blackout], [R, PLANS["blackout-retry"]]] as const) {
      expect(sig(sc, plans.sound)).toEqual({ reroute: "root-cause", dispatch: "sustained", balance: "matched" });
      expect(sig(sc, plans.energyIsPower)).toEqual({ reroute: "root-cause", dispatch: "outruns-store", balance: "excess" });
      expect(sig(sc, plans.symptomIsCause)).toEqual({ reroute: "symptom", dispatch: "sustained", balance: "excess" });
      expect(sig(sc, plans.moreGeneration)).toEqual({ reroute: "none", dispatch: "outruns-store", balance: "excess" });
      expect(sig(sc, [])).toEqual({ reroute: "none", dispatch: "unused", balance: "excess" });
    }
  });
  it("classifies the edges of each signal", () => {
    // The link on an intact line that nothing failed feeds is neither the root cause nor a symptom.
    expect(sig(S, [bridge("L1")]).reroute).toBe("other");
    expect(sig(S, [bridge("L4")]).reroute).toBe("other");
    expect(sig(S, [bridge("L2"), bridge("none")]).reroute).toBe("none");
    const intact = structuredClone(S);
    (intact.initialState as { lines: { failed: boolean }[] }).lines[1]!.failed = false;
    expect(sig(intact, [bridge("L3")]).reroute).toBe("other");
    // Two failed lines in a row: only the first one is the root cause.
    const two = structuredClone(R);
    (two.initialState as { lines: { failed: boolean }[] }).lines[3]!.failed = true;
    expect(sig(two, [bridge("L3")]).reroute).toBe("root-cause");
    expect(sig(two, [bridge("L4")]).reroute).toBe("symptom");
    // 120 kWh over 6 hours: 20 kW uses it exactly, 18 kW uses 90% of it, 21 kW outruns it.
    expect([10, 17, 18, 20, 21, 40].map((kw) => sig(S, diesel(kw)).dispatch)).toEqual(["light", "light", "sustained", "sustained", "outruns-store", "outruns-store"]);
    expect(sig(S, diesel(0)).dispatch).toBe("unused");
    expect(sig(S, [{ type: "dispatch", generatorId: "G2", kw: 40 }]).dispatch).toBe("unused"); // its line is still open
    // 40 kW covers the clinic and the pump; the workshop is switched on and goes short.
    expect(sig(S, [bridge("L2"), { type: "dispatch", generatorId: "G1", kw: 40 }, { type: "shed", loadId: "homes" }]).balance).toBe("short");
    expect(sig(S, [{ type: "dispatch", generatorId: "G1", kw: 0 }]).balance).toBe("short");
    expect(sig(S, [{ type: "dispatch", generatorId: "G1", kw: 30 }]).balance).toBe("matched"); // 30 kW made, 30 kW taken by the workshop
    expect(sig(S, [{ type: "dispatch", generatorId: "G1", kw: 32 }]).balance).toBe("excess"); // 2 of 32 kW unused is more than 5%
  });
  it("reads the same before and after the run, and only emits declared outcomes", () => {
    for (const [sc, plans] of [[S, PLANS.blackout], [R, PLANS["blackout-retry"]]] as const)
      for (const plan of [...Object.values(plans), []]) {
        const before = blackoutSignals(play(sc, plan));
        expect(blackoutSignals(play(sc, [...plan, STEP]))).toEqual(before);
        expect(blackoutSignals(play(sc, [...plan, RUN]))).toEqual(before);
        for (const g of before) expect(blackout.signalOutcomes[g.signalId]).toContain(g.outcome);
      }
  });
  it("emits the plan's signals when the interval starts, then what happened in each tick", () => {
    const first = transition(blackout, S, play(S, PLANS.blackout.symptomIsCause), STEP);
    expect(first.ok && first.events[0]).toMatchObject({ type: "plan-committed", data: { signals: ["blackout.reroute:symptom", "blackout.dispatch:sustained", "blackout.balance:excess"] } });
    expect(first.ok && first.events.filter((e) => e.type === "load-unserved").map((e) => e.data)).toEqual([
      { loadId: "clinic", reason: "dark", cause: "L2" },
      { loadId: "pump", reason: "dark", cause: "L2" },
    ]);
    const run = transition(blackout, S, play(S, PLANS.blackout.energyIsPower), RUN);
    const events = run.ok ? run.events : [];
    expect(events.filter((e) => e.type === "store-empty")).toEqual([{ type: "store-empty", tick: 3, data: { generatorId: "G2" } }]);
    expect(events.filter((e) => e.type === "load-unserved").map((e) => [e.tick, e.data.loadId, e.data.reason])).toEqual([[4, "workshop", "short"], [5, "workshop", "short"], [6, "workshop", "short"]]);
    expect(events.filter((e) => e.type === "objective").map((e) => [e.data.id, e.data.met])).toEqual([["o.critical", true], ["o.promise", false], ["o.energy", false], ["o.balance", false]]);
  });
});

describe("Blackout descriptions for play without a diagram", () => {
  const statuses = (sc: Scenario, s: BlackoutState) => Object.fromEntries(blackout.entities(s, sc).map((e) => [e.id, e.statusText]));

  it("describes every generator, yard, line and load in one sentence with quantities and a status as symbol plus word", () => {
    for (const [sc, plan] of [[S, []], [S, PLANS.blackout.sound], [S, PLANS.blackout.moreGeneration], [R, PLANS["blackout-retry"].energyIsPower]] as const)
      for (const s of [play(sc, plan), play(sc, [...plan, STEP]), play(sc, [...plan, RUN])]) {
        const all = blackout.entities(s, sc);
        expect(all.map((e) => e.id)).toEqual([...s.generators, ...s.substations, ...s.lines, ...s.loads].map((x) => x.id).concat("link"));
        for (const e of all) {
          expect(e.statusText, e.id).toMatch(/^[●◆▲○] [A-Z][a-z]+$/);
          expect(e.summary, e.id).toMatch(/\d+ kW/);
          expect(e.summary.endsWith("."), e.id).toBe(true);
          expect(e.summary.slice(0, -1), e.id).not.toMatch(/[.!?] /); // one sentence
          expect(e.summary, e.id).not.toMatch(/undefined|NaN|null|—/);
          expect(e.facts.length, e.id).toBeGreaterThan(1);
        }
      }
  });
  it("while planning, states only the givens and the switches, never what the plan leads to", () => {
    expect(statuses(S, blackout.init(S))).toEqual({
      G1: "● Dispatched", G2: "○ Idle", S1: "○ Planned", S2: "○ Planned", S3: "○ Planned", L1: "● Closed", L2: "▲ Failed", L3: "● Closed", L4: "○ Open",
      clinic: "● On", pump: "● On", homes: "● On", workshop: "● On", link: "○ Unused",
    });
    expect(entity(S, blackout.init(S), "clinic").summary).toBe("Clinic at South yard asks for 15 kW and has priority 1 (critical); it is switched on.");
    // Changing the plan changes only what was changed.
    const before = statuses(S, blackout.init(S));
    for (const [action, id] of [[{ type: "dispatch", generatorId: "G2", kw: 20 }, "G2"], [{ type: "closeLine", lineId: "L4" }, "L4"], [{ type: "bridge", lineId: "L2" }, "L2"], [{ type: "shed", loadId: "homes" }, "homes"]] as const) {
      const after = statuses(S, play(S, [action]));
      const changed = Object.keys(after).filter((k) => after[k] !== before[k]);
      expect(changed.filter((k) => k !== "link"), JSON.stringify(action)).toEqual([id]);
    }
  });
  it("shows the first hour as it is: one failed line, two dark yards, and the cause inside each dark load's sentence", () => {
    const s = play(S, [STEP]);
    expect(statuses(S, s)).toEqual({
      G1: "● Running", G2: "○ Disconnected", S1: "● Live", S2: "▲ Dark", S3: "▲ Dark", L1: "● Live", L2: "▲ Failed", L3: "○ Dark", L4: "○ Open",
      clinic: "▲ Unserved", pump: "▲ Unserved", homes: "▲ Unserved", workshop: "● Supplied", link: "○ Unused",
    });
    expect(entity(S, s, "clinic").summary).toBe(
      "Clinic at South yard asks for 15 kW and has priority 1 (critical); it is switched on and gets nothing now because South yard is dark: " +
        "South yard is fed from Mill yard, which is dark too; Mill yard is fed by North to Mill line from North yard, and North to Mill line has failed and carries nothing; " +
        "the cause is North to Mill line, and everything after it is dark because of it; so far it has had power for 0 of 1 hour.",
    );
    expect(entity(S, s, "G2").summary).toBe(
      "Diesel set can make up to 40 kW and feeds North yard through Diesel line; it is dispatched at 0 kW and gives 0 kW now, from a store that holds 120 of 120 kWh.",
    );
    expect(entity(S, s, "L2").summary).toBe(
      "North to Mill line runs from North yard to Mill yard and is built for 60 kW; it is closed and has failed, so by itself it carries nothing, and it carries 0 of a possible 0 kW now.",
    );
    expect(entity(S, s, "S2").summary).toBe(
      "Mill yard is fed by North to Mill line from North yard; it supplies Water pump (25 kW) and passes power on through Mill to South line to South yard, and it is dark now.",
    );
    expect(entity(S, s, "link").summary).toBe("The spare link can add 45 kW alongside one line, also a failed one; it is not placed.");
    expect(entity(S, s, "clinic").facts).toContainEqual({ label: "Priority", value: "1 (critical)" });
  });
  it("follows the plan and the run", () => {
    const planned = play(S, [...PLANS.blackout.sound, STEP]);
    expect(statuses(S, planned)).toMatchObject({ G2: "● Running", S2: "● Live", S3: "● Live", L2: "● Live", L3: "● Live", L4: "● Live", clinic: "● Supplied", homes: "○ Off", link: "● Placed" });
    expect(entity(S, planned, "L2").summary).toContain("the spare link adds 45 kW alongside it, and it carries 40 of a possible 45 kW now");
    expect(statuses(S, play(S, [{ type: "closeLine", lineId: "L4" }, STEP])).G2).toBe("○ Idle");
    const done = play(S, [...PLANS.blackout.energyIsPower, RUN]);
    expect(statuses(S, done)).toMatchObject({ G2: "▲ Empty", workshop: "▲ Unserved", clinic: "● Supplied" });
    expect(entity(S, done, "G2").summary).toContain("gives 0 kW at the end, from a store that holds 0 of 120 kWh");
    expect(entity(S, done, "workshop").summary).toContain("so far it has had power for 3 of 6 hours");
    // A line that carries all it can is marked as the limit.
    const tight = structuredClone(S);
    (tight.initialState as { lines: { capacityKw: number }[] }).lines[0]!.capacityKw = 50;
    expect(statuses(tight, play(tight, [STEP])).L1).toBe("◆ Full");
    // A yard that depends on a generator that gives nothing names that generator as the cause.
    const off = play(S, [{ type: "dispatch", generatorId: "G1", kw: 0 }, STEP]);
    expect(entity(S, off, "workshop").summary).toContain("North yard depends on Hill turbine, which gives nothing (it is dispatched at 0 kW); the cause is Hill turbine");
    const open = play(R, [{ type: "openLine", lineId: "L2" }, STEP]);
    expect(entity(R, open, "pump").summary).toContain("Mill yard is fed by North to Mill line from North yard, and North to Mill line is open; the cause is North to Mill line");
  });
  it("explains why each load went without power, traced back to its cause", () => {
    const one = (sc: Scenario, plan: readonly unknown[], topic: string) => blackout.explain(play(sc, [...plan, RUN]), sc, topic);
    expect(one(S, PLANS.blackout.symptomIsCause, "clinic")).toEqual([
      "Clinic: no power in 6 of 6 hours. In hour 6, South yard is dark: South yard is fed from Mill yard, which is dark too; " +
        "Mill yard is fed by North to Mill line from North yard, and North to Mill line has failed and carries nothing; " +
        "the cause is North to Mill line, and everything after it is dark because of it.",
    ]);
    expect(one(S, PLANS.blackout.energyIsPower, "workshop")).toEqual([
      "Workshop: no power in 3 of 6 hours. In hour 6, the generators that reach it give 50 kW in total, and after the loads supplied before it 30 kW is not left; " +
        "Diesel set is dispatched at 40 kW but its store of 120 kWh is used up.",
    ]);
    const homesNotWorkshop = [{ type: "bridge", lineId: "L2" }, { type: "closeLine", lineId: "L4" }, { type: "dispatch", generatorId: "G2", kw: 20 }, { type: "shed", loadId: "workshop" }];
    expect(one(S, homesNotWorkshop, "homes")).toEqual([
      "Homes: no power in 6 of 6 hours. In hour 6, Mill to South line can carry 40 kW and already carries 15 kW for other loads, so 30 kW more does not fit; more generation would not change that.",
    ]);
    expect(one(S, PLANS.blackout.sound, "homes")).toEqual(["Homes: no power in 6 of 6 hours. In hour 6, it is switched off in the plan."]);
    expect(one(S, PLANS.blackout.sound, "clinic")).toEqual(["Clinic: supplied with 15 kW in all 6 hours so far."]);
    // A load that went without in an earlier tick and has power again keeps its reason, without that tick's figures.
    expect(one(R, PLANS["blackout-retry"].energyIsPower, "workshop")).toEqual([
      "Workshop: no power in 2 of 8 hours. In hours 5 to 6, the generators that reach it gave too little for its 25 kW after the loads supplied before it; " +
        "Battery bank is dispatched at 50 kW but its store of 240 kWh is used up.",
    ]);
    expect(one(R, PLANS["blackout-retry"].energyIsPower, "pump")[0]).toContain("In hours 7 to 8, the generators that reach it give 45 kW in total");
  });
  it("gives the whole picture with the model notes, before and after the run", () => {
    const before = blackout.explain(blackout.init(R), R);
    expect(before[0]).toBe("This is the first 2 hours of 8 as planned. Later hours differ if a store runs out.");
    expect(before[1]).toContain("Clinic: no power, because East yard is dark: East yard is fed from South yard, which is dark too; South yard is fed by Mill to South line from Mill yard");
    const after = blackout.explain(play(S, [...PLANS.blackout.sound, RUN]), S);
    expect(after[0]).toBe("After 6 of 6 hours: 420 kWh delivered to loads, 0 kWh generated and not used.");
    expect(after).toHaveLength(1 + 4 + S.simplifications.length);
    expect(after.slice(5)).toEqual(S.simplifications.map((x) => `Model note: ${x}`));
    const r = transition(blackout, S, blackout.init(S), { type: "explain", topic: "pump" });
    expect(r.ok && r.events[0]).toMatchObject({ type: "explanation", data: { lines: [expect.stringContaining("Water pump: no power, because Mill yard is dark")] } });
  });
});

/** Every plan the controls can express, with dispatch in steps of `step` kW. Each field is set by one action, so all of these are reachable. */
function* everyPlan(sc: Scenario, step: number): Generator<BlackoutState> {
  const base = blackout.init(sc);
  const levels = (cap: number) => Array.from({ length: Math.floor(cap / step) + 1 }, (_, i) => i * step);
  for (const lineId of [null, ...base.lines.map((l) => l.id)])
    for (let closed = 0; closed < 1 << base.lines.length; closed++)
      for (const first of levels(base.generators[0]!.capacityKw))
        for (const second of levels(base.generators[1]!.capacityKw))
          for (let on = 0; on < 1 << base.loads.length; on++)
            yield {
              ...base,
              link: { ...base.link, lineId },
              lines: base.lines.map((l, i) => ({ ...l, closed: ((closed >> i) & 1) === 1 })),
              generators: base.generators.map((g, i) => ({ ...g, dispatchKw: i === 0 ? first : second })),
              loads: base.loads.map((l, i) => ({ ...l, on: ((on >> i) & 1) === 1 })),
            };
}

/** Run a plan with the module alone and say whether it meets every objective. */
function meetsAll(sc: Scenario, start: BlackoutState): boolean {
  const surplusLimit = sc.objectives.find((o) => o.metric === "surplusKwh")!.value;
  let s = start;
  for (let t = 1; t <= start.maxTicks; t++) {
    s = { ...blackout.tick(s, sc).state, tick: t };
    // Missed hours and unused energy only grow, so a plan that has broken one of these limits cannot recover. This only saves time.
    if (s.surplusKwh > surplusLimit || s.loads.some((l) => (l.critical || l.on) && l.hoursMissed > 0)) return false;
  }
  const x = m(s);
  return sc.objectives.every((o) => compare(x[o.metric] ?? 0, o.op, o.value));
}

describe("Blackout objectives need the intended ideas", () => {
  const CASES = [["blackout", S], ["blackout-retry", R]] as const;

  it.each(CASES)("%s: the sound plan meets every objective and each misconception plan fails at least one", (id, sc) => {
    expect(met(sc, play(sc, [...PLANS[id].sound, RUN]))).toEqual(ALL_MET);
    for (const name of MISCONCEPTION_PLANS) {
      const result = met(sc, play(sc, [...PLANS[id][name], RUN]));
      expect(Object.values(result).filter((ok) => !ok).length, name).toBeGreaterThanOrEqual(1);
      expect(meetsAll(sc, play(sc, PLANS[id][name])), name).toBe(false);
    }
    // The two single-decision plans differ from the sound plan in exactly one action.
    for (const name of ["energyIsPower", "symptomIsCause"] as const)
      expect(PLANS[id][name].filter((a, i) => JSON.stringify(a) !== JSON.stringify(PLANS[id].sound[i]))).toHaveLength(1);
  });
  it.each(CASES)("%s: of every plan on the 5 kW grid, only the sound plan meets every objective", (id, sc) => {
    // The shortcut in meetsAll relies on these three objectives being upper limits on counts that only grow.
    expect(sc.objectives.filter((o) => o.op === "<=").map((o) => o.metric)).toEqual(["criticalHoursMissed", "brokenPromiseHours", "surplusKwh"]);
    let count = 0;
    const passing: BlackoutState[] = [];
    for (const start of everyPlan(sc, 5)) {
      count++;
      if (meetsAll(sc, start)) passing.push(start);
    }
    expect(count).toBe(id === "blackout" ? 5 * 16 * 11 * 9 * 16 : 6 * 32 * 10 * 11 * 16);
    expect(passing).toHaveLength(1);
    const only = passing[0]!;
    expect(hashState(only)).toBe(hashState(play(sc, PLANS[id].sound)));
    // So a plan that passes has traced the failure to its cause, budgeted the store and matched supply to demand.
    expect(signals(only)).toEqual({ reroute: "root-cause", dispatch: "sustained", balance: "matched" });
    expect(only.loads.filter((l) => l.on).map((l) => l.id)).toEqual(["clinic", "pump", "workshop"]);
    expect(met(sc, play(sc, [RUN], only))).toEqual(ALL_MET);
  }, 120_000);
  it.each(CASES)("%s: with the rest of the sound plan fixed, exactly one dispatch works at 1 kW resolution", (id, sc) => {
    const base = play(sc, PLANS[id].sound);
    const ok: number[][] = [];
    for (let first = 0; first <= base.generators[0]!.capacityKw; first++)
      for (let second = 0; second <= base.generators[1]!.capacityKw; second++)
        if (meetsAll(sc, { ...base, generators: base.generators.map((g, i) => ({ ...g, dispatchKw: i === 0 ? first : second })) })) ok.push([first, second]);
    // The store-limited generator has to give exactly its store divided by the hours: 120 kWh / 6 h and 240 kWh / 8 h.
    expect(ok).toEqual([id === "blackout" ? [50, 20] : [45, 30]]);
  });
});

describe("Foundry curriculum: staged content merged with the live content", () => {
  const intervention = (id: string) => content.interventions.find((i) => i.id === id)!;
  const mine = {
    concepts: content.concepts.filter((c) => c.district === "foundry"),
    scenarios: content.scenarios.filter((s) => s.kind === "blackout"),
    misconceptions: content.misconceptions.filter((x) => S.diagnostics.hypotheses.some((h) => h.misconceptionId === x.id)),
    interventions: S.interventionIds.map(intervention),
    assessments: content.assessments.filter((a) => a.id.startsWith("a.blackout.")),
  };

  it("passes JSON Schema and semantic validation with no errors", () => {
    expect(contentErrors).toEqual([]);
    expect(validateContent(content)).toEqual([]);
    expect(content.scenarios.map((s) => s.id)).toEqual(expect.arrayContaining(["harvest", "harvest-retry", "blackout", "blackout-retry"]));
  });
  it("has six concepts with prerequisites inside the district and no cycles", () => {
    expect(mine.concepts.map((c) => c.id)).toEqual(["c.power-energy", "c.energy-budget", "c.supply-demand-balance", "c.dependency-trace", "c.connectivity", "c.bottleneck"]);
    const order = mine.concepts.map((c) => c.id);
    for (const c of mine.concepts) {
      // Every prerequisite is listed earlier, which rules out a cycle.
      for (const p of c.prerequisites) expect(order.indexOf(p), `${c.id} <- ${p}`).toBeLessThan(order.indexOf(c.id));
      expect(c.bkt.guess + c.bkt.slip).toBeLessThan(1);
      expect(S.conceptIds).toContain(c.id);
    }
  });
  it("resolves the retry as an independent variant with different numbers and a different failed line", () => {
    expect(mine.scenarios.map((s) => s.id)).toEqual(["blackout", "blackout-retry"]);
    expect(R).toMatchObject({ variantOf: "blackout", independent: true, kind: "blackout", district: "foundry" });
    expect(S.independent).toBeUndefined();
    expect(R.diagnostics).toEqual(S.diagnostics);
    expect(R.interventionIds).toEqual(S.interventionIds);
    expect(R.seed).not.toBe(S.seed);
    const a = blackout.init(S);
    const b = blackout.init(R);
    expect([a.lines.find((l) => l.failed)!.id, b.lines.find((l) => l.failed)!.id]).toEqual(["L2", "L3"]);
    expect([a.maxTicks * a.hoursPerTick, b.maxTicks * b.hoursPerTick]).toEqual([6, 8]);
    expect(b.loads.map((l) => l.demandKw)).not.toEqual(a.loads.map((l) => l.demandKw));
    expect([b.generators[0]!.capacityKw, b.generators[1]!.capacityKw, b.generators[1]!.storeKwh, b.link.capacityKw]).toEqual([45, 50, 240, 30]);
    expect([a.generators[0]!.capacityKw, a.generators[1]!.capacityKw, a.generators[1]!.storeKwh, a.link.capacityKw]).toEqual([50, 40, 120, 45]);
    expect(R.objectives.map((o) => o.value)).toEqual([0, 0, 580, 20]);
    expect(S.objectives.map((o) => o.value)).toEqual([0, 0, 400, 20]);
  });
  it("has the diagnostic model: sound reasoning, the three misconceptions, two barriers and uncertain", () => {
    const d = S.diagnostics;
    expect(d.hypotheses.map((h) => [h.id, h.kind, h.misconceptionId ?? null])).toEqual([
      ["h.sound", "sound", null],
      ["h.energy-power", "misconception", "m.energy-is-power"],
      ["h.symptom", "misconception", "m.symptom-is-cause"],
      ["h.more-generation", "misconception", "m.generation-fixes-disconnection"],
      ["h.unclear", "barrier", null],
      ["h.friction", "barrier", null],
      ["h.uncertain", "uncertain", null],
    ]);
    expect(sum(d.hypotheses.map((h) => h.prior))).toBeCloseTo(1, 12);
    expect(mine.misconceptions.map((x) => [x.id, x.conceptId])).toEqual([
      ["m.energy-is-power", "c.power-energy"],
      ["m.symptom-is-cause", "c.dependency-trace"],
      ["m.generation-fixes-disconnection", "c.connectivity"],
    ]);
    expect(d.signals.map((g) => g.id)).toEqual(["blackout.reroute", "blackout.dispatch", "blackout.balance", "blackout.prediction", "blackout.claim", "self.clarity"]);
    for (const [id, outcomes] of Object.entries(blackout.signalOutcomes)) expect(d.signals.find((g) => g.id === id)!.outcomes).toEqual(outcomes);
    // Every table has one row per hypothesis; rows sum to 1 and every entry lies strictly between 0 and 1.
    const ids = d.hypotheses.map((h) => h.id).sort();
    for (const table of [...d.signals, ...mine.interventions.map((i) => i.expectedObservations)]) {
      expect(Object.keys(table.likelihoods).sort(), table.id).toEqual(ids);
      for (const row of Object.values(table.likelihoods)) {
        expect(row, table.id).toHaveLength(table.outcomes.length);
        expect(sum(row), table.id).toBeCloseTo(1, 9);
        for (const p of row) expect(p > 0 && p < 1, table.id).toBe(true);
      }
    }
  });
  it("gives mastery evidence on the unambiguous outcomes only", () => {
    expect(Object.fromEntries(S.diagnostics.signals.map((g) => [g.id, Object.entries(g.mastery ?? {}).map(([o, x]) => `${o}:${x.correct}`)]))).toEqual({
      "blackout.reroute": ["root-cause:true", "symptom:false"],
      "blackout.dispatch": ["sustained:true", "outruns-store:false"],
      "blackout.balance": ["matched:true"],
      "blackout.prediction": [],
      "blackout.claim": [],
      "self.clarity": [],
    });
  });
  it("offers three labs with a prediction, two probes, two clarifications and a worked example", () => {
    expect(mine.interventions.map((i) => [i.id, i.kind, i.lab?.type ?? null])).toEqual([
      ["lab.power-energy", "lab", "power-energy"],
      ["lab.dependency-trace", "lab", "dependency-trace"],
      ["lab.bottleneck", "lab", "bottleneck"],
      ["probe.store-hours", "probe", null],
      ["probe.reach", "probe", null],
      ["clarify.blackout-table", "clarification", null],
      ["clarify.blackout-controls", "clarification", null],
      ["worked.energy-budget", "worked-example", null],
    ]);
    for (const i of mine.interventions) {
      expect(i.representations, i.id).toContain("text");
      expect(i.burden > 0 && i.burden <= 1, i.id).toBe(true);
      expect(i.expectedObservations.outcomes.length, i.id).toBeGreaterThanOrEqual(2);
      if (i.lab) {
        expect(i.lab.prediction.options.map((o) => o.id).sort()).toEqual([...i.expectedObservations.outcomes].sort());
        expect(i.lab.prediction.options.map((o) => o.id)).toContain(i.lab.prediction.correct);
        expect(i.lab.prediction.prompt.length).toBeGreaterThan(20);
      }
    }
    // Every misconception and barrier has something that addresses it.
    for (const h of S.diagnostics.hypotheses.filter((x) => x.kind === "misconception" || x.kind === "barrier"))
      expect(mine.interventions.some((i) => i.hypothesisIds.includes(h.id)), h.id).toBe(true);
  });
  it("has baseline and post items as parallel forms, check items, and transfer items about water with other numbers", () => {
    expect(mine.assessments.map((a) => [a.id.replace("a.blackout.", ""), a.role])).toEqual([
      ["baseline-energy", "baseline"], ["baseline-trace", "baseline"], ["store-probe", "probe"], ["reach-probe", "probe"], ["table-check", "probe"],
      ["worked-check", "probe"], ["transfer-water-trace", "transfer"], ["transfer-water-rate", "transfer"], ["post-energy", "post"], ["post-trace", "post"],
    ]);
    const item = (id: string) => mine.assessments.find((a) => a.id === `a.blackout.${id}`)!;
    for (const a of mine.assessments) {
      expect(a.rubric.length, a.id).toBeGreaterThanOrEqual(2);
      expect(a.explanation.length, a.id).toBeGreaterThan(20);
      expect(["numeric", "choice", "vector"], a.id).toContain(a.answerValidator.type);
    }
    for (const topic of ["energy", "trace"]) {
      const [pre, post] = [item(`baseline-${topic}`), item(`post-${topic}`)];
      expect([pre.form, post.form]).toEqual([`blackout-${topic}:A`, `blackout-${topic}:B`]);
      expect(post.conceptIds).toEqual(pre.conceptIds);
      expect(post.answerValidator.type).toBe(pre.answerValidator.type);
      expect(post.prompt).not.toBe(pre.prompt);
      expect(post.context).not.toBe(pre.context);
      expect([pre.independent, post.independent]).toEqual([true, true]);
    }
    // Numbers that appear in either briefing must not come back in a transfer task.
    const crisisNumbers = new Set(`${S.briefing} ${R.briefing}`.match(/\d[\d,]*/g));
    for (const id of S.transferAssessmentIds) {
      const a = content.assessments.find((x) => x.id === id)!;
      expect(a).toMatchObject({ role: "transfer", independent: true });
      expect(a.context).toMatch(/water/);
      expect(`${a.context} ${a.prompt}`).not.toMatch(/\bkWh?\b|generator|yard|blackout/i);
      for (const n of a.prompt.match(/\d[\d,]*/g) ?? []) if (n.length > 1) expect(crisisNumbers.has(n), `${a.id} reuses ${n}`).toBe(false);
    }
    // The keyed answers are the ones the explanations work out.
    expect(checkAnswer(item("baseline-energy"), 6).correct).toBe(true);
    expect(checkAnswer(item("baseline-energy"), 384).correct).toBe(false);
    expect(checkAnswer(item("post-energy"), "7").correct).toBe(true);
    expect(checkAnswer(item("baseline-trace"), "between-2-3")).toMatchObject({ correct: true, outcome: null });
    expect(checkAnswer(item("post-trace"), "at-the-end").correct).toBe(false);
    expect(checkAnswer(item("transfer-water-rate"), 150).correct).toBe(true);
    expect(checkAnswer(item("transfer-water-rate"), 180).correct).toBe(false);
    expect(checkAnswer(item("transfer-water-trace"), "pipe-1").correct).toBe(true);
    expect(checkAnswer(item("store-probe"), "left-60")).toMatchObject({ correct: false, outcome: "power-as-energy" });
    expect(checkAnswer(item("store-probe"), "left-30")).toMatchObject({ correct: true, outcome: "budget" });
    expect(checkAnswer(item("reach-probe"), "more")).toMatchObject({ correct: false, outcome: "more-power" });
    expect(checkAnswer(item("reach-probe"), "none")).toMatchObject({ correct: true, outcome: "no-path" });
    expect(checkAnswer(item("table-check"), 10)).toMatchObject({ correct: true, outcome: "correct" });
    expect(checkAnswer(item("worked-check"), 30)).toMatchObject({ correct: true, outcome: "correct" });
    expect(checkAnswer(item("worked-check"), 750)).toMatchObject({ correct: false, outcome: "incorrect" });
  });
  it("keeps to the voice rules in everything a learner reads", () => {
    const BANNED = /[—–!]|\b(revolutionary|seamless|powerful|unlock|empower|journey|cutting-edge|AI-powered|next-generation|game-changing|reimagine|elevate|supercharge|immersive|intuitive)\b/i;
    for (const [kind, items] of Object.entries(mine)) for (const x of items) expect(JSON.stringify(x), `${kind} ${x.id}`).not.toMatch(BANNED);
    for (const [sc, plans] of [[S, PLANS.blackout], [R, PLANS["blackout-retry"]]] as const)
      for (const plan of Object.values(plans)) {
        const done = play(sc, [...plan, RUN]);
        expect([...blackout.explain(done, sc), ...blackout.entities(done, sc).map((e) => e.summary)].join(" ")).not.toMatch(BANNED);
      }
    // The briefing states its quantities with units.
    expect(S.briefing).toMatch(/50 kW.*40 kW.*120 kWh.*6 hours.*100 kW.*45 kW.*400 kWh.*20 kWh/);
    expect(R.briefing).toMatch(/8 hours.*45 kW.*50 kW.*240 kWh.*100 kW.*30 kW.*580 kWh.*20 kWh/);
  });
});

describe("Blackout evidence for the learner model", () => {
  const assessment = (id: string) => content.assessments.find((a) => a.id === id)!;
  const intervention = (id: string) => content.interventions.find((i) => i.id === id)!;
  const byId = (obs: Observation[]) => Object.fromEntries(obs.map((o) => [o.id, o]));
  const predict = (value: number) => ({ type: "predict", metric: "servedKwh", value });
  const runOf = (sc: Scenario, plan: readonly unknown[], prediction?: number) =>
    runObservations(content, sc, play(sc, [...plan, ...(prediction === undefined ? [] : [predict(prediction)]), RUN]), `${sc.id}#1`, { seq: 0 });
  const prefs = { renderer: "structured" as const };

  it("an unfinished run is not evidence", () => {
    expect(runObservations(content, S, play(S, PLANS.blackout.sound), "blackout#1", { seq: 0 })).toEqual([]);
    expect(runObservations(content, S, play(S, [...PLANS.blackout.sound, STEP]), "blackout#1", { seq: 0 })).toEqual([]);
  });
  it("the sound plan counts for tracing, the energy budget and the balance; the prediction is one more response", () => {
    const obs = byId(runObservations(content, S, play(S, [...PLANS.blackout.sound, predict(420), RUN]), "blackout#1", { seq: 10 }));
    expect(Object.keys(obs)).toEqual(["blackout#1/signal/blackout.reroute", "blackout#1/signal/blackout.dispatch", "blackout#1/signal/blackout.balance", "blackout#1/prediction/servedKwh"]);
    expect(obs["blackout#1/signal/blackout.reroute"]).toMatchObject({ source: "gameplay-signal", outcome: "root-cause", conceptIds: ["c.dependency-trace"], correct: true, seq: 10 });
    expect(obs["blackout#1/signal/blackout.dispatch"]).toMatchObject({ outcome: "sustained", conceptIds: ["c.power-energy", "c.energy-budget"], correct: true, seq: 11 });
    expect(obs["blackout#1/signal/blackout.balance"]).toMatchObject({ outcome: "matched", conceptIds: ["c.supply-demand-balance"], correct: true, seq: 12 });
    expect(obs["blackout#1/prediction/servedKwh"]).toMatchObject({ source: "prediction", correct: true, signalId: "blackout.prediction", outcome: "accurate", conceptIds: ["c.power-energy", "c.energy-budget"], seq: 13 });
    expect(Object.values(obs).every((o) => o.scenarioId === "blackout" && o.refId === "blackout" && !o.independent && !o.assisted)).toBe(true);
  });
  it("each misconception plan counts against its own concept, and ambiguous outcomes carry no mastery evidence", () => {
    const energy = byId(runOf(S, PLANS.blackout.energyIsPower));
    expect(energy["blackout#1/signal/blackout.dispatch"]).toMatchObject({ outcome: "outruns-store", conceptIds: ["c.power-energy", "c.energy-budget"], correct: false });
    expect(energy["blackout#1/signal/blackout.reroute"]).toMatchObject({ outcome: "root-cause", correct: true });
    expect(energy["blackout#1/signal/blackout.balance"]).toMatchObject({ outcome: "excess", conceptIds: [] });
    expect(energy["blackout#1/signal/blackout.balance"]).not.toHaveProperty("correct");
    expect(byId(runOf(S, PLANS.blackout.symptomIsCause))["blackout#1/signal/blackout.reroute"]).toMatchObject({ outcome: "symptom", conceptIds: ["c.dependency-trace"], correct: false });
    const more = byId(runOf(S, PLANS.blackout.moreGeneration));
    expect(more["blackout#1/signal/blackout.reroute"]).toMatchObject({ outcome: "none", conceptIds: [] });
    expect(more["blackout#1/signal/blackout.reroute"]).not.toHaveProperty("correct");
    // Doing nothing is ambiguous on all three signals: it moves the hypotheses and no mastery estimate.
    const idle = learnerFromLog(content, runOf(S, []));
    expect(idle.mastery).toEqual({});
    expect(idle.hypotheses.blackout!.evidence.map((e) => `${e.signalId}:${e.outcome}`)).toEqual(["blackout.reroute:none", "blackout.dispatch:unused", "blackout.balance:excess"]);
  });
  it("the retry is independent evidence unless a hint was used", () => {
    const done = play(R, [...PLANS["blackout-retry"].sound, predict(600), RUN]);
    const plain = runObservations(content, R, done, "blackout-retry#1", { seq: 0 });
    expect(plain).toHaveLength(4);
    expect(plain.every((o) => o.independent && !o.assisted && o.scenarioId === "blackout-retry")).toBe(true);
    expect(plain.map((o) => o.correct)).toEqual([true, true, true, true]);
    const hinted = runObservations(content, R, done, "blackout-retry#1", { seq: 0, assisted: true });
    expect(hinted.every((o) => !o.independent && o.assisted)).toBe(true);
  });
  it("submitting the same run twice changes nothing", () => {
    const obs = runOf(S, PLANS.blackout.energyIsPower, 540);
    const once = learnerFromLog(content, obs);
    expect(obs.reduce((s, o) => applyObservation(content, s, o), once)).toBe(once);
    expect(once.mastery["c.energy-budget"]).toMatchObject({ n: 2, nCorrect: 0 }); // the dispatch and the prediction
    expect(once.mastery["c.dependency-trace"]).toMatchObject({ n: 1, nCorrect: 1 });
    expect(once.mastery["c.energy-budget"]!.p).toBeLessThan(content.concepts.find((c) => c.id === "c.energy-budget")!.bkt.prior);
    expect(once.hypotheses.blackout!.evidence.map((e) => e.signalId)).toEqual(["blackout.reroute", "blackout.dispatch", "blackout.balance", "blackout.prediction"]);
  });
  it("matches the hand calculation for the link on the symptom line (0.7758)", () => {
    // Prior x reroute:symptom x dispatch:sustained x balance:excess, unnormalised:
    // sound .25*.04*.70*.13 = .00091, energy-power .16*.10*.08*.40 = .000512, symptom .16*.70*.35*.70 = .02744,
    // more-generation .14*.10*.15*.86 = .001806, unclear .11*.20*.15*.50 = .00165, friction .08*.15*.15*.55 = .00099,
    // uncertain .10*.25*.25*.33 = .0020625. Sum .0353705.
    const post = learnerFromLog(content, runOf(S, PLANS.blackout.symptomIsCause)).hypotheses.blackout!.posterior;
    expect(sum(Object.values(post))).toBeCloseTo(1, 12);
    expect(post["h.symptom"]).toBeCloseTo(0.02744 / 0.0353705, 9);
    expect(post["h.sound"]).toBeCloseTo(0.00091 / 0.0353705, 9);
    expect(post["h.more-generation"]).toBeCloseTo(0.001806 / 0.0353705, 9);
  });
  it("leads contrasting runs to different diagnoses and to an intervention that addresses each", () => {
    const direct = (plan: readonly unknown[], prediction?: number) => rankInterventions(content, learnerFromLog(content, runOf(S, plan, prediction)), S, prefs);
    const sound = direct(PLANS.blackout.sound, 420);
    expect(sound.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.sound" } });
    expect(sound.diagnosis.leading!.p).toBeGreaterThan(0.9);
    expect(sound).toMatchObject({ proceed: true, recommended: null });

    // 90 predicted for 330 delivered: a power figure given as the energy.
    const energy = direct(PLANS.blackout.energyIsPower, 90);
    expect(energy.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.energy-power" } });
    const symptom = direct(PLANS.blackout.symptomIsCause, 420);
    expect(symptom.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.symptom" } });
    const more = direct(PLANS.blackout.moreGeneration, 540);
    expect(more.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.more-generation" } });
    for (const r of [energy, symptom, more]) {
      expect(r.proceed).toBe(false);
      expect(intervention(r.recommended!).hypothesisIds, `${r.diagnosis.leading!.id} -> ${r.recommended}`).toContain(r.diagnosis.leading!.id);
    }
    // The same on the retry's numbers: the diagnosis follows the reasoning, not the scenario.
    const again = rankInterventions(content, learnerFromLog(content, runOf(R, PLANS["blackout-retry"].symptomIsCause)), R, prefs);
    expect(again.diagnosis.leading!.id).toBe("h.symptom");
  });
  it("abstains when the plan was left untouched or the evidence is thin", () => {
    const idle = rankInterventions(content, learnerFromLog(content, runOf(S, [])), S, prefs);
    expect(idle.diagnosis.abstain).toBe(true);
    expect(idle.diagnosis.leading!.p).toBeLessThan(S.diagnostics.abstainBelow);
    expect(idle.proceed).toBe(false);
    const one = rankInterventions(content, applyObservation(content, emptyLearner(), runOf(S, PLANS.blackout.symptomIsCause)[0]!), S, prefs);
    expect(one.diagnosis).toMatchObject({ abstain: true, reason: "Fewer than two pieces of diagnostic evidence so far." });
  });
  it("a probe reports its diagnostic outcome, moves the hypotheses and marks its intervention as done", () => {
    const start = learnerFromLog(content, runOf(S, PLANS.blackout.energyIsPower, 540));
    const before = start.hypotheses.blackout!.posterior["h.energy-power"]!;
    const { observation } = answerObservation(assessment("a.blackout.store-probe"), "left-60", { seq: 9, scenarioId: "blackout" });
    expect(observation).toMatchObject({ id: "answer/a.blackout.store-probe", signalId: "probe.store", outcome: "power-as-energy", correct: false, independent: false, conceptIds: ["c.energy-budget"] });
    const after = applyObservation(content, start, observation);
    expect(after.hypotheses.blackout!.posterior["h.energy-power"]!).toBeGreaterThan(before);
    expect(after.hypotheses.blackout!.probesUsed).toBe(1);
    expect(after.exposures["probe.store-hours"]).toBe(1);
    expect(rankInterventions(content, after, S, prefs).ranked.find((r) => r.interventionId === "probe.store-hours")).toMatchObject({ eligible: false, excludedReason: "already completed" });
    // The right answer moves it the other way.
    const right = applyObservation(content, start, answerObservation(assessment("a.blackout.store-probe"), "left-30", { seq: 9, scenarioId: "blackout" }).observation);
    expect(right.hypotheses.blackout!.posterior["h.energy-power"]!).toBeLessThan(before);
  });
  it("a lab counts the prediction made before its result", () => {
    const lab = intervention("lab.dependency-trace");
    expect(labObservation(lab, "at-the-symptom", { seq: 0, scenarioId: "blackout" })).toMatchObject({
      id: "lab/lab.dependency-trace", source: "lab", correct: false, signalId: "lab.trace", outcome: "at-the-symptom", conceptIds: ["c.dependency-trace"],
    });
    expect(labObservation(lab, "first-dark-link", { seq: 0, scenarioId: "blackout" })).toMatchObject({ correct: true });
    expect(labObservation(intervention("lab.power-energy"), "same-number", { seq: 0, scenarioId: "blackout" })).toMatchObject({ correct: false, signalId: "lab.energy", outcome: "same-number" });
    expect(labObservation(intervention("lab.bottleneck"), "smallest", { seq: 0, scenarioId: "blackout" })).toMatchObject({ correct: true, signalId: "lab.path-limit", conceptIds: ["c.bottleneck", "c.connectivity"] });
    expect(labObservation(lab, "nonsense", { seq: 0 })).toBeNull();
    expect(labObservation(intervention("clarify.blackout-controls"), "easier", { seq: 0 })).toBeNull();
  });
  it("a self-report informs the hypotheses, never mastery; a hint makes an answer assisted", () => {
    const obs = selfReportObservation("clarify.blackout-controls", "self.blackout-controls", "easier", { seq: 0, scenarioId: "blackout" });
    const learner = applyObservation(content, emptyLearner(), obs);
    expect(learner.mastery).toEqual({});
    expect(learner.hypotheses.blackout!.evidence).toHaveLength(1);
    expect(learner.hypotheses.blackout!.posterior["h.friction"]!).toBeGreaterThan(S.diagnostics.hypotheses.find((h) => h.id === "h.friction")!.prior);
    expect(learner.exposures["clarify.blackout-controls"]).toBe(1);
    const clarity = applyObservation(content, emptyLearner(), selfReportObservation("blackout", "self.clarity", "instructions-unclear", { seq: 0, scenarioId: "blackout" }));
    // Hand check: .11*.7 = .077 against a total of .025 + .024 + .024 + .021 + .077 + .008 + .025 = .204.
    expect(clarity.hypotheses.blackout!.posterior["h.unclear"]!).toBeCloseTo(0.077 / 0.204, 9);
    const hinted = answerObservation(assessment("a.blackout.transfer-water-rate"), 150, { seq: 0, assisted: true });
    expect(hinted.observation).toMatchObject({ correct: true, assisted: true, independent: false, conceptIds: ["c.energy-budget", "c.bottleneck"] });
    const plain = answerObservation(assessment("a.blackout.transfer-water-trace"), "spring", { seq: 0 });
    expect(plain.observation).toMatchObject({ correct: false, assisted: false, independent: true });
  });
});
