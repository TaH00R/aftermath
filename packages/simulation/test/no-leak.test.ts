import { describe, expect, it } from "vitest";
import type { BlackoutState } from "../src/blackout.js";
import { transition } from "../src/engine.js";
import type { ExchangeState } from "../src/exchange.js";
import type { HarvestState } from "../src/harvest.js";
import { moduleFor } from "../src/registry.js";
import type { BaseState } from "../src/types.js";
import { content } from "./helpers.js";

// The rule every district shares: while planning, a description states the givens and the choices, never what
// the plan leads to. So one change to the plan changes only the object it names and the plan's totals.
const TOTALS = new Set(["reservoir", "store", "budget", "market", "link"]);

const ACTIONS: Record<string, (s: BaseState) => object[]> = {
  harvest: (s) => (s as HarvestState).fields.flatMap((f) => [10, 100].map((liters) => ({ type: "allocate", fieldId: f.id, liters }))),
  exchange: (s) => [...(s as ExchangeState).goods.map((g) => ({ type: "produce", goodId: g.id, units: 1 })), { type: "reprice", percent: 10 }],
  blackout: (s) => {
    const b = s as BlackoutState;
    return [
      ...b.generators.map((g) => ({ type: "dispatch", generatorId: g.id, kw: g.dispatchKw > 0 ? 0 : g.capacityKw })),
      ...b.lines.map((l) => ({ type: l.closed ? "openLine" : "closeLine", lineId: l.id })),
      ...b.lines.map((l) => ({ type: "bridge", lineId: l.id })),
      ...b.loads.map((l) => ({ type: l.on ? "shed" : "serve", loadId: l.id })),
    ];
  },
};

describe("no description shows the outcome while planning", () => {
  for (const scenario of content.scenarios) {
    it(`${scenario.id}: one change to the plan changes only what it names and the totals`, () => {
      const mod = moduleFor(scenario);
      const start = mod.init(scenario);
      const view = (s: BaseState) => Object.fromEntries(mod.entities(s, scenario).map((e) => [e.id, { kind: e.kind, text: `${e.statusText} ${e.summary}` }]));
      const before = view(start);
      let accepted = 0;
      for (const action of ACTIONS[scenario.kind]!(start)) {
        const r = transition(mod, scenario, start, action);
        if (!r.ok) continue;
        accepted++;
        const named = new Set(Object.values(action).map(String));
        const after = view(r.state);
        const changed = Object.keys(after).filter((id) => after[id]!.text !== before[id]?.text && !named.has(id) && !TOTALS.has(after[id]!.kind));
        expect(changed, JSON.stringify(action)).toEqual([]);
      }
      expect(accepted).toBeGreaterThan(1);
    });
  }
});
