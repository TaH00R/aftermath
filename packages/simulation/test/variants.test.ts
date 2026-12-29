import { readFileSync } from "node:fs";
import type { Scenario } from "@aftermath/contracts";
import { describe, expect, it } from "vitest";
import { canonicalJson, evaluateObjectives, isPractice, makeVariant, moduleFor, playPlan, RELEASED_SEEDS } from "../src/index.js";

const first = (file: string): Scenario => (JSON.parse(readFileSync(new URL(`../../../content/scenarios/${file}.json`, import.meta.url), "utf8")) as Scenario[])[0]!;
const seeds = Array.from({ length: RELEASED_SEEDS }, (_, i) => i + 1);

describe.each([["harvest"], ["foundry"], ["exchange"]])("practice crises of %s", (file) => {
  const base = first(file);
  const made = seeds.map((seed) => makeVariant(base, seed));
  const mod = moduleFor(base);
  const wins = (scenario: Scenario, plan: Parameters<typeof playPlan>[1]): boolean => {
    const end = playPlan(scenario, plan);
    return end !== null && mod.invariants(end, scenario).length === 0 && evaluateObjectives(mod, scenario, end).every((o) => o.met);
  };
  it("are all solvable", () => {
    for (const v of made) expect(wins(v.scenario, v.witness), v.scenario.id).toBe(true);
  });
  it("are not solved by an empty plan", () => {
    for (const v of made) expect(wins(v.scenario, []), v.scenario.id).toBe(false);
  });
  it("are the same every time for the same seed", () => {
    for (const seed of [1, 7, RELEASED_SEEDS]) expect(JSON.stringify(makeVariant(base, seed).scenario)).toBe(JSON.stringify(made[seed - 1]!.scenario));
  });
  it("start differently from each other and from the crisis itself", () => {
    const starts = new Set([base, ...made.map((v) => v.scenario)].map((s) => canonicalJson({ i: s.initialState, r: s.rules })));
    expect(starts.size).toBeGreaterThan(RELEASED_SEEDS * 0.9);
  });
  it("cannot all be won with one memorised plan", () => {
    for (const v of made.slice(0, 6)) expect(made.every((o) => wins(o.scenario, v.witness))).toBe(false);
  });
  it("say their own numbers", () => {
    for (const { scenario } of made) {
      expect(isPractice(scenario.id)).toBe(true);
      for (const o of scenario.objectives) if (/\d/.test(o.description) && o.value > 0) expect(o.description.replace(/,/g, "")).toContain(String(o.value));
    }
  });
});
