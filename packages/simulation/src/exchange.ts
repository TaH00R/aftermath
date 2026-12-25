import type { Scenario } from "@aftermath/contracts";
import { isInt, reject } from "./engine.js";
import type { AnyAction, BaseState, DomainEvent, Entity, GameplaySignal, ScenarioModule } from "./types.js";

/**
 * Exchange: the settlement's market reopens with a budget that cannot pay for everything.
 * A teaching toy (see "What the simulations leave out" in README.md): not a model of a real economy and not financial advice.
 * Whole credits and whole items only.
 *
 *   opening price = list price * (100 - cut) / 100               days 1..openingDays; authored to be exact
 *   later price   = round(opening price * (100 + change) / 100)  nearest whole credit, halves up
 *   wanted a day  = clamp(baseDemand + full steps of priceStep credits below (+) or above (-) list, demandMin, demandMax)
 *   sold = min(shelf, wanted); unmet = wanted - sold; takings = sold * price
 *   profit = takings - cost of everything made (unsold stock counts for nothing)
 *
 * The plan (items to make, the percent change after the opening) is fixed when the market opens.
 * An order is paid in full when placed and reaches the shelf on day leadDays + 1.
 * Conservation: budget + takings = spent + cash; initial stock + made = sold + shelf + on order; wanted = sold + unmet.
 */

export interface Good {
  id: string;
  name: string;
  /** One item and several, e.g. "loaf" and "loaves". */
  unit: string;
  units: string;
  listPrice: number;
  unitCost: number;
  /** Whole days before an order reaches the shelf: 0 means ready for day 1. */
  leadDays: number;
  /** Items wanted a day at the list price. */
  baseDemand: number;
  /** Credits of price change that add or remove one buyer a day. */
  priceStep: number;
  demandMin: number;
  demandMax: number;
  initialStock: number;
  ordered: number;
  pending: number;
  shelf: number;
  sold: number;
  unmet: number;
  /** Part of `unmet` from days before an order could arrive: outside the learner's control. */
  unmetEarly: number;
  revenue: number;
}

export interface Market {
  openingDays: number;
  cutPct: number;
  /** The learner's choice: percent change applied to every opening price after the opening days. */
  changePct: number;
  minChangePct: number;
  maxChangePct: number;
  /** The good the settlement cannot go without, with the unmet demand its objective allows. */
  staple: string | null;
  stapleUnmetMax: number;
}

export interface ExchangeState extends BaseState {
  kind: "exchange";
  budget: { initial: number; reserve: number; cash: number };
  market: Market;
  goods: Good[];
}

interface GoodInit {
  id: string;
  name: string;
  unit: string;
  units: string;
  listPrice: number;
  unitCost: number;
  leadDays: number;
  baseDemand: number;
  priceStep: number;
  demandMin: number;
  demandMax: number;
  stock: number;
}

const LIMIT = 1_000_000;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export const openingPrice = (g: Pick<Good, "listPrice">, m: Pick<Market, "cutPct">) => (g.listPrice * (100 - m.cutPct)) / 100;
export const regularPrice = (g: Pick<Good, "listPrice">, m: Pick<Market, "cutPct" | "changePct">) =>
  Math.floor((openingPrice(g, m) * (100 + m.changePct) + 50) / 100);
export const priceOn = (g: Good, m: Market, day: number) => (day <= m.openingDays ? openingPrice(g, m) : regularPrice(g, m));

/** The toy price response: one buyer a day per full step of price below or above list, inside stated bounds. */
export function demandAt(g: Pick<Good, "listPrice" | "baseDemand" | "priceStep" | "demandMin" | "demandMax">, price: number): number {
  const diff = g.listPrice - price;
  const steps = Math.floor(Math.abs(diff) / g.priceStep) * (diff < 0 ? -1 : 1);
  return Math.min(g.demandMax, Math.max(g.demandMin, g.baseDemand + steps));
}

export const spent = (s: ExchangeState) => sum(s.goods.map((g) => g.ordered * g.unitCost));
export const takings = (s: ExchangeState) => sum(s.goods.map((g) => g.revenue));
export const heldBack = (s: ExchangeState) => s.budget.initial - spent(s);
export const priceGap = (s: ExchangeState) => sum(s.goods.map((g) => Math.abs(regularPrice(g, s.market) - g.listPrice)));

export function initExchange(scenario: Scenario): ExchangeState {
  const init = scenario.initialState as { budget: number; goods: GoodInit[] };
  const whole = (where: string, v: unknown, lo: number, hi: number): number => {
    if (!isInt(v) || v < lo || v > hi) throw new Error(`exchange: ${where} must be a whole number from ${lo} to ${hi}`);
    return v;
  };
  const rule = (k: string, lo: number, hi: number) => whole(`rules.${k}`, scenario.rules[k], lo, hi);
  const days = rule("days", 2, 60);
  const market: Market = {
    openingDays: rule("openingDays", 1, days - 1),
    cutPct: rule("openingCutPct", 1, 90),
    changePct: 0,
    minChangePct: rule("minChangePct", -90, 0),
    maxChangePct: rule("maxChangePct", 0, 1000),
    staple: typeof scenario.rules.staple === "string" ? scenario.rules.staple : null,
    stapleUnmetMax: scenario.rules.staple === undefined ? 0 : rule("stapleUnmetMax", 0, LIMIT),
  };
  const budget = whole("initialState.budget", init.budget, 0, LIMIT * 1000);
  const reserve = rule("reserve", 0, budget);
  if (!Array.isArray(init.goods) || init.goods.length === 0) throw new Error("exchange: initialState.goods must list at least one good");
  const ids = init.goods.map((g) => g.id);
  if (new Set(ids).size !== ids.length || ids.some((id) => id === "budget" || id === "market")) throw new Error("exchange: good ids must be unique and not budget or market");
  if (market.staple !== null && !ids.includes(market.staple)) throw new Error(`exchange: rules.staple ${market.staple} is not a good`);
  const goods = init.goods.map((f): Good => {
    for (const k of ["id", "name", "unit", "units"] as const) if (typeof f[k] !== "string" || f[k] === "") throw new Error(`exchange: a good needs a ${k}`);
    const at = (k: keyof GoodInit, lo: number, hi = LIMIT) => whole(`good ${f.id}.${k}`, f[k], lo, hi);
    const listPrice = at("listPrice", 1);
    const demandMax = at("demandMax", 0);
    const demandMin = at("demandMin", 0, demandMax);
    if ((listPrice * (100 - market.cutPct)) % 100 !== 0) throw new Error(`exchange: good ${f.id} list price must stay a whole number of credits after the ${market.cutPct}% cut`);
    if (regularPrice({ listPrice }, { ...market, changePct: market.minChangePct }) < 1) throw new Error(`exchange: rules.minChangePct would take good ${f.id} below 1 credit`);
    const stock = at("stock", 0);
    return {
      id: f.id, name: f.name, unit: f.unit, units: f.units, listPrice,
      unitCost: at("unitCost", 1),
      // An order must be able to reach the shelf before the season ends.
      leadDays: at("leadDays", 0, days - 1),
      baseDemand: at("baseDemand", demandMin, demandMax),
      priceStep: at("priceStep", 1),
      demandMin, demandMax, initialStock: stock,
      ordered: 0, pending: 0, shelf: stock, sold: 0, unmet: 0, unmetEarly: 0, revenue: 0,
    };
  });
  return {
    kind: "exchange", scenarioId: scenario.id, scenarioVersion: scenario.version, seed: scenario.seed,
    tick: 0, maxTicks: days, status: "planning", paused: false, predictions: [], resolved: [], inspected: [],
    budget: { initial: budget, reserve, cash: budget },
    market,
    goods,
  };
}

// ---------------------------------------------------------------- plain-language helpers

const n = (x: number) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const cr = (x: number) => `${n(x)} ${x === 1 ? "credit" : "credits"}`;
const qty = (x: number, g: Pick<Good, "unit" | "units">) => `${n(x)} ${x === 1 ? g.unit : g.units}`;
const dayList = (from: number, to: number) => (from === to ? `day ${from}` : to === from + 1 ? `days ${from} and ${to}` : `days ${from} to ${to}`);
const changeWords = (pct: number) => (pct > 0 ? `rise by ${pct}%` : pct < 0 ? `fall by ${-pct}%` : "stay as they are");
const gainWords = (x: number) => (x > 0 ? `a gain of ${cr(x)}` : x < 0 ? `a loss of ${cr(-x)}` : "no gain and no loss");
const lower = (g: Good) => g.name.toLowerCase();
const orList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}` : (xs[0] ?? ""));
/** Status is never colour alone: each one has its own symbol, followed by a word. */
const SYMBOL = { ok: "●", warning: "◆", critical: "▲", inactive: "○" } as const;

// ---------------------------------------------------------------- reducer

function domain(state: ExchangeState, action: AnyAction): ReturnType<ScenarioModule<ExchangeState>["domain"]> {
  if (action.type !== "produce" && action.type !== "reprice" && action.type !== "clear") return null;
  if (state.status !== "planning") return reject(state, "wrong-phase", "The plan is fixed once the market opens. Reset to change it.");
  const b = state.budget;
  const m = state.market;
  if (action.type === "clear") {
    return {
      ok: true,
      state: { ...state, budget: { ...b, cash: b.initial }, market: { ...m, changePct: 0 }, goods: state.goods.map((g) => ({ ...g, ordered: 0, pending: 0 })) },
      events: [{ type: "cleared", tick: state.tick, data: {} }],
    };
  }
  if (action.type === "reprice") {
    const percent = action.percent;
    if (!isInt(percent)) return reject(state, "bad-params", "The percent change must be a whole number.");
    if (percent < m.minChangePct || percent > m.maxChangePct)
      return reject(state, "out-of-bounds", `The change after the opening can be anything from a ${-m.minChangePct}% cut to a ${m.maxChangePct}% rise.`);
    return { ok: true, state: { ...state, market: { ...m, changePct: percent } }, events: [{ type: "repriced", tick: state.tick, data: { percent } }] };
  }
  const good = state.goods.find((g) => g.id === action.goodId);
  if (!good) return reject(state, "unknown-target", `No good named ${String(action.goodId)}.`);
  const units = action.units;
  if (!isInt(units) || units < 0) return reject(state, "bad-params", `The number of ${good.units} to make must be a whole number, 0 or more.`);
  const others = spent(state) - good.ordered * good.unitCost;
  const most = Math.floor((b.initial - others) / good.unitCost);
  if (units > most)
    return reject(state, "insufficient-resource", `The budget is ${cr(b.initial)}. With ${cr(others)} already committed, there is money for at most ${qty(most, good)}.`);
  const cost = units * good.unitCost;
  return {
    ok: true,
    state: { ...state, budget: { ...b, cash: b.initial - others - cost }, goods: state.goods.map((g) => (g.id === good.id ? { ...g, ordered: units, pending: units } : g)) },
    events: [{ type: "ordered", tick: state.tick, data: { goodId: good.id, units, cost } }],
  };
}

/** One market day: deliveries reach the shelf, then each good sells the smaller of its shelf and the day's demand. */
function tick(state: ExchangeState): { state: ExchangeState; events: DomainEvent[] } {
  const day = state.tick + 1;
  const events: DomainEvent[] = [];
  let dayTakings = 0;
  const goods = state.goods.map((g) => {
    const arrives = g.pending > 0 && day === g.leadDays + 1;
    if (arrives) events.push({ type: "delivered", tick: day, data: { goodId: g.id, units: g.pending } });
    const shelf = g.shelf + (arrives ? g.pending : 0);
    const price = priceOn(g, state.market, day);
    const wanted = demandAt(g, price);
    const sold = Math.min(shelf, wanted);
    const unmet = wanted - sold;
    dayTakings += sold * price;
    if (unmet > 0 && g.unmet === 0) events.push({ type: "shelf-empty", tick: day, data: { goodId: g.id, unmet } });
    return {
      ...g, pending: arrives ? 0 : g.pending, shelf: shelf - sold, sold: g.sold + sold, unmet: g.unmet + unmet,
      unmetEarly: g.unmetEarly + (day <= g.leadDays ? unmet : 0), revenue: g.revenue + sold * price,
    };
  });
  events.push({ type: "day-closed", tick: day, data: { takings: dayTakings } });
  return { state: { ...state, goods, budget: { ...state.budget, cash: state.budget.cash + dayTakings } }, events };
}

/** The whole season for the committed plan. Reads the plan only, so it gives the same answer at any tick. */
export function projectSeason(s: ExchangeState): ExchangeState {
  let p: ExchangeState = {
    ...s, tick: 0, budget: { ...s.budget, cash: heldBack(s) },
    goods: s.goods.map((g) => ({ ...g, pending: g.ordered, shelf: g.initialStock, sold: 0, unmet: 0, unmetEarly: 0, revenue: 0 })),
  };
  for (let d = 0; d < s.maxTicks; d++) p = { ...tick(p).state, tick: d + 1 };
  return p;
}

function metrics(s: ExchangeState): Record<string, number> {
  const end = projectSeason(s);
  const cost = spent(s);
  const m: Record<string, number> = {
    revenue: takings(s),
    cost,
    profit: takings(s) - cost,
    cash: s.budget.cash,
    heldBack: s.budget.initial - cost,
    sold: sum(s.goods.map((g) => g.sold)),
    unmet: sum(s.goods.map((g) => g.unmet)),
    stockLeft: sum(s.goods.map((g) => g.shelf + g.pending)),
    changePct: s.market.changePct,
    priceGap: priceGap(s),
    projectedRevenue: takings(end),
    projectedProfit: takings(end) - cost,
    projectedUnmet: sum(end.goods.map((g) => g.unmet)),
    projectedUnsold: sum(end.goods.map((g) => g.shelf)),
  };
  for (const g of s.goods) {
    m[`good:${g.id}:price`] = regularPrice(g, s.market);
    m[`good:${g.id}:sold`] = g.sold;
    m[`good:${g.id}:unmet`] = g.unmet;
    m[`good:${g.id}:left`] = g.shelf + g.pending;
  }
  return m;
}

function entities(s: ExchangeState): Entity[] {
  const b = s.budget;
  const m = s.market;
  const cost = spent(s);
  const held = b.initial - cost;
  const sales = takings(s);
  const profit = sales - cost;
  const opening = dayList(1, m.openingDays);
  const after = m.openingDays + 1;
  const gaps = s.goods.map((g) => regularPrice(g, m) - g.listPrice);
  // Before the market opens an entity states what is given and what was chosen, never what the choice leads to
  // (the later prices, the demand at them, a verdict on the reserve): the learner works that out and predicts first.
  const planning = s.status === "planning";
  const tag = (status: Entity["status"], words: string) => ({ status, statusText: `${SYMBOL[status]} ${words}` });
  const out: Entity[] = [
    {
      id: "budget",
      kind: "budget",
      label: "Budget",
      summary:
        `The budget of ${cr(b.initial)} splits into ${cr(cost)} committed to production and ${cr(held)} held back, ` +
        `the council asks for at least ${cr(b.reserve)} held back, and with ${cr(sales)} from sales the cash box holds ${cr(b.cash)}.`,
      ...(planning
        ? cost === 0 ? tag("inactive", "Nothing committed") : held > 0 ? tag("ok", "Partly committed") : tag("warning", "Fully committed")
        : held >= b.reserve ? tag("ok", "Reserve kept") : held > 0 ? tag("warning", "Reserve short") : tag("critical", "Nothing held back")),
      facts: [
        { label: "Budget", value: cr(b.initial) },
        { label: "Committed to production", value: cr(cost) },
        { label: "Held back", value: cr(held) },
        { label: "Reserve the council asks for", value: cr(b.reserve) },
        { label: "Cash box", value: cr(b.cash) },
      ],
    },
    {
      id: "market",
      kind: "market",
      label: "Market",
      summary: planning
        ? `The market is closed and opens for ${s.maxTicks} days: every price is ${m.cutPct}% below its list price on ${opening}, ` +
          `from day ${after} the opening prices ${changeWords(m.changePct)}, and the plan commits ${cr(cost)} to production.`
        : `Day ${s.tick} of ${s.maxTicks}: every price is ${m.cutPct}% below its list price on ${opening}, from day ${after} the opening prices ` +
          `${changeWords(m.changePct)} (${s.goods.map((g) => `${lower(g)} ${cr(regularPrice(g, m))}`).join(", ")}), and takings are ${cr(sales)} ` +
          `against ${cr(cost)} of production cost, ${profit >= 0 ? `a profit of ${cr(profit)}` : `${cr(-profit)} still to earn back`}.`,
      ...(planning
        ? tag("inactive", "Closed")
        : s.tick <= m.openingDays
          ? tag("ok", "Opening prices")
          : gaps.every((x) => x === 0)
            ? tag("ok", "List prices")
            : tag("warning", gaps.every((x) => x <= 0) ? "Below list" : gaps.every((x) => x >= 0) ? "Above list" : "Off list")),
      facts: [
        { label: "Day", value: `${s.tick} of ${s.maxTicks}` },
        { label: "Opening discount", value: `${m.cutPct}% off list prices on ${opening}` },
        { label: "Change after the opening", value: `opening prices ${changeWords(m.changePct)} from day ${after}` },
        { label: "Production cost", value: cr(cost) },
        ...(planning ? [] : [{ label: "Takings", value: cr(sales) }, { label: "Profit so far", value: profit >= 0 ? cr(profit) : `loss of ${cr(-profit)}` }]),
      ],
    },
  ];
  for (const g of s.goods) {
    const open = openingPrice(g, m);
    const later = regularPrice(g, m);
    const order =
      g.ordered > 0
        ? `the order is ${qty(g.ordered, g)} for ${cr(g.ordered * g.unitCost)}, on the shelf from day ${g.leadDays + 1}`
        : `nothing is ordered, and an order would be on the shelf from day ${g.leadDays + 1}`;
    out.push({
      id: g.id,
      kind: "good",
      label: g.name,
      summary: planning
        ? `${g.name}: one ${g.unit} costs ${cr(g.unitCost)} to make and sells for ${cr(open)} on ${opening} (list price ${cr(g.listPrice)}); ` +
          `buyers want ${n(demandAt(g, open))} a day at the opening price and ${n(g.baseDemand)} a day at the list price; ${order}; shelf ${n(g.shelf)}.`
        : `${g.name}: one ${g.unit} costs ${cr(g.unitCost)} to make and sells for ${cr(open)} on ${opening} and ${cr(later)} from day ${after} ` +
          `(list price ${cr(g.listPrice)}); buyers want ${n(demandAt(g, open))} a day at the opening price and ${n(demandAt(g, later))} a day after; ` +
          `${order}; shelf ${n(g.shelf)}, sold ${n(g.sold)}, unmet demand ${n(g.unmet)}.`,
      ...(g.shelf > 0 ? tag("ok", "In stock") : g.pending > 0 ? tag("warning", "On order") : tag("critical", "Empty shelf")),
      facts: [
        { label: "List price", value: cr(g.listPrice) },
        { label: "Opening price", value: `${cr(open)} on ${opening}` },
        ...(planning ? [] : [{ label: "Price after the opening", value: `${cr(later)} from day ${after}` }]),
        { label: "Cost to make", value: `${cr(g.unitCost)} per ${g.unit}` },
        { label: "On the shelf from", value: `day ${g.leadDays + 1}` },
        {
          label: "Wanted each day",
          value: `${n(demandAt(g, open))} at the opening price, ${planning ? `${n(g.baseDemand)} at the list price` : `${n(demandAt(g, later))} from day ${after}`}`,
        },
        { label: "Price response", value: `${n(g.baseDemand)} a day at the list price; 1 more for every ${cr(g.priceStep)} off, 1 fewer for every ${cr(g.priceStep)} on; never under ${n(g.demandMin)} or over ${n(g.demandMax)} a day` },
        { label: "Order", value: `${qty(g.ordered, g)} for ${cr(g.ordered * g.unitCost)}` },
        { label: "On the shelf", value: qty(g.shelf, g) },
        ...(planning ? [] : [{ label: "Sold", value: `${qty(g.sold, g)} for ${cr(g.revenue)}` }, { label: "Unmet demand", value: qty(g.unmet, g) }]),
      ],
    });
  }
  return out;
}

// ---------------------------------------------------------------- diagnostic signals

/** True when a credit spent on `a` gains more at list price than a credit spent on `b` (exact, no division). */
export const betterReturn = (a: Good, b: Good) => (a.listPrice - a.unitCost) * b.unitCost > (b.listPrice - b.unitCost) * a.unitCost;

/** Classify the committed plan into diagnostic signal outcomes (see content/scenarios/exchange.json). */
export function exchangeSignals(s: ExchangeState): GameplaySignal[] {
  const m = s.market;
  const gaps = s.goods.map((g) => regularPrice(g, m) - g.listPrice);
  const pricing = gaps.every((x) => x === 0)
    ? "restored"
    : m.changePct === m.cutPct
      ? "same-percent"
      : m.changePct === 0
        ? "kept-discount"
        : gaps.every((x) => x >= 0)
          ? "above-list"
          : "other";

  // Everything below reads the plan's projected season, never the days already played: same answer before and after the run.
  const end = projectSeason(s).goods;
  const held = heldBack(s);
  const spare = held - s.budget.reserve;
  // Short: more than one ordinary day's demand left unserved on days when an order could have been on the shelf.
  const short = (g: Good) => g.unmet - g.unmetEarly > g.baseDemand;
  const surplus = end.some((g) => g.ordered > 0 && g.shelf >= 3 && g.shelf * 10 >= g.ordered);
  const outranked = end.filter((g) => g.ordered > 0 && g.id !== m.staple && end.some((h) => short(h) && betterReturn(h, g)));
  const dearest = Math.max(...end.map((g) => g.listPrice));
  const idle = spare > 0 && spare * 10 >= s.budget.initial - s.budget.reserve && end.some((g) => short(g) && g.listPrice > g.unitCost);
  const stapleOk = end.every((g) => g.id !== m.staple || g.unmet <= m.stapleUnmetMax);
  const spending =
    held < s.budget.reserve
      ? "reserve-spent"
      : surplus
        ? "overstock"
        : outranked.some((g) => g.listPrice === dearest)
          ? "dear-first"
          : idle
            ? "idle"
            : stapleOk && outranked.length === 0
              ? "ranked"
              : "other";
  return [
    { signalId: "exchange.pricing", outcome: pricing },
    { signalId: "exchange.spending", outcome: spending },
  ];
}

// ---------------------------------------------------------------- explanations

function moneyLines(s: ExchangeState): string[] {
  const b = s.budget;
  const held = heldBack(s);
  const parts = s.goods.filter((g) => g.ordered > 0).map((g) => `${lower(g)} ${cr(g.ordered * g.unitCost)} (${qty(g.ordered, g)})`);
  return [
    parts.length
      ? `Where the money went: ${parts.join(", ")}, held back ${cr(held)}. Together that is the whole budget of ${cr(b.initial)}.`
      : `Where the money went: nothing is committed yet, so the whole budget of ${cr(b.initial)} is held back.`,
    held >= b.reserve
      ? `The council asks for at least ${cr(b.reserve)} held back, and the plan keeps that.`
      : `The council asks for at least ${cr(b.reserve)} held back. The plan holds back ${cr(b.reserve - held)} less than that.`,
  ];
}

function profitLines(s: ExchangeState): string[] {
  const sales = takings(s);
  const cost = spent(s);
  if (s.tick === 0)
    return [`The market has not opened, so there are no takings yet. Profit will be the takings minus the ${cr(cost)} committed to making goods, so takings are not profit.`];
  const lines = [
    `After day ${s.tick} of ${s.maxTicks}: takings (revenue) ${cr(sales)}, cost of the goods made ${cr(cost)}.`,
    `Profit is takings minus cost: ${n(sales)} minus ${n(cost)} is ${gainWords(sales - cost)}.`,
    "Takings are not profit. Every item was paid for before it could be sold, and items that do not sell were paid for too.",
  ];
  for (const g of s.goods) {
    if (g.ordered === 0 && g.sold === 0) continue;
    const made = g.ordered > 0 ? `the ${qty(g.ordered, g)} made cost ${cr(g.ordered * g.unitCost)}` : "none were made this season";
    lines.push(`${g.name}: ${qty(g.sold, g)} sold for ${cr(g.revenue)}; ${made}; that is ${gainWords(g.revenue - g.ordered * g.unitCost)}.`);
  }
  return lines;
}

/** Items to make so that no demand goes unserved from the day an order can arrive, at the planned prices. */
function fullOrder(g: Good, s: ExchangeState): number {
  let early = 0;
  let later = 0;
  for (let d = 1; d <= s.maxTicks; d++) {
    const wanted = demandAt(g, priceOn(g, s.market, d));
    if (d <= g.leadDays) early += wanted;
    else later += wanted;
  }
  return Math.max(0, later - Math.max(0, g.initialStock - early));
}

function ruledOutLines(s: ExchangeState): string[] {
  const full = sum(s.goods.map((g) => fullOrder(g, s) * g.unitCost));
  const lines = [
    `What the spending ruled out: a credit can be spent only once. Stocking everything buyers want at these prices would cost ${cr(full)}, and the budget is ${cr(s.budget.initial)}.`,
  ];
  const instead = (amount: number, skip: string | null) =>
    orList(s.goods.filter((g) => g.id !== skip && amount >= g.unitCost).map((g) => qty(Math.floor(amount / g.unitCost), g)));
  for (const g of s.goods) {
    const cost = g.ordered * g.unitCost;
    const other = instead(cost, g.id);
    if (cost > 0 && other) lines.push(`The ${cr(cost)} spent on ${g.units} would instead have made ${other}.`);
  }
  const held = heldBack(s);
  const other = instead(held, null);
  if (other) lines.push(`The ${cr(held)} held back would have made ${other}. Keeping a reserve means going without those.`);
  if (s.tick > 0) {
    const missed = s.goods.filter((g) => g.unmet > 0).map((g) => qty(g.unmet, g) + (g.unmetEarly > 0 ? ` (${n(g.unmetEarly)} before an order could arrive)` : ""));
    if (missed.length) lines.push(`Wanted but not on the shelf so far: ${missed.join(", ")}.`);
  }
  if (s.status === "complete") {
    const left = s.goods.filter((g) => g.shelf > 0).map((g) => `${qty(g.shelf, g)} (${cr(Math.min(g.shelf, g.ordered) * g.unitCost)})`);
    if (left.length) lines.push(`Made but not sold: ${left.join(", ")}. That money came back as nothing.`);
  }
  return lines;
}

function priceLines(s: ExchangeState): string[] {
  const m = s.market;
  const after = m.openingDays + 1;
  // The dearest good is the worked example: its numbers show a small percent gap most clearly.
  const g = s.goods.reduce((a, x) => (x.listPrice > a.listPrice ? x : a));
  const open = openingPrice(g, m);
  const later = regularPrice(g, m);
  const exact = (open * m.changePct) % 100 === 0;
  const gap = later - g.listPrice;
  const lines = [
    `Prices: on ${dayList(1, m.openingDays)} every price is ${m.cutPct}% below its list price. ` +
      `${m.cutPct}% of ${cr(g.listPrice)} is ${cr(g.listPrice - open)}, so ${g.units} open at ${cr(open)}.`,
  ];
  if (m.changePct === 0) lines.push(`From day ${after} the opening prices stay as they are, so ${g.units} still sell at ${cr(open)}, ${cr(-gap)} below the list price.`);
  else
    lines.push(
      `From day ${after} the opening prices ${changeWords(m.changePct)}. ${Math.abs(m.changePct)}% of ${cr(open)} is ${exact ? "" : "about "}${cr(Math.abs(later - open))}` +
        `${exact ? "" : " after rounding to whole credits"}, so ${g.units} sell at ${cr(later)}, ` +
        `${gap === 0 ? "which is the list price again" : `${cr(Math.abs(gap))} ${gap < 0 ? "below" : "above"} the list price`}.`,
    );
  if (m.changePct === m.cutPct && gap !== 0)
    lines.push(`A percent is taken of the price at that moment. The cut was ${m.cutPct}% of the list price and the rise is ${m.cutPct}% of the lower opening price, so the two do not cancel.`);
  lines.push(`Prices from day ${after}: ${s.goods.map((x) => `${lower(x)} ${cr(regularPrice(x, m))} (list price ${cr(x.listPrice)})`).join(", ")}.`);
  return lines;
}

function goodLines(s: ExchangeState, g: Good): string[] {
  const m = s.market;
  const open = openingPrice(g, m);
  const later = regularPrice(g, m);
  const each = (price: number) => (price > g.unitCost ? `gains ${cr(price - g.unitCost)}` : price < g.unitCost ? `loses ${cr(g.unitCost - price)}` : "gains nothing");
  const lines = [
    `${g.name}: each ${g.unit} costs ${cr(g.unitCost)} to make. Each one sold ${each(open)} on ${dayList(1, m.openingDays)} at ${cr(open)}, and ${each(later)} from day ${m.openingDays + 1} at ${cr(later)}.`,
    `An order is on the shelf from day ${g.leadDays + 1}. At the list price of ${cr(g.listPrice)}, ${n(g.baseDemand)} are wanted a day. Every ${cr(g.priceStep)} off brings 1 more buyer a day and every ${cr(g.priceStep)} on loses 1, never under ${n(g.demandMin)} or over ${n(g.demandMax)} a day. ` +
      `That makes ${n(demandAt(g, open))} a day at the opening price and ${n(demandAt(g, later))} a day after.`,
  ];
  if (s.tick > 0)
    lines.push(
      `After day ${s.tick}: ${qty(g.sold, g)} sold for ${cr(g.revenue)}, ${qty(g.unmet, g)} wanted but not on the shelf` +
        `${g.unmetEarly > 0 ? ` (${n(g.unmetEarly)} before an order could arrive)` : ""}, ${qty(g.shelf + g.pending, g)} left.`,
    );
  return lines;
}

function explain(s: ExchangeState, scenario: Scenario, topic?: string): string[] {
  const good = s.goods.find((g) => g.id === topic);
  if (good) return goodLines(s, good);
  if (topic === "budget") return [...moneyLines(s), ...ruledOutLines(s)];
  if (topic === "market") return [...priceLines(s), ...profitLines(s)];
  return [...moneyLines(s), ...profitLines(s), ...ruledOutLines(s), ...priceLines(s), ...scenario.simplifications.map((x) => `Model note: ${x}`)];
}

// ---------------------------------------------------------------- invariants

function invariants(s: ExchangeState): string[] {
  const errs: string[] = [];
  const b = s.budget;
  const m = s.market;
  const cost = spent(s);
  if (b.initial + takings(s) !== cost + b.cash) errs.push("money conservation violated");
  if (b.cash < 0 || cost > b.initial) errs.push("spent more than the budget");
  if (m.changePct < m.minChangePct || m.changePct > m.maxChangePct) errs.push("price change out of bounds");
  if (s.tick < 0 || s.tick > s.maxTicks) errs.push("tick out of bounds");
  for (const g of s.goods) {
    const prices = [openingPrice(g, m), regularPrice(g, m)];
    let wanted = 0;
    for (let d = 1; d <= s.tick; d++) wanted += demandAt(g, priceOn(g, m, d));
    if (g.initialStock + g.ordered !== g.sold + g.shelf + g.pending) errs.push(`${g.id}: stock conservation violated`);
    if (g.pending !== (s.tick <= g.leadDays ? g.ordered : 0)) errs.push(`${g.id}: delivery out of step`);
    if (g.sold + g.unmet !== wanted) errs.push(`${g.id}: sold + unmet != wanted`);
    if (wanted < s.tick * g.demandMin || wanted > s.tick * g.demandMax) errs.push(`${g.id}: demand outside its bounds`);
    if ([g.ordered, g.pending, g.shelf, g.sold, g.unmet, g.unmetEarly].some((x) => x < 0) || g.unmetEarly > g.unmet) errs.push(`${g.id}: negative quantity`);
    if (Math.min(...prices) < 1) errs.push(`${g.id}: price below 1 credit`);
    if (g.revenue < g.sold * Math.min(...prices) || g.revenue > g.sold * Math.max(...prices)) errs.push(`${g.id}: takings outside the price bounds`);
  }
  return errs;
}

export const exchange: ScenarioModule<ExchangeState> = {
  kind: "exchange",
  init: initExchange,
  domain,
  tick,
  metrics,
  entities,
  signals: exchangeSignals,
  signalOutcomes: {
    "exchange.pricing": ["restored", "same-percent", "kept-discount", "above-list", "other"],
    "exchange.spending": ["ranked", "dear-first", "reserve-spent", "overstock", "idle", "other"],
  },
  explain,
  invariants,
};
