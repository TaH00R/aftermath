import { describe, expect, it } from "vitest";
import { canonicalJson, CITY, cityId, cityScenario, evaluateObjectives, hashState, LOWEST_START, nexus, START_BOUNDS, startFrom, transition, type NexusState } from "../src/index.js";

const S = cityScenario(cityId(LOWEST_START, false))!;
const go = (state: NexusState, action: unknown): NexusState => {
  const r = transition(nexus, S, state, action);
  if (!r.ok) throw new Error(r.error.message);
  expect(nexus.invariants(r.state, S)).toEqual([]);
  return r.state;
};
type Plan = readonly (readonly [pump: number, market: number, lines: number])[];
const run = (plan: Plan, scenario = S): NexusState => plan.reduce((s, [pump, market, lines]) => {
  const send = (st: NexusState, a: unknown): NexusState => {
    const r = transition(nexus, scenario, st, a);
    if (!r.ok) throw new Error(r.error.message);
    return r.state;
  };
  return send(send(send(send(send(s, { type: "clear" }), { type: "share", to: "pump", kw: pump }), { type: "share", to: "market", kw: market }), { type: "repairs", lines }), { type: "step" });
}, nexus.init(scenario));
const met = (s: NexusState, scenario = S): string[] => evaluateObjectives(nexus, scenario, s).filter((o) => o.met).map((o) => o.id);

/** Every plan on a 10 kW grid, week by week, keeping one of each state: is there one that meets every goal? */
function solvable(id: string): boolean {
  const scenario = cityScenario(id)!;
  let states = [nexus.init(scenario)];
  for (let week = 0; week < CITY.weeks; week++) {
    const next = new Map<string, NexusState>();
    for (const s of states)
      for (let pump = 0; pump <= Math.min(CITY.pumpMaxKw, s.powerKw - CITY.clinicKw); pump += 10)
        for (let market = 0; market <= Math.min(CITY.marketMaxKw, s.powerKw - CITY.clinicKw - pump); market += 10) {
          const { state } = nexus.tick({ ...s, pumpKw: pump, marketKw: market, lines: 2 }, scenario);
          if (nexus.metrics(state).hungryKg! > 0 || state.waterL < CITY.goalWaterL) continue;
          next.set([state.powerKw, state.waterL, state.foodKg, state.credits, state.growingL].join(), { ...state, tick: week + 1, weeks: state.weeks });
        }
    states = [...next.values()];
  }
  return states.some((s) => evaluateObjectives(nexus, scenario, s).every((o) => o.met));
}

describe("the city as one system", () => {
  it("can be solved from every corner of its starting bounds", () => {
    for (const foodKg of START_BOUNDS.foodKg) for (const powerKw of START_BOUNDS.powerKw) for (const credits of START_BOUNDS.credits) expect(solvable(cityId({ foodKg, powerKw, credits }, false)), `${foodKg} kg, ${powerKw} kW, ${credits} credits`).toBe(true);
  });
  it("is not solved by doing nothing, by pumping only, or by selling only", () => {
    const six = (w: Plan[number]): Plan => Array.from({ length: 6 }, () => w);
    expect(met(run(six([0, 0, 0])))).toEqual(["o.water"]);
    expect(met(run(six([30, 0, 2])))).not.toContain("o.grid");
    expect(met(run(six([0, 30, 2])))).not.toContain("o.fed");
  });
  it("moves one change down the chain, one week at a time, with everything else held", () => {
    const less = run([[10, 10, 0], [10, 10, 0], [10, 10, 0]]);
    const more = run([[20, 10, 0], [10, 10, 0], [10, 10, 0]]);
    expect(more.weeks[0]).toMatchObject({ pumpedL: 200, arrivedKg: 0, soldKg: less.weeks[0]!.soldKg });
    expect(more.weeks[1]!.arrivedKg - less.weeks[1]!.arrivedKg).toBe(200);
    expect(more.weeks[2]!.pumpedL).toBe(less.weeks[2]!.pumpedL);
    expect(more.powerKw).toBe(less.powerKw);
  });
  it("adds a repaired line's power from the next week, never the same one", () => {
    const s = go(go(go(nexus.init(S), { type: "share", to: "market", kw: 30 }), { type: "repairs", lines: 1 }), { type: "step" });
    expect(s.weeks[0]).toMatchObject({ lines: 1, marketKw: 30 });
    expect(s.powerKw).toBe(LOWEST_START.powerKw + CITY.lineKw);
  });
  it("refuses bad input and changes nothing", () => {
    const s = nexus.init(S);
    for (const a of [{ type: "share", to: "pump", kw: 31 }, { type: "share", to: "pump", kw: -1 }, { type: "share", to: "pump", kw: 1.5 }, { type: "share", to: "moon", kw: 1 }, { type: "share", to: "pump", kw: 60 }, { type: "repairs", lines: 3 }, { type: "repairs" }, { type: "nonsense" }]) {
      const r = transition(nexus, S, s, a);
      expect(r.ok, JSON.stringify(a)).toBe(false);
      expect(r.state).toBe(s);
    }
    const over = run(Array.from({ length: 6 }, () => [10, 10, 0] as const));
    expect(transition(nexus, S, over, { type: "share", to: "pump", kw: 1 }).ok).toBe(false);
  });
  it("replays to the same state", () => {
    const plan: Plan = [[20, 10, 1], [30, 0, 1], [20, 10, 2], [10, 20, 2], [30, 10, 0], [0, 20, 2]];
    expect(hashState(run(plan))).toBe(hashState(run(plan)));
    expect(canonicalJson(run(plan))).toBe(canonicalJson(run(plan)));
  });
  it("shows no projection while planning", () => {
    const s = go(nexus.init(S), { type: "share", to: "pump", kw: 30 });
    expect(nexus.entities(s, S).every((e) => e.status === "inactive")).toBe(true);
  });
  it("keeps every start inside its bounds, and refuses an id outside them", () => {
    expect(startFrom({ harvestKg: 0, servedKw: 0, profit: -500 })).toEqual(LOWEST_START);
    expect(startFrom({ harvestKg: 1e6, servedKw: 1e6, profit: 1e6 })).toEqual({ foodKg: 1000, powerKw: 50, credits: 150 });
    expect(startFrom({ harvestKg: 1800, servedKw: 67, profit: 1050 })).toEqual({ foodKg: 900, powerKw: 45, credits: 110 });
    expect(cityScenario("city~5000~40~50")).toBeNull();
    expect(cityScenario("harvest~3")).toBeNull();
  });
});
