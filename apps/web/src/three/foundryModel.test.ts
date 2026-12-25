import { moduleFor, mulberry32, replay, type BlackoutState } from "@aftermath/simulation";
import { describe, expect, it } from "vitest";
import { scenarioById } from "../content.js";
import { describeScene } from "./crisisModel.js";
import { gridView, type GridView } from "./foundryModel.js";
import { layoutGrid } from "./foundrySite.js";

const nights = ["blackout", "blackout-retry"].map(scenarioById);
const at = (scenario: (typeof nights)[number], actions: unknown[]): BlackoutState => replay(moduleFor(scenario), scenario, actions).state as BlackoutState;

/** What a view says about the outcome, as opposed to the givens and the plan. */
const outcome = (v: GridView) => ({
  cells: v.meter.cells,
  generators: v.generators.map((g) => [g.output, g.store]),
  yards: v.yards,
  lines: v.lines.map((l) => [l.own, l.link]),
  lit: v.loads.map((l) => l.lit),
});

describe.each(nights)("the Foundry scene: $id", (scenario) => {
  const start = at(scenario, []);
  const randomPlan = (rand: () => number): unknown[] => [
    ...start.generators.map((g) => ({ type: "dispatch", generatorId: g.id, kw: Math.floor(rand() * (g.capacityKw + 1)) })),
    ...start.lines.map((l) => ({ type: rand() < 0.5 ? "openLine" : "closeLine", lineId: l.id })),
    ...start.loads.map((l) => ({ type: rand() < 0.5 ? "serve" : "shed", loadId: l.id })),
    { type: "bridge", lineId: start.lines[Math.floor(rand() * start.lines.length)]!.id },
  ];

  it("shows no outcome while planning: 200 random plans differ only in the plan, in the picture and in words", () => {
    const rand = mulberry32(5);
    const nothing = outcome(gridView(scenario, start));
    for (let i = 0; i < 200; i++) {
      const s = at(scenario, randomPlan(rand));
      expect(outcome(gridView(scenario, s))).toEqual(nothing);
      expect(describeScene(scenario, s, null)).not.toMatch(/, gives |carries|, lit|, dark| is live| is dark|so far/);
    }
  });

  it("draws the state's own numbers after every step", () => {
    const rand = mulberry32(9);
    for (let i = 0; i < 60; i++) {
      const plan = randomPlan(rand);
      for (let steps = 1; steps <= start.maxTicks; steps++) {
        const s = at(scenario, [...plan, ...Array.from({ length: steps }, () => ({ type: "step" }))]);
        const v = gridView(scenario, s);
        expect(v.meter.cells * v.meter.unit).toBeCloseTo(s.loads.reduce((a, l) => a + l.energyKwh, 0), 9);
        expect(v.meter.cells).toBeLessThanOrEqual(v.meter.slots);
        v.lines.forEach((l, k) => {
          expect(l.own + l.link).toBeCloseTo(s.lines[k]!.flowKw, 9);
          expect(l.link).toBeLessThanOrEqual(l.linked ? s.link.capacityKw : 0);
        });
        expect(v.loads.map((l) => l.lit)).toEqual(s.loads.map((l) => l.servedKw > 0));
        expect(v.yards.map((y) => y.lit)).toEqual(s.substations.map((x) => x.live));
      }
    }
  });

  it("gives every object a place of its own, clear of the others", () => {
    const site = layoutGrid(start);
    expect(site.nodes).toHaveLength(start.generators.length + start.substations.length + start.loads.length);
    for (const [i, a] of site.nodes.entries()) for (const b of site.nodes.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} and ${b.id}`).toBeGreaterThan(a.half + b.half + 0.5);
    for (const d of site.ducts) expect(d.length, d.id).toBeGreaterThan(1.5);
  });
});
