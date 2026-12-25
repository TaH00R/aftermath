// What the Exchange scene draws, as plain numbers, and the same thing in words. No three.js here.
// While planning it holds the givens and the plan: never the later price, a sale, or what buyers will want.
import type { Scenario } from "@aftermath/contracts";
import { demandAt, openingPrice, priceOn, spent, takings, type ExchangeState } from "@aftermath/simulation";

/** Items for one crate, and credits for one cell of the cash rack. One scale for every good. */
export const CRATE_ITEMS = 5;
export const CELL_CREDITS = 100;

export interface ShopView {
  goods: {
    id: string;
    list: number;
    cost: number;
    /** The price today; the opening price until the market opens. */
    price: number;
    /** Items, in crates of five. */
    shelf: number;
    coming: number;
    /** Days until the order arrives. */
    away: number;
    sold: number;
    unmet: number;
  }[];
  open: boolean;
  /** Cells on the cash rack: in the box now, the start, the reserve, and the cash at which the profit goal is met. */
  cash: { now: number; start: number; reserve: number; goal: number | null; slots: number; clipped: boolean };
}

const goalOf = (scenario: Scenario): number | null => scenario.objectives.find((o) => o.metric === "profit")?.value ?? null;

export function shopView(scenario: Scenario, s: ExchangeState): ShopView {
  const { budget, market } = s;
  const goal = goalOf(scenario);
  const top = budget.initial + (goal ?? 0) * 1.3;
  const slots = Math.ceil(top / CELL_CREDITS);
  const ran = s.status !== "planning";
  return {
    open: ran,
    goods: s.goods.map((g) => ({
      id: g.id, list: g.listPrice, cost: g.unitCost,
      price: ran ? priceOn(g, market, Math.max(1, s.tick)) : openingPrice(g, market),
      shelf: g.shelf / CRATE_ITEMS, coming: g.pending / CRATE_ITEMS, away: Math.max(0, g.leadDays - s.tick),
      sold: g.sold / CRATE_ITEMS, unmet: g.unmet / CRATE_ITEMS,
    })),
    cash: {
      now: Math.min(slots, budget.cash / CELL_CREDITS), start: budget.initial / CELL_CREDITS, reserve: budget.reserve / CELL_CREDITS,
      goal: goal === null ? null : (budget.initial + goal) / CELL_CREDITS, slots, clipped: budget.cash / CELL_CREDITS > slots,
    },
  };
}

export function describeShop(scenario: Scenario, s: ExchangeState): string {
  const { budget, market } = s;
  const ran = s.status !== "planning";
  const day = Math.max(1, s.tick);
  const lines = [
    `${scenario.title}, ${!ran ? "before the market opens" : s.status === "complete" ? "after the last day" : `after day ${s.tick} of ${s.maxTicks}`}.`,
    `An open market hall with one stall for each good. One crate stands for ${CRATE_ITEMS} items.`,
  ];
  for (const g of s.goods) {
    const price = ran ? priceOn(g, market, day) : openingPrice(g, market);
    lines.push(
      `${g.name}: on the price post one ${g.unit} costs ${g.unitCost} credits to make, the list price is ${g.listPrice}, and the ${ran ? "price now" : "opening price"} is ${price}. ` +
        `On the shelf: ${g.shelf}.${g.pending > 0 ? ` On the way, at the shelf on day ${g.leadDays + 1}: ${g.pending}.` : ""}` +
        (ran ? ` Sold: ${g.sold}. Wanted and not sold: ${g.unmet}. Buyers ${s.status === "complete" ? "wanted" : "want"} ${demandAt(g, price)} a day at this price.` : ""),
    );
  }
  const goal = goalOf(scenario);
  lines.push(
    `On the cash rack in front, one cell stands for ${CELL_CREDITS} credits: ${budget.cash} credits in the box. Posts mark the reserve of ${budget.reserve}, the starting budget of ${budget.initial}${goal === null ? "" : ` and ${budget.initial + goal}, where the profit goal is met`}.`,
    ran ? `Production cost ${spent(s)} credits and takings so far are ${takings(s)}.` : `${spent(s)} credits are committed to production. Nothing has been sold yet.`,
    "Rocks, rubble and dead trees around the hall are scenery.",
  );
  return lines.join(" ");
}
