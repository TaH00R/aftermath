import type { Scenario } from "@aftermath/contracts";
import { isInt, reject } from "./engine.js";
import type { AnyAction, BaseState, DomainEvent, Entity, GameplaySignal, ScenarioModule } from "./types.js";

/**
 * Blackout: a radial network of generators, yards (substations), lines and loads. Authored teaching model,
 * not a power-flow study: no losses, no voltage, no frequency, steady state inside each tick.
 *
 * Each tick lasts hoursPerTick hours:
 *   output(g)  = min(dispatch, what its line can carry, floor(storeLeft / hours))   a generator makes what it is dispatched to make
 *   usable(l)  = closed ? (failed ? 0 : capacity) + (spare link on it ? linkKw : 0) : 0
 *   loads that are switched on are supplied most important first, all or nothing: a load is supplied only if
 *   its whole demand fits through every line between it and generators that still have power to give.
 * Power flows only along a line's direction, and each yard has at most one feeding line, so flows are unique.
 * Conservation per tick: sum(output) = sum(served) + surplus. Per run: store drawn = energy generated,
 * energy generated = energy served + surplus energy.
 */

export type BlackoutReason = "" | "shed" | "dark" | "bottleneck" | "short";

export interface BlackoutGenerator {
  id: string; name: string; capacityKw: number;
  /** Energy the store held at the start, in kWh; null when the generator has no store limit. */
  storeKwh: number | null;
  dispatchKw: number; storeLeftKwh: number | null; outputKw: number; energyKwh: number; hoursRun: number;
}
export interface BlackoutSubstation { id: string; name: string; live: boolean }
export interface BlackoutLine { id: string; name: string; from: string; to: string; capacityKw: number; closed: boolean; failed: boolean; flowKw: number }
export interface BlackoutLoad {
  id: string; name: string; at: string; demandKw: number; priority: number; critical: boolean; on: boolean;
  servedKw: number; energyKwh: number; hoursServed: number; hoursMissed: number;
  /** Why it last went without power, the element that caused it, and the tick when that happened (0 = never). */
  reason: BlackoutReason; cause: string; missTick: number;
}
export interface BlackoutState extends BaseState {
  kind: "blackout";
  hoursPerTick: number;
  link: { capacityKw: number; lineId: string | null };
  generators: BlackoutGenerator[]; substations: BlackoutSubstation[]; lines: BlackoutLine[]; loads: BlackoutLoad[];
  surplusKw: number; surplusKwh: number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

export function initBlackout(scenario: Scenario): BlackoutState {
  const init = scenario.initialState as {
    generators: Pick<BlackoutGenerator, "id" | "name" | "capacityKw" | "storeKwh" | "dispatchKw">[];
    substations: Pick<BlackoutSubstation, "id" | "name">[];
    lines: Pick<BlackoutLine, "id" | "name" | "from" | "to" | "capacityKw" | "closed" | "failed">[];
    loads: Pick<BlackoutLoad, "id" | "name" | "at" | "demandKw" | "priority" | "critical" | "on">[];
  };
  const need = (ok: boolean, message: string) => {
    if (!ok) throw new Error(`blackout: ${message}`);
  };
  const ticks = Number(scenario.rules.ticks);
  const hours = Number(scenario.rules.hoursPerTick);
  const linkKw = Number(scenario.rules.linkKw);
  need(isInt(ticks) && ticks >= 1, "rules.ticks must be a positive integer");
  need(isInt(hours) && hours >= 1, "rules.hoursPerTick must be a positive integer");
  need(isInt(linkKw) && linkKw >= 0, "rules.linkKw must be an integer, 0 or more");
  for (const k of ["generators", "substations", "lines", "loads"] as const) need(Array.isArray(init[k]) && init[k].length > 0, `initialState.${k} must be a non-empty list`);
  const ids = [...init.generators, ...init.substations, ...init.lines, ...init.loads].map((x) => x.id);
  need(ids.every((id) => typeof id === "string" && id !== "link" && id !== "none") && new Set(ids).size === ids.length, "ids must be unique strings other than link and none");
  const subIndex = new Map(init.substations.map((x, i) => [x.id, i]));
  for (const g of init.generators) {
    need(isInt(g.capacityKw) && g.capacityKw > 0, `generator ${g.id}.capacityKw must be a positive integer`);
    need(g.storeKwh === null || (isInt(g.storeKwh) && g.storeKwh >= 0), `generator ${g.id}.storeKwh must be null or an integer, 0 or more`);
    need(isInt(g.dispatchKw) && g.dispatchKw >= 0 && g.dispatchKw <= g.capacityKw, `generator ${g.id}.dispatchKw must be between 0 and its capacity`);
    need(init.lines.filter((l) => l.from === g.id).length === 1, `generator ${g.id} needs exactly one line`);
  }
  for (const l of init.lines) {
    need(isInt(l.capacityKw) && l.capacityKw > 0, `line ${l.id}.capacityKw must be a positive integer`);
    need(isBool(l.closed) && isBool(l.failed), `line ${l.id} needs closed and failed set to true or false`);
    const to = subIndex.get(l.to);
    need(to !== undefined, `line ${l.id} must end at a substation`);
    const from = subIndex.get(l.from);
    // Listing yards from source to end keeps the network free of loops.
    need(from !== undefined ? from < to! : init.generators.some((g) => g.id === l.from), `line ${l.id} must start at a generator or at a substation listed before its end`);
  }
  for (const x of init.substations) need(init.lines.filter((l) => l.to === x.id && subIndex.has(l.from)).length <= 1, `substation ${x.id} has more than one feeding line (the model is radial)`);
  for (const l of init.loads) {
    need(subIndex.has(l.at), `load ${l.id} must sit at a substation`);
    need(isInt(l.demandKw) && l.demandKw > 0, `load ${l.id}.demandKw must be a positive integer`);
    need(isInt(l.priority) && l.priority >= 1, `load ${l.id}.priority must be a positive integer`);
    need(isBool(l.critical) && isBool(l.on), `load ${l.id} needs critical and on set to true or false`);
  }
  return {
    kind: "blackout", scenarioId: scenario.id, scenarioVersion: scenario.version, seed: scenario.seed,
    tick: 0, maxTicks: ticks, status: "planning", paused: false, predictions: [], resolved: [], inspected: [],
    hoursPerTick: hours,
    link: { capacityKw: linkKw, lineId: null },
    generators: init.generators.map((g) => ({ ...g, storeLeftKwh: g.storeKwh, outputKw: 0, energyKwh: 0, hoursRun: 0 })),
    substations: init.substations.map((x) => ({ ...x, live: false })),
    lines: init.lines.map((l) => ({ ...l, flowKw: 0 })),
    loads: init.loads.map((l) => ({ ...l, servedKw: 0, energyKwh: 0, hoursServed: 0, hoursMissed: 0, reason: "" as BlackoutReason, cause: "", missTick: 0 })),
    surplusKw: 0, surplusKwh: 0,
  };
}

// ---------------------------------------------------------------- network rules

/** What a line can carry: its own capacity unless it failed, plus the spare link if placed on it; nothing when open. */
export const usableKw = (s: BlackoutState, l: BlackoutLine): number =>
  l.closed ? (l.failed ? 0 : l.capacityKw) + (s.link.lineId === l.id ? s.link.capacityKw : 0) : 0;
const isSub = (s: BlackoutState, id: string) => s.substations.some((x) => x.id === id);
/** The one line that feeds a yard from another yard, if any. */
const feedOf = (s: BlackoutState, subId: string) => s.lines.find((l) => l.to === subId && isSub(s, l.from));
const lineOf = (s: BlackoutState, g: BlackoutGenerator) => s.lines.find((l) => l.from === g.id)!;
const totalHours = (s: BlackoutState) => s.maxTicks * s.hoursPerTick;
const outputOf = (s: BlackoutState, g: BlackoutGenerator) =>
  Math.min(g.dispatchKw, usableKw(s, lineOf(s, g)), g.storeLeftKwh === null ? g.dispatchKw : Math.floor(g.storeLeftKwh / s.hoursPerTick));
const storeLimited = (s: BlackoutState, g: BlackoutGenerator) => outputOf(s, g) < Math.min(g.dispatchKw, usableKw(s, lineOf(s, g)));

/** Yards from `subId` up to the top of its section: each next yard feeds the previous one through a usable line. */
function upstream(s: BlackoutState, subId: string): string[] {
  const chain = [subId];
  for (let f = feedOf(s, subId); f && usableKw(s, f) > 0; f = feedOf(s, f.from)) chain.push(f.from);
  return chain;
}

/** The element a dark yard's outage traces back to: the unusable line at the top of the dark section, else a generator there, else the yard. */
function darkCause(s: BlackoutState, subId: string): string {
  const top = upstream(s, subId).at(-1)!;
  return feedOf(s, top)?.id ?? s.generators.find((g) => lineOf(s, g).to === top)?.id ?? top;
}

interface Solution {
  out: number[];
  live: Record<string, boolean>;
  flow: Record<string, number>;
  why: Record<string, { reason: BlackoutReason; cause: string }>;
  surplusKw: number;
}

/** One tick of steady state for the current plan and stores. Pure. */
function solve(s: BlackoutState): Solution {
  const out = s.generators.map((g) => outputOf(s, g));
  const local: Record<string, number> = {};
  s.generators.forEach((g, i) => {
    const to = lineOf(s, g).to;
    local[to] = (local[to] ?? 0) + out[i]!;
  });
  const live: Record<string, boolean> = {};
  for (const x of s.substations) {
    const f = feedOf(s, x.id);
    live[x.id] = (local[x.id] ?? 0) > 0 || (f !== undefined && usableKw(s, f) > 0 && live[f.from] === true);
  }
  const served = new Set<string>();
  let flow: Record<string, number> = {};
  /** Pass each yard's unmet need up its feed. Null when the served set fits, "" when generation is short, else the line that is too small. */
  const route = (): string | null => {
    const unmet: Record<string, number> = {};
    for (const x of s.substations) unmet[x.id] = -(local[x.id] ?? 0);
    for (const l of s.loads) if (served.has(l.id)) unmet[l.at] = unmet[l.at]! + l.demandKw;
    flow = {};
    for (const x of [...s.substations].reverse()) {
      const n = unmet[x.id]!;
      if (n <= 0) continue;
      const f = feedOf(s, x.id);
      const cap = f ? usableKw(s, f) : 0;
      if (!f || cap === 0) return "";
      if (n > cap) return f.id;
      flow[f.id] = n;
      unmet[f.from] = unmet[f.from]! + n;
    }
    return null;
  };
  const why: Solution["why"] = {};
  // Array.prototype.sort is stable: equal priorities keep their listed order.
  for (const l of [...s.loads].sort((a, b) => a.priority - b.priority)) {
    if (!l.on) why[l.id] = { reason: "shed", cause: "" };
    else if (!live[l.at]) why[l.id] = { reason: "dark", cause: darkCause(s, l.at) };
    else {
      served.add(l.id);
      const block = route();
      if (block === null) why[l.id] = { reason: "", cause: "" };
      else {
        served.delete(l.id);
        const empty = upstream(s, l.at).flatMap((y) => s.generators.filter((g) => lineOf(s, g).to === y && storeLimited(s, g)))[0];
        why[l.id] = block ? { reason: "bottleneck", cause: block } : { reason: "short", cause: empty?.id ?? "" };
      }
    }
  }
  route();
  s.generators.forEach((g, i) => (flow[lineOf(s, g).id] = out[i]!));
  return { out, live, flow, why, surplusKw: sum(out) - sum(s.loads.filter((l) => served.has(l.id)).map((l) => l.demandKw)) };
}

function tick(state: BlackoutState): { state: BlackoutState; events: DomainEvent[] } {
  const t = state.tick + 1;
  const h = state.hoursPerTick;
  const r = solve(state);
  const events: DomainEvent[] = [];
  const generators = state.generators.map((g, i) => {
    const out = r.out[i]!;
    const left = g.storeLeftKwh === null ? null : g.storeLeftKwh - out * h;
    if (left === 0 && g.storeLeftKwh !== 0) events.push({ type: "store-empty", tick: t, data: { generatorId: g.id } });
    return { ...g, outputKw: out, storeLeftKwh: left, energyKwh: g.energyKwh + out * h, hoursRun: g.hoursRun + (out > 0 ? h : 0) };
  });
  const loads = state.loads.map((l) => {
    const w = r.why[l.id]!;
    const served = w.reason === "";
    if (!served && l.on) events.push({ type: "load-unserved", tick: t, data: { loadId: l.id, reason: w.reason, cause: w.cause } });
    return served
      ? { ...l, servedKw: l.demandKw, energyKwh: l.energyKwh + l.demandKw * h, hoursServed: l.hoursServed + h }
      : { ...l, servedKw: 0, hoursMissed: l.hoursMissed + h, reason: w.reason, cause: w.cause, missTick: t };
  });
  return {
    state: {
      ...state, generators, loads,
      substations: state.substations.map((x) => ({ ...x, live: r.live[x.id] === true })),
      lines: state.lines.map((l) => ({ ...l, flowKw: r.flow[l.id] ?? 0 })),
      surplusKw: r.surplusKw, surplusKwh: state.surplusKwh + r.surplusKw * h,
    },
    events,
  };
}

// ---------------------------------------------------------------- learner actions

const PLAN_ACTIONS = ["closeLine", "openLine", "dispatch", "serve", "shed", "bridge"];

function domain(state: BlackoutState, action: AnyAction): ReturnType<ScenarioModule<BlackoutState>["domain"]> {
  if (!PLAN_ACTIONS.includes(action.type)) return null;
  if (state.status !== "planning") return reject(state, "wrong-phase", "The plan is fixed once the interval starts. Reset to change it.");
  const done = (next: Partial<BlackoutState>, data: DomainEvent["data"]) => ({
    ok: true as const,
    state: { ...state, ...next },
    events: [{ type: `plan-${action.type}`, tick: state.tick, data }],
  });
  if (action.type === "dispatch") {
    const g = state.generators.find((x) => x.id === action.generatorId);
    if (!g) return reject(state, "unknown-target", `No generator ${String(action.generatorId)}.`);
    const kw = action.kw;
    if (!isInt(kw) || kw < 0) return reject(state, "bad-params", "Dispatch must be a whole number of kilowatts, 0 or more.");
    if (kw > g.capacityKw) return reject(state, "out-of-bounds", `${g.name} can make at most ${g.capacityKw} kW.`);
    return done({ generators: state.generators.map((x) => (x.id === g.id ? { ...x, dispatchKw: kw } : x)) }, { generatorId: g.id, kw });
  }
  if (action.type === "serve" || action.type === "shed") {
    const l = state.loads.find((x) => x.id === action.loadId);
    if (!l) return reject(state, "unknown-target", `No load ${String(action.loadId)}.`);
    return done({ loads: state.loads.map((x) => (x.id === l.id ? { ...x, on: action.type === "serve" } : x)) }, { loadId: l.id });
  }
  if (action.type === "bridge" && state.link.capacityKw === 0) return reject(state, "insufficient-resource", "There is no spare link in this crisis.");
  if (action.type === "bridge" && action.lineId === "none") return done({ link: { ...state.link, lineId: null } }, { lineId: null });
  const line = state.lines.find((x) => x.id === action.lineId);
  if (!line) return reject(state, "unknown-target", `No line ${String(action.lineId)}.`);
  if (action.type === "bridge") return done({ link: { ...state.link, lineId: line.id } }, { lineId: line.id });
  return done({ lines: state.lines.map((x) => (x.id === line.id ? { ...x, closed: action.type === "closeLine" } : x)) }, { lineId: line.id });
}

function metrics(s: BlackoutState): Record<string, number> {
  const m: Record<string, number> = {
    servedKwh: sum(s.loads.map((l) => l.energyKwh)),
    generatedKwh: sum(s.generators.map((g) => g.energyKwh)),
    surplusKwh: s.surplusKwh,
    // Hours a critical load went without power, whether it was switched on or not.
    criticalHoursMissed: sum(s.loads.filter((l) => l.critical).map((l) => l.hoursMissed)),
    // Hours a load was switched on in the plan and still got nothing.
    brokenPromiseHours: sum(s.loads.filter((l) => l.on).map((l) => l.hoursMissed)),
    storeLeftKwh: sum(s.generators.map((g) => g.storeLeftKwh ?? 0)),
    servedKw: sum(s.loads.map((l) => l.servedKw)),
    generatedKw: sum(s.generators.map((g) => g.outputKw)),
    surplusKw: s.surplusKw,
    hoursElapsed: s.tick * s.hoursPerTick,
  };
  for (const g of s.generators) {
    m[`gen:${g.id}:hours`] = g.hoursRun;
    m[`gen:${g.id}:kwh`] = g.energyKwh;
  }
  for (const l of s.loads) {
    m[`load:${l.id}:hours`] = l.hoursServed;
    m[`load:${l.id}:kwh`] = l.energyKwh;
  }
  return m;
}

// ---------------------------------------------------------------- descriptions

/** What to describe: the last tick that ran, or the first tick as planned when nothing has run yet. */
const shown = (s: BlackoutState): BlackoutState => (s.status === "planning" ? { ...tick(s).state, tick: 1 } : s);
const hoursText = (n: number) => `${n} ${n === 1 ? "hour" : "hours"}`;
const firstTick = (s: BlackoutState) => (s.hoursPerTick === 1 ? "the first hour" : `the first ${s.hoursPerTick} hours`);

function nameOf(s: BlackoutState, id: string): string {
  return [...s.generators, ...s.substations, ...s.lines, ...s.loads].find((x) => x.id === id)?.name ?? id;
}

/**
 * Why a load has no power, traced back along what it depends on. The kW figures describe the tick in `v`,
 * so they are left out when the load went without power in an earlier tick and has power again now.
 */
function whyText(v: BlackoutState, l: BlackoutLoad): string {
  const now = l.servedKw === 0;
  if (l.reason === "shed") return "it is switched off in the plan";
  if (l.reason === "bottleneck") {
    const line = v.lines.find((x) => x.id === l.cause)!;
    return now
      ? `${line.name} can carry ${usableKw(v, line)} kW and already carries ${line.flowKw} kW for other loads, so ${l.demandKw} kW more does not fit; more generation would not change that`
      : `${line.name} had no room for ${l.demandKw} kW more; more generation would not have changed that`;
  }
  if (l.reason === "short") {
    const g = v.generators.find((x) => x.id === l.cause);
    const reach = sum(upstream(v, l.at).flatMap((y) => v.generators.filter((x) => lineOf(v, x).to === y).map((x) => x.outputKw)));
    return (
      (now
        ? `the generators that reach it give ${reach} kW in total, and after the loads supplied before it ${l.demandKw} kW is not left`
        : `the generators that reach it gave too little for its ${l.demandKw} kW after the loads supplied before it`) +
      (g ? `; ${g.name} is dispatched at ${g.dispatchKw} kW but its store of ${g.storeKwh} kWh is used up` : "")
    );
  }
  const chain = upstream(v, l.at);
  const top = chain.at(-1)!;
  const feed = feedOf(v, top);
  const steps = chain.slice(0, -1).map((y) => `${nameOf(v, y)} is fed from ${nameOf(v, feedOf(v, y)!.from)}, which is dark too`);
  const g = v.generators.find((x) => x.id === l.cause);
  const root = feed
    ? `${nameOf(v, top)} is fed by ${feed.name} from ${nameOf(v, feed.from)}, and ${feed.name} ${feed.closed ? "has failed and carries nothing" : "is open"}`
    : g
      ? `${nameOf(v, top)} depends on ${g.name}, which gives nothing (${usableKw(v, lineOf(v, g)) === 0 ? "its line is open or failed" : g.dispatchKw === 0 ? "it is dispatched at 0 kW" : "its store is used up"})`
      : `no generator and no line feeds ${nameOf(v, top)}`;
  return `${nameOf(v, l.at)} is dark: ${[...steps, root].join("; ")}; the cause is ${nameOf(v, l.cause)}, and everything after it is dark because of it`;
}

/**
 * The plan as chosen, before anything runs: the givens and the learner's switches only. Whether a yard is
 * live or a load gets power is what the learner works out and predicts, so it is never shown here.
 */
function planEntities(s: BlackoutState): Entity[] {
  const out: Entity[] = [];
  for (const g of s.generators) {
    const line = lineOf(s, g);
    out.push({
      id: g.id, kind: "generator", label: g.name,
      summary:
        `${g.name} can make up to ${g.capacityKw} kW and feeds ${nameOf(s, line.to)} through ${line.name}; it is dispatched at ${g.dispatchKw} kW, ` +
        (g.storeKwh === null ? "with no limit on its energy." : `from a store that holds ${g.storeKwh} kWh.`),
      ...(g.dispatchKw > 0 ? { status: "ok" as const, statusText: "● Dispatched" } : { status: "inactive" as const, statusText: "○ Idle" }),
      facts: [
        { label: "Capacity", value: `${g.capacityKw} kW` },
        { label: "Dispatch", value: `${g.dispatchKw} kW` },
        { label: "Store", value: g.storeKwh === null ? "no limit" : `${g.storeKwh} kWh` },
      ],
    });
  }
  for (const x of s.substations) {
    const feed = feedOf(s, x.id);
    const sources = [...s.generators.filter((g) => lineOf(s, g).to === x.id).map((g) => g.name), ...(feed ? [`${feed.name} from ${nameOf(s, feed.from)}`] : [])];
    const loads = s.loads.filter((l) => l.at === x.id).map((l) => `${l.name} (${l.demandKw} kW)`);
    out.push({
      id: x.id, kind: "substation", label: x.name,
      summary: `${x.name} is fed by ${sources.join(" and ") || "nothing"} and supplies ${loads.join(" and ") || "no loads"}.`,
      status: "inactive", statusText: "○ Planned",
      facts: [
        { label: "Fed by", value: sources.join(", ") || "nothing" },
        { label: "Loads", value: loads.join(", ") || "none" },
      ],
    });
  }
  for (const l of s.lines) {
    const linked = s.link.lineId === l.id;
    out.push({
      id: l.id, kind: "line", label: l.name,
      summary:
        `${l.name} runs from ${nameOf(s, l.from)} to ${nameOf(s, l.to)} and is built for ${l.capacityKw} kW; it is ${l.closed ? "closed" : "open"}` +
        `${l.failed ? " and has failed, so by itself it carries nothing" : ""}${linked ? `, and the spare link adds ${s.link.capacityKw} kW alongside it` : ""}.`,
      ...(!l.closed ? { status: "inactive" as const, statusText: "○ Open" } : l.failed && !linked ? { status: "critical" as const, statusText: "▲ Failed" } : { status: "ok" as const, statusText: "● Closed" }),
      facts: [
        { label: "From", value: nameOf(s, l.from) },
        { label: "To", value: nameOf(s, l.to) },
        { label: "Built for", value: `${l.capacityKw} kW` },
        { label: "Switch", value: l.closed ? "closed" : "open" },
        { label: "Condition", value: l.failed ? (linked ? "failed, bridged by the spare link" : "failed") : "intact" },
      ],
    });
  }
  for (const l of s.loads) {
    out.push({
      id: l.id, kind: "load", label: l.name,
      summary: `${l.name} at ${nameOf(s, l.at)} asks for ${l.demandKw} kW and has priority ${l.priority}${l.critical ? " (critical)" : ""}; it is switched ${l.on ? "on" : "off"}.`,
      ...(l.on ? { status: "ok" as const, statusText: "● On" } : { status: "inactive" as const, statusText: "○ Off" }),
      facts: [
        { label: "Demand", value: `${l.demandKw} kW` },
        { label: "Priority", value: `${l.priority}${l.critical ? " (critical)" : ""}` },
        { label: "Switch", value: l.on ? "on" : "off" },
      ],
    });
  }
  out.push(linkEntity(s));
  return out;
}

function linkEntity(v: BlackoutState): Entity {
  const on = v.lines.find((l) => l.id === v.link.lineId);
  return {
    id: "link", kind: "link", label: "Spare link",
    summary: `The spare link can add ${v.link.capacityKw} kW alongside one line, also a failed one; it is ${on ? `placed on ${on.name}` : "not placed"}.`,
    status: on ? "ok" : "inactive",
    statusText: on ? "● Placed" : "○ Unused",
    facts: [
      { label: "Capacity", value: `${v.link.capacityKw} kW` },
      { label: "Placed on", value: on ? on.name : "nothing" },
    ],
  };
}

function entities(s: BlackoutState): Entity[] {
  if (s.status === "planning") return planEntities(s);
  const v = s; // the run as it stands
  const when = s.status === "complete" ? "at the end" : "now";
  const out: Entity[] = [];
  for (const g of v.generators) {
    const line = lineOf(v, g);
    const connected = usableKw(v, line) > 0;
    const empty = g.storeLeftKwh !== null && Math.floor(g.storeLeftKwh! / s.hoursPerTick) === 0;
    const left = g.storeLeftKwh;
    out.push({
      id: g.id, kind: "generator", label: g.name,
      summary:
        `${g.name} can make up to ${g.capacityKw} kW and feeds ${nameOf(v, line.to)} through ${line.name}; it is dispatched at ${g.dispatchKw} kW and gives ${g.outputKw} kW ${when}, ` +
        (g.storeKwh === null ? "with no limit on its energy." : `from a store that holds ${left} of ${g.storeKwh} kWh.`),
      status: g.outputKw > 0 ? "ok" : empty && connected && g.dispatchKw > 0 ? "critical" : "inactive",
      statusText: g.outputKw > 0 ? "● Running" : !connected ? "○ Disconnected" : g.dispatchKw === 0 ? "○ Idle" : "▲ Empty",
      facts: [
        { label: "Capacity", value: `${g.capacityKw} kW` },
        { label: "Dispatch", value: `${g.dispatchKw} kW` },
        { label: "Output", value: `${g.outputKw} kW` },
        { label: "Store", value: g.storeKwh === null ? "no limit" : `${left} of ${g.storeKwh} kWh` },
        { label: "Energy made", value: `${g.energyKwh} kWh` },
      ],
    });
  }
  for (const x of v.substations) {
    const feed = feedOf(v, x.id);
    const gens = v.generators.filter((g) => lineOf(v, g).to === x.id).map((g) => g.name);
    const sources = [...gens, ...(feed ? [`${feed.name} from ${nameOf(v, feed.from)}`] : [])];
    const loads = v.loads.filter((l) => l.at === x.id).map((l) => `${l.name} (${l.demandKw} kW)`);
    const onward = v.lines.filter((l) => l.from === x.id).map((l) => `${l.name} to ${nameOf(v, l.to)}`);
    out.push({
      id: x.id, kind: "substation", label: x.name,
      summary:
        `${x.name} is fed by ${sources.join(" and ") || "nothing"}; it supplies ${loads.join(" and ") || "no loads"}` +
        `${onward.length ? ` and passes power on through ${onward.join(" and ")}` : ""}, and it is ${x.live ? "live" : "dark"} ${when}.`,
      status: x.live ? "ok" : "critical",
      statusText: x.live ? "● Live" : "▲ Dark",
      facts: [
        { label: "Fed by", value: sources.join(", ") || "nothing" },
        { label: "Loads", value: loads.join(", ") || "none" },
        { label: "State", value: x.live ? "live" : "dark" },
      ],
    });
  }
  for (const l of v.lines) {
    const linked = v.link.lineId === l.id;
    const startLive = v.substations.find((x) => x.id === l.from)?.live ?? v.generators.some((g) => g.id === l.from && g.outputKw > 0);
    const cap = usableKw(v, l);
    const [status, statusText]: [Entity["status"], string] = !l.closed
      ? ["inactive", "○ Open"]
      : cap === 0
        ? ["critical", "▲ Failed"]
        : !startLive
          ? ["inactive", "○ Dark"]
          : l.flowKw === cap
            ? ["warning", "◆ Full"]
            : ["ok", "● Live"];
    out.push({
      id: l.id, kind: "line", label: l.name,
      summary:
        `${l.name} runs from ${nameOf(v, l.from)} to ${nameOf(v, l.to)} and is built for ${l.capacityKw} kW; it is ${l.closed ? "closed" : "open"}` +
        `${l.failed ? " and has failed, so by itself it carries nothing" : ""}${linked ? `, the spare link adds ${v.link.capacityKw} kW alongside it` : ""}, ` +
        `and it carries ${l.flowKw} of a possible ${cap} kW ${when}.`,
      status, statusText,
      facts: [
        { label: "From", value: nameOf(v, l.from) },
        { label: "To", value: nameOf(v, l.to) },
        { label: "Can carry", value: `${cap} kW` },
        { label: "Carries", value: `${l.flowKw} kW` },
        { label: "Switch", value: l.closed ? "closed" : "open" },
        { label: "Condition", value: l.failed ? (linked ? "failed, bridged by the spare link" : "failed") : "intact" },
      ],
    });
  }
  for (const l of v.loads) {
    const served = l.servedKw > 0;
    out.push({
      id: l.id, kind: "load", label: l.name,
      summary:
        `${l.name} at ${nameOf(v, l.at)} asks for ${l.demandKw} kW and has priority ${l.priority}${l.critical ? " (critical)" : ""}; it is switched ${l.on ? "on" : "off"} and ` +
        `${served ? `gets ${l.servedKw} kW` : "gets nothing"} ${when}${served ? "" : ` because ${whyText(v, l)}`}` +
        `${s.tick > 0 ? `; so far it has had power for ${l.hoursServed} of ${hoursText(s.tick * s.hoursPerTick)}` : ""}.`,
      status: served ? "ok" : l.on ? "critical" : "inactive",
      statusText: served ? "● Supplied" : l.on ? "▲ Unserved" : "○ Off",
      facts: [
        { label: "Demand", value: `${l.demandKw} kW` },
        { label: "Priority", value: `${l.priority}${l.critical ? " (critical)" : ""}` },
        { label: "Switch", value: l.on ? "on" : "off" },
        { label: "Power", value: `${l.servedKw} kW` },
        { label: "Hours with power", value: `${l.hoursServed} of ${s.tick * s.hoursPerTick}` },
        { label: "Energy received", value: `${l.energyKwh} kWh` },
      ],
    });
  }
  out.push(linkEntity(v));
  return out;
}

function explain(s: BlackoutState, scenario: Scenario, topic?: string): string[] {
  const v = shown(s);
  const elapsed = v.tick * v.hoursPerTick;
  const lines: string[] = [];
  if (!topic)
    lines.push(
      s.status === "planning"
        ? `This is ${firstTick(v)} of ${totalHours(v)} as planned. Later hours differ if a store runs out.`
        : `After ${elapsed} of ${hoursText(totalHours(v))}: ${sum(v.loads.map((l) => l.energyKwh))} kWh delivered to loads, ${v.surplusKwh} kWh generated and not used.`,
    );
  for (const l of topic ? v.loads.filter((x) => x.id === topic) : v.loads) {
    const to = l.missTick * v.hoursPerTick;
    if (l.hoursMissed === 0) lines.push(`${l.name}: supplied with ${l.demandKw} kW${s.status === "planning" ? "" : ` in all ${hoursText(elapsed)} so far`}.`);
    else if (s.status === "planning") lines.push(`${l.name}: no power, because ${whyText(v, l)}.`);
    else
      lines.push(
        `${l.name}: no power in ${l.hoursMissed} of ${hoursText(elapsed)}. ` +
          `In ${v.hoursPerTick === 1 ? `hour ${to}` : `hours ${to - v.hoursPerTick + 1} to ${to}`}, ${whyText(v, l)}.`,
      );
  }
  if (!topic) lines.push(...scenario.simplifications.map((x) => `Model note: ${x}`));
  return lines;
}

// ---------------------------------------------------------------- diagnostic signals

/** Classify the committed plan (see content: scenarios/foundry.json). Uses the plan and the starting stores only, so it reads the same at any tick. */
export function blackoutSignals(s: BlackoutState): GameplaySignal[] {
  const linked = s.lines.find((l) => l.id === s.link.lineId);
  const failedAbove = (l: BlackoutLine): boolean => {
    const f = feedOf(s, l.from);
    return f !== undefined && (f.failed || failedAbove(f));
  };
  let reroute: string;
  if (!s.lines.some((l) => l.failed)) reroute = "other";
  else if (!linked) reroute = "none";
  else if (failedAbove(linked)) reroute = "symptom";
  else reroute = linked.failed ? "root-cause" : "other";

  // Energy a store-limited generator is asked for over the whole interval, against what its store held at the start.
  const asked = s.generators
    .filter((g) => g.storeKwh !== null)
    .map((g) => ({ kwh: Math.min(g.dispatchKw, usableKw(s, lineOf(s, g))) * totalHours(s), store: g.storeKwh! }))
    .filter((x) => x.kwh > 0);
  const dispatch = asked.length === 0 ? "unused" : asked.some((x) => x.kwh > x.store) ? "outruns-store" : asked.some((x) => x.kwh * 10 >= x.store * 9) ? "sustained" : "light";

  // The first tick with full stores: does generation match what the switched-on loads can take?
  const first = tick({ ...s, tick: 0, generators: s.generators.map((g) => ({ ...g, storeLeftKwh: g.storeKwh })) }).state;
  const made = sum(first.generators.map((g) => g.outputKw));
  const balance = made === 0 ? "short" : first.surplusKw * 20 > made ? "excess" : first.loads.some((l) => l.on && l.servedKw === 0 && l.reason === "short") ? "short" : "matched";
  return [
    { signalId: "blackout.reroute", outcome: reroute },
    { signalId: "blackout.dispatch", outcome: dispatch },
    { signalId: "blackout.balance", outcome: balance },
  ];
}

function invariants(s: BlackoutState): string[] {
  const errs: string[] = [];
  const h = s.hoursPerTick;
  const elapsed = s.tick * h;
  if (s.tick < 0 || s.tick > s.maxTicks) errs.push("tick out of bounds");
  if (sum(s.generators.map((g) => g.outputKw)) !== sum(s.loads.map((l) => l.servedKw)) + s.surplusKw) errs.push("power conservation violated");
  if (sum(s.generators.map((g) => g.energyKwh)) !== sum(s.loads.map((l) => l.energyKwh)) + s.surplusKwh) errs.push("energy conservation violated");
  if (s.surplusKw < 0 || s.surplusKwh < 0) errs.push("negative surplus");
  if (s.link.lineId !== null && !s.lines.some((l) => l.id === s.link.lineId)) errs.push("spare link on an unknown line");
  for (const g of s.generators) {
    if (g.dispatchKw < 0 || g.dispatchKw > g.capacityKw) errs.push(`${g.id}: dispatch out of bounds`);
    if (g.outputKw < 0 || g.outputKw > g.dispatchKw) errs.push(`${g.id}: output out of bounds`);
    if (g.energyKwh > g.capacityKw * elapsed || g.hoursRun > elapsed) errs.push(`${g.id}: more energy or hours than the time allows`);
    if (g.storeKwh !== null && (g.storeLeftKwh === null || g.storeLeftKwh < 0 || g.storeLeftKwh + g.energyKwh !== g.storeKwh)) errs.push(`${g.id}: store drawn != energy made`);
    if (lineOf(s, g).flowKw !== g.outputKw) errs.push(`${g.id}: line flow != output`);
  }
  for (const l of s.lines) if (l.flowKw < 0 || l.flowKw > usableKw(s, l)) errs.push(`${l.id}: flow outside what the line can carry`);
  for (const x of s.substations) {
    const inflow = sum(s.lines.filter((l) => l.to === x.id).map((l) => l.flowKw));
    const outflow = sum(s.lines.filter((l) => l.from === x.id).map((l) => l.flowKw)) + sum(s.loads.filter((l) => l.at === x.id).map((l) => l.servedKw));
    if (inflow < outflow) errs.push(`${x.id}: more power leaves than arrives`);
    if (outflow > 0 && !x.live) errs.push(`${x.id}: a dark yard supplies power`);
  }
  // Surplus is exactly the power that arrives at yards and is not taken.
  const spilled = sum(s.lines.filter((l) => isSub(s, l.to)).map((l) => l.flowKw)) - sum(s.lines.filter((l) => isSub(s, l.from)).map((l) => l.flowKw)) - sum(s.loads.map((l) => l.servedKw));
  if (spilled !== s.surplusKw) errs.push("yard balances do not add up to the surplus");
  for (const l of s.loads) {
    if (l.servedKw !== 0 && l.servedKw !== l.demandKw) errs.push(`${l.id}: partly supplied`);
    if (l.servedKw > 0 && !l.on) errs.push(`${l.id}: supplied while switched off`);
    if (l.hoursServed + l.hoursMissed !== elapsed) errs.push(`${l.id}: hours do not add up`);
    if (l.energyKwh !== l.demandKw * l.hoursServed) errs.push(`${l.id}: energy != demand x hours`);
    if (!l.on && l.hoursServed > 0) errs.push(`${l.id}: has hours with power while switched off`);
  }
  return errs;
}

export const blackout: ScenarioModule<BlackoutState> = {
  kind: "blackout",
  init: initBlackout,
  domain,
  tick,
  metrics,
  entities,
  signals: blackoutSignals,
  signalOutcomes: {
    "blackout.reroute": ["root-cause", "symptom", "none", "other"],
    "blackout.dispatch": ["sustained", "outruns-store", "light", "unused"],
    "blackout.balance": ["matched", "excess", "short"],
  },
  explain,
  invariants,
};
