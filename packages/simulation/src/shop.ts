// What readings say about a good in Exchange, and where money and goods flow. Like grid.ts it uses the cited readings
// and the givens of the scenario (days, starting stock), and nothing the season has decided.
import type { CauseTest, Scenario } from "@aftermath/contracts";
import { numbers, type CheckResult, type Flow, type Measured } from "./claims.js";
import { initExchange } from "./exchange.js";

type ShopTest = Extract<CauseTest["type"], "too-few" | "late" | "price-high" | "no-gain">;
export const isShopTest = (type: CauseTest["type"]): type is ShopTest => type === "too-few" || type === "late" || type === "price-high" || type === "no-gain";

const unknown = (missing: string[]): CheckResult => ({ holds: null, finding: null, missing });

export function checkShop(test: ShopTest, goodId: string, cited: readonly Measured[], scenario: Scenario): CheckResult {
  const s = initExchange(scenario);
  const good = s.goods.find((g) => g.id === goodId);
  if (!good) return unknown([]);
  const read = (label: string, id = goodId): number[] | undefined => {
    const r = [...cited].reverse().find((x) => x.objectId === id && x.label === label);
    return r && numbers(r.value);
  };
  const need = (...labels: string[]): string[] => labels.filter((l) => read(l) === undefined);
  const { openingDays } = s.market;
  /** What buyers want over some days, from the reading "15 at the opening price, 10 at the list price". */
  const wanted = (from: number, to: number): number => {
    const [first, later] = read("Wanted each day")!;
    let sum = 0;
    for (let day = from; day <= to; day++) sum += day <= openingDays ? first! : later!;
    return sum;
  };

  if (test === "too-few") {
    const missing = need("Order", "Wanted each day");
    if (missing.length) return unknown(missing);
    const early = wanted(1, good.leadDays);
    const have = read("Order")![0]! + Math.max(0, good.initialStock - early);
    const want = wanted(good.leadDays + 1, s.maxTicks);
    return { holds: have < want, finding: `From day ${good.leadDays + 1} there are ${have} ${good.units} to sell, and at the demand you read buyers want ${want} by day ${s.maxTicks}.`, missing };
  }

  if (test === "late") {
    const missing = need("On the shelf from", "Wanted each day");
    if (missing.length) return unknown(missing);
    const day = read("On the shelf from")![0]!;
    if (day <= 1) return { holds: false, finding: "An order is on the shelf from day 1, when the market opens.", missing };
    const early = wanted(1, day - 1);
    return { holds: early > good.initialStock, finding: `An order is on the shelf from day ${day}. Before that buyers want ${early}, and ${good.initialStock} ${good.initialStock === 1 ? "is" : "are"} there from the start.`, missing };
  }

  if (test === "price-high") {
    const missing = need("List price");
    if (read("Price after the opening") === undefined) missing.push("Price after the opening, which can be read once the market has opened");
    if (missing.length) return unknown(missing);
    const [price, list] = [read("Price after the opening")![0]!, read("List price")![0]!];
    return { holds: price > list, finding: `After the opening it costs ${price} credits, and its list price is ${list}, so it is ${price > list ? "dearer than" : price < list ? "cheaper than" : "at"} list price.`, missing };
  }

  // no-gain: sold at or below cost, or gaining less for every credit spent than the other goods that were read.
  const cost = read("Cost to make")?.[0];
  if (cost === undefined) return unknown(need("Cost to make"));
  const prices = (["Opening price", "Price after the opening", "List price"] as const).flatMap((label) => (read(label) ? [{ label, value: read(label)![0]! }] : []));
  const low = prices.find((p) => p.value <= cost);
  if (low) return { holds: true, finding: `${low.label} is ${low.value} credits, and one ${good.unit} costs ${cost} to make, so ${low.value < cost ? "each sale loses money" : "a sale gains nothing"}.`, missing: [] };
  const list = read("List price")?.[0];
  const others = s.goods.flatMap((g) => {
    const [p, c] = [read("List price", g.id)?.[0], read("Cost to make", g.id)?.[0]];
    return g.id !== goodId && p !== undefined && c !== undefined ? [{ name: g.name, gain: p - c, cost: c }] : [];
  });
  if (list === undefined || others.length === 0) return unknown([...(list === undefined ? ["List price"] : []), ...(others.length === 0 ? ["List price and Cost to make of another good"] : [])]);
  const gain = list - cost;
  return {
    holds: others.every((o) => gain * o.cost < o.gain * cost),
    finding: `At list price it gains ${gain} credits on a cost of ${cost}; ${others.map((o) => `${o.name} gains ${o.gain} on ${o.cost}`).join(", and ")}.`,
    missing: [],
  };
}

/** Money into goods, goods to buyers, and takings back into the cash box, as far as the readings give them. */
export function shopFlows(scenario: Scenario, planning: boolean, known: (objectId: string, label: string) => string | null): Flow[] {
  const { goods } = initExchange(scenario);
  const later = (own: string | null, name: string): string => (own !== null ? `Read at ${name}.` : planning ? "The market has not opened yet." : `Read ${name} to know.`);
  const sold = goods.map((g) => known(g.id, "Sold"));
  const takings = known("market", "Takings");
  const all = takings === null && sold.every((v) => v !== null);
  return [
    ...goods.map((g): Flow => {
      const own = known(g.id, "Order");
      return { id: `cost/${g.id}`, what: "Money to make it", from: "budget", to: g.id, known: own !== null ? "observed" : "uncertain", amount: own === null ? null : `${numbers(own).at(-1)} credits`, basis: own !== null ? `Read at ${g.name}.` : `Read ${g.name} to know.` };
    }),
    ...goods.map((g, i): Flow => ({ id: `sold/${g.id}`, what: "Sales", from: g.id, to: "market", known: sold[i] !== null ? "observed" : "uncertain", amount: sold[i]!, basis: later(sold[i]!, g.name) })),
    {
      id: "takings", what: "Takings", from: "market", to: "budget",
      known: takings !== null ? "observed" : all ? "inferred" : "uncertain",
      amount: takings ?? (all ? `${sold.reduce((a, v) => a + numbers(v!).at(-1)!, 0)} credits` : null),
      basis: all ? "Worked out: the sales of every good added up." : later(takings, "Market"),
    },
  ];
}
