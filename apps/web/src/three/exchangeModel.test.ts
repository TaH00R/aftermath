import { moduleFor, mulberry32, replay, type ExchangeState } from "@aftermath/simulation";
import { describe, expect, it } from "vitest";
import { scenarioById } from "../content.js";
import { describeScene } from "./crisisModel.js";
import { CELL_CREDITS, CRATE_ITEMS, shopView } from "./exchangeModel.js";

describe.each(["exchange", "exchange-retry"].map(scenarioById))("the Exchange scene: $id", (scenario) => {
  const at = (actions: unknown[]): ExchangeState => replay(moduleFor(scenario), scenario, actions).state as ExchangeState;
  const start = at([]);
  const randomPlan = (rand: () => number): unknown[] => [
    ...start.goods.map((g) => ({ type: "produce", goodId: g.id, units: Math.floor((rand() * start.budget.initial) / start.goods.length / g.unitCost) })),
    { type: "reprice", percent: Math.floor(rand() * 140) - 40 },
  ];

  it("shows no outcome while planning: a price change shows nowhere, and an order only as crates on the way and money spent", () => {
    const rand = mulberry32(3);
    const nothing = shopView(scenario, start);
    for (let i = 0; i < 200; i++) {
      const s = at(randomPlan(rand));
      const v = shopView(scenario, s);
      expect(v.goods.map((g) => ({ ...g, coming: 0 }))).toEqual(nothing.goods.map((g) => ({ ...g, coming: 0 })));
      expect(shopView(scenario, { ...s, market: { ...s.market, changePct: 0 } })).toEqual(v);
      expect(describeScene(scenario, s, null)).not.toMatch(/Sold:|price now|a day at this price|takings so far/);
    }
  });

  it("draws the state's own numbers on every day", () => {
    const rand = mulberry32(8);
    for (let i = 0; i < 60; i++) {
      const plan = randomPlan(rand);
      for (let days = 1; days <= start.maxTicks; days++) {
        const s = at([...plan, ...Array.from({ length: days }, () => ({ type: "step" }))]);
        const v = shopView(scenario, s);
        v.goods.forEach((g, k) => {
          const good = s.goods[k]!;
          expect([g.shelf, g.coming, g.sold, g.unmet].map((x) => Math.round(x * CRATE_ITEMS))).toEqual([good.shelf, good.pending, good.sold, good.unmet]);
        });
        if (!v.cash.clipped) expect(v.cash.now * CELL_CREDITS).toBeCloseTo(s.budget.cash, 9);
      }
    }
  });
});
