import { moduleFor, mulberry32, replay, type HarvestState } from "@aftermath/simulation";
import { describe, expect, it } from "vitest";
import { scenarioById } from "../content.js";
import { describeScene, harvestView, type HarvestView } from "./crisisModel.js";

const scenario = scenarioById("harvest");
type Plan = { water: number[]; compost: number[] };
const at = (plan: Plan, steps: number): HarvestState =>
  replay(moduleFor(scenario), scenario, [
    ...["A", "B", "C"].flatMap((fieldId, i) => [{ type: "allocate", fieldId, liters: plan.water[i]! }, { type: "compost", fieldId, units: plan.compost[i]! }]),
    ...Array.from({ length: steps }, () => ({ type: "step" })),
  ]).state as HarvestState;
const EQUAL: Plan = { water: [333, 333, 334], compost: [5, 5, 5] };
const NEED: Plan = { water: [200, 300, 500], compost: [0, 15, 0] };

/** What a view says about the outcome, as opposed to the givens and the plan. */
const outcome = (v: HarvestView) => ({
  crates: v.dock.crates,
  fields: v.fields.map((f) => ({ wetX: f.wetX, spill: f.spill, spillClipped: f.spillClipped, plants: f.plants, vigour: f.vigour, flow: f.flow, status: f.status, limiting: f.limiting, runoff: f.runoff })),
});

describe("the scene while planning", () => {
  it("shows no outcome: 200 random plans look like no plan at all, apart from the plan itself", () => {
    const rand = mulberry32(5);
    const nothing = outcome(harvestView(scenario, at({ water: [0, 0, 0], compost: [0, 0, 0] }, 0)));
    for (let i = 0; i < 200; i++) {
      const water = [0, 1, 2].map(() => Math.floor(rand() * 334));
      const compost = [0, 1, 2].map(() => Math.floor(rand() * 6));
      expect(outcome(harvestView(scenario, at({ water, compost }, 0)))).toEqual(nothing);
    }
  });

  it("says no outcome in words either", () => {
    const words = describeScene(scenario, at(EQUAL, 0), null);
    expect(words).not.toMatch(/held back|ran off|crop at|kg so far/);
    expect(words).toMatch(/it is empty/);
  });
});

describe("equal shares and shares by need", () => {
  it("differ at the start only in the plan", () => {
    const [e, n] = [harvestView(scenario, at(EQUAL, 0)), harvestView(scenario, at(NEED, 0))];
    expect(outcome(e)).toEqual(outcome(n));
    expect(e.fields.map((f) => f.planX)).not.toEqual(n.fields.map((f) => f.planX));
  });

  for (const steps of [5, 10]) {
    it(`after ${steps} steps every difference is the state's own number`, () => {
      for (const plan of [EQUAL, NEED]) {
        const s = at(plan, steps);
        const v = harvestView(scenario, s);
        expect(v.dock.crates * v.dock.unit).toBeCloseTo(s.fields.reduce((a, f) => a + f.progress, 0), 9);
        v.fields.forEach((f, i) => {
          const field = s.fields[i]!;
          expect(f.wetX / v.scale).toBeCloseTo(field.waterUsed, 9);
          expect((f.plants / f.slots) * field.potentialYield).toBeCloseTo(field.progress, 9);
          if (!f.spillClipped) expect(f.spill / v.scale).toBeCloseTo(field.runoff, 9);
        });
      }
      const [e, n] = [harvestView(scenario, at(EQUAL, steps)), harvestView(scenario, at(NEED, steps))];
      expect(n.dock.crates).toBeGreaterThan(e.dock.crates);
      expect(n.fields.every((f) => f.spill === 0)).toBe(true);
      expect(n.fields[2]!.vigour).toBeGreaterThan(e.fields[2]!.vigour!);
    });
  }

  it("at the end the vigour is the harvest over the full harvest", () => {
    const s = at(EQUAL, 10);
    harvestView(scenario, s).fields.forEach((f, i) => expect(f.vigour).toBeCloseTo(s.fields[i]!.progress / s.fields[i]!.potentialYield, 9));
  });
});
