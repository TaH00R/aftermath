import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Observation, Scenario } from "@aftermath/contracts";
import { hashState } from "../src/canonical.js";
import { validateContent } from "../src/content/validate.js";
import { checkpoints, diffStates, evaluateObjectives, fork, predictionSignal, replay, rootBranch, transition } from "../src/engine.js";
import { demandAt, exchange, exchangeSignals, openingPrice, projectSeason, regularPrice, type ExchangeState } from "../src/exchange.js";
import { rankInterventions } from "../src/intelligence/director.js";
import { answerObservation, labObservation, runObservations, selfReportObservation } from "../src/intelligence/evidence.js";
import { applyObservation, checkAnswer, emptyLearner, learnerFromLog } from "../src/intelligence/learner.js";
import { supportedKinds } from "../src/registry.js";
import { mulberry32, randInt } from "../src/rng.js";
import { content, contentErrors, deepFreeze, plan, play, scenario, STAGED_DIR } from "./exchange-helpers.js";

const S = scenario("exchange");
const R = scenario("exchange-retry");
type Plan = [percent: number, bread: number, candles: number, blankets: number];

const run = (sc: Scenario, p: Plan) => play(sc, [...plan(...p), { type: "run" }]);
const failed = (sc: Scenario, s: ExchangeState) => evaluateObjectives(exchange, sc, s).filter((o) => !o.met).map((o) => o.id);
const signalsOf = (s: ExchangeState) => Object.fromEntries(exchangeSignals(s).map((g) => [g.signalId, g.outcome]));
const prices = (s: ExchangeState) => s.goods.map((g) => regularPrice(g, s.market));
const good = (s: ExchangeState, id: string) => s.goods.find((g) => g.id === id)!;

// The plans the tests reason about. Each is [percent change after the opening, loaves, candles, blankets].
const MAIN = {
  soundA: [25, 60, 24, 0], // bread to the edge of its target, then candles, the better use of each credit
  soundB: [25, 70, 18, 0], // every loaf of bread demand first, then candles
  samePercentA: [20, 60, 24, 0], // "a 20% rise undoes a 20% cut"
  samePercentB: [20, 70, 18, 0],
  dearFirst: [25, 60, 2, 6], // money follows the highest selling price
  takingsAsProfit: [25, 60, 0, 0], // takings of 1,510 credits look like the 1,050-credit target, so the plan stops
  keepDiscount: [0, 70, 26, 0], // low prices and full shelves: the most buyers
  overstock: [25, 100, 0, 0], // as if every loaf made will sell
} satisfies Record<string, Plan>;
const RETRY = {
  soundA: [100, 60, 14, 0],
  soundB: [100, 68, 9, 0],
  samePercentA: [50, 60, 14, 0],
  samePercentB: [50, 68, 9, 0],
  dearFirst: [100, 60, 4, 2],
  takingsAsProfit: [100, 60, 0, 0],
  keepDiscount: [0, 68, 16, 0],
  overstock: [100, 83, 0, 0],
} satisfies Record<string, Plan>;

describe("Exchange model: authored numbers", () => {
  it("a 20% cut and a 20% rise do not cancel: 25, 50 and 100 credits come back as 24, 48 and 96", () => {
    const start = exchange.init(S);
    expect(start.goods.map((g) => g.listPrice)).toEqual([25, 50, 100]);
    expect(start.goods.map((g) => openingPrice(g, start.market))).toEqual([20, 40, 80]);
    const same = play(S, [{ type: "reprice", percent: 20 }]);
    expect(prices(same)).toEqual([24, 48, 96]);
    expect(exchange.metrics(same).priceGap).toBe(1 + 2 + 4);
    const undone = play(S, [{ type: "reprice", percent: 25 }]);
    expect(prices(undone)).toEqual([25, 50, 100]);
    expect(exchange.metrics(undone).priceGap).toBe(0);
  });
  it("a 50% cut and a 50% rise do not cancel either: 20, 40 and 120 credits come back as 15, 30 and 90", () => {
    const start = exchange.init(R);
    expect(start.goods.map((g) => openingPrice(g, start.market))).toEqual([10, 20, 60]);
    expect(prices(play(R, [{ type: "reprice", percent: 50 }]))).toEqual([15, 30, 90]);
    expect(prices(play(R, [{ type: "reprice", percent: 100 }]))).toEqual([20, 40, 120]);
  });
  it("exactly one whole percent brings every price back to its list price", () => {
    for (const [sc, only] of [[S, 25], [R, 100]] as const) {
      const start = exchange.init(sc);
      const exact: number[] = [];
      for (let percent = start.market.minChangePct; percent <= start.market.maxChangePct; percent++)
        if (exchange.metrics(play(sc, [{ type: "reprice", percent }])).priceGap === 0) exact.push(percent);
      expect(exact).toEqual([only]);
    }
  });
  it("rounds a percent change to the nearest whole credit, halves up", () => {
    expect(prices(play(S, [{ type: "reprice", percent: 22 }]))).toEqual([24, 49, 98]); // 24.4, 48.8, 97.6
    expect(prices(play(R, [{ type: "reprice", percent: 5 }]))).toEqual([11, 21, 63]); // 10.5 rounds up
    expect(prices(play(R, [{ type: "reprice", percent: -5 }]))).toEqual([10, 19, 57]); // 9.5 rounds up
  });
  it("demand answers price inside its stated bounds", () => {
    const at = (percent: number) => {
      const s = play(S, [{ type: "reprice", percent }]);
      return s.goods.map((g) => demandAt(g, regularPrice(g, s.market)));
    };
    const start = exchange.init(S);
    expect(start.goods.map((g) => demandAt(g, g.listPrice))).toEqual([10, 6, 2]);
    expect(start.goods.map((g) => demandAt(g, openingPrice(g, start.market)))).toEqual([15, 8, 4]); // 5, 10 and 20 credits off
    expect(at(20)).toEqual([11, 6, 2]); // 1 credit off moves bread; 2 and 4 credits off are less than one full step
    expect(at(100)).toEqual([4, 2, 0]); // 40, 80 and 160 credits: every good is at its floor
    expect(at(-50)).toEqual([20, 10, 4]); // 10, 20 and 40 credits: every good is at its cap
  });
  it("sound plan A, day by day: 2,630 credits of takings, 1,500 of cost, 1,130 of profit", () => {
    let s = play(S, plan(...MAIN.soundA));
    expect(exchange.metrics(s)).toMatchObject({ cost: 1500, heldBack: 200, cash: 200, revenue: 0, profit: -1500 });
    const seen: number[][] = [];
    while (s.status !== "complete") {
      s = play(S, [{ type: "step" }], s);
      seen.push([good(s, "bread").sold, good(s, "candles").sold, s.budget.cash]);
    }
    // Bread: 15 a day at 20 credits, then 10 a day at 25 until the 60 loaves are gone.
    // Candles: the 4 on the shelf on day 1, 8 on day 2 at 40 credits, then 6, 6 and the last 4 at 50.
    expect(seen).toEqual([
      [15, 4, 660],
      [30, 12, 1280],
      [40, 18, 1830],
      [50, 24, 2380],
      [60, 28, 2830],
      [60, 28, 2830],
    ]);
    expect(exchange.metrics(s)).toMatchObject({
      revenue: 2630, cost: 1500, profit: 1130, cash: 2830, heldBack: 200, priceGap: 0, stockLeft: 0,
      "good:bread:unmet": 10, "good:candles:unmet": 12, "good:blankets:unmet": 16,
    });
    expect(s.goods.map((g) => g.revenue)).toEqual([1350, 1280, 0]);
    expect(failed(S, s)).toEqual([]);
  });
  it("sound plan B gives up some profit to leave no bread demand unmet (1,080 credits)", () => {
    const s = run(S, MAIN.soundB);
    expect(exchange.metrics(s)).toMatchObject({ revenue: 2580, cost: 1500, profit: 1080, "good:bread:unmet": 0, "good:candles:unmet": 18 });
    expect(failed(S, s)).toEqual([]);
  });
  it("production takes time: an order reaches the shelf on its day, and earlier buyers leave without", () => {
    let s = play(S, plan(25, 60, 24, 2));
    expect(s.goods.map((g) => [g.shelf, g.pending])).toEqual([[0, 60], [4, 24], [0, 2]]);
    s = play(S, [{ type: "step" }], s); // day 1: bread arrives; candles sell the 4 already there
    expect(s.goods.map((g) => [g.shelf, g.pending, g.sold, g.unmet])).toEqual([[45, 0, 15, 0], [0, 24, 4, 4], [0, 2, 0, 4]]);
    s = play(S, [{ type: "step" }], s); // day 2: candles arrive
    expect(s.goods.map((g) => [g.shelf, g.pending, g.sold, g.unmet])).toEqual([[30, 0, 30, 0], [16, 0, 12, 4], [0, 2, 0, 8]]);
    s = play(S, [{ type: "step" }], s); // day 3: blankets arrive and both sell
    expect(good(s, "blankets")).toMatchObject({ shelf: 0, pending: 0, sold: 2, unmet: 8, unmetEarly: 8, revenue: 200 });
    expect(good(s, "candles").unmetEarly).toBe(4);
  });
  it("more takings can mean less profit", () => {
    const discount = run(S, MAIN.keepDiscount);
    const sound = run(S, MAIN.soundB);
    expect(exchange.metrics(discount).revenue).toBe(2600);
    expect(exchange.metrics(sound).revenue).toBe(2580);
    expect(exchange.metrics(discount).profit).toBe(900);
    expect(exchange.metrics(sound).profit).toBe(1080);
  });
  it("stock that does not sell is money that does not come back", () => {
    const s = run(S, MAIN.overstock);
    expect(good(s, "bread")).toMatchObject({ sold: 70, shelf: 30, unmet: 0, revenue: 1600 });
    expect(exchange.metrics(s)).toMatchObject({ revenue: 1760, cost: 1500, profit: 260, stockLeft: 30 });
  });
  it("the retry's hand-checked plans: 560 and 524 credits of profit", () => {
    const a = run(R, RETRY.soundA);
    // Bread: 20 loaves on day 1 at 10 credits (2 credits under cost), then 12, 12, 12 and the last 4 at 20 credits.
    expect(good(a, "bread")).toMatchObject({ sold: 60, unmet: 8, revenue: 1000 });
    expect(good(a, "candles")).toMatchObject({ sold: 14, unmet: 14, unmetEarly: 8, revenue: 560 });
    expect(exchange.metrics(a)).toMatchObject({ revenue: 1560, cost: 1000, profit: 560, heldBack: 150 });
    expect(exchange.metrics(run(R, RETRY.soundB))).toMatchObject({ revenue: 1520, cost: 996, profit: 524, heldBack: 154, "good:bread:unmet": 0 });
  });
});
