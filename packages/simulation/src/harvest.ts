import type { Scenario } from "@aftermath/contracts";
import { isInt, reject } from "./engine.js";
import type { AnyAction, BaseState, DomainEvent, Entity, GameplaySignal, ScenarioModule } from "./types.js";

/**
 * Harvest: a reservoir feeds fields with unequal water demand; one field is short of nutrients.
 * Yield (authored simplification, not an agronomic forecast):
 *   yield = floor(potential * min(waterSat, nutrientSat))
 *   waterSat = min(waterUsed, demand) / demand, nutrientSat = min(base + compost, need) / need
 * Water delivered beyond demand is runoff: it gives no extra growth.
 * Water is delivered evenly over the season in integer litres; the remainder is
 * spread so that cumulative delivery after tick t is floor(alloc * t / T).
 */

export interface Field {
  id: string;
  name: string;
  crop: string;
  waterDemand: number;
  nutrientNeed: number;
  nutrientBase: number;
  potentialYield: number;
  waterAllocated: number;
  compostAllocated: number;
  waterDelivered: number;
  waterUsed: number;
  runoff: number;
  progress: number;
}

export interface HarvestState extends BaseState {
  kind: "harvest";
  reservoir: { capacity: number; initial: number; volume: number };
  compost: { initial: number; available: number };
  fields: Field[];
}

interface FieldInit {
  id: string;
  name: string;
  crop: string;
  waterDemand: number;
  nutrientNeed: number;
  nutrientBase: number;
  potentialYield: number;
}

export function initHarvest(scenario: Scenario): HarvestState {
  const init = scenario.initialState as {
    reservoir: { capacity: number; volume: number };
    compost: { available: number };
    fields: FieldInit[];
  };
  const ticks = Number(scenario.rules.ticksPerSeason);
  if (!isInt(ticks) || ticks < 1) throw new Error("harvest: rules.ticksPerSeason must be a positive integer");
  for (const f of init.fields) {
    for (const k of ["waterDemand", "nutrientNeed", "nutrientBase", "potentialYield"] as const) {
      if (!isInt(f[k]) || f[k] < 0) throw new Error(`harvest: field ${f.id}.${k} must be a non-negative integer`);
    }
    if (f.waterDemand === 0 || f.nutrientNeed === 0) throw new Error(`harvest: field ${f.id} demand and need must be > 0`);
  }
  return {
    kind: "harvest",
    scenarioId: scenario.id,
    scenarioVersion: scenario.version,
    seed: scenario.seed,
    tick: 0,
    maxTicks: ticks,
    status: "planning",
    paused: false,
    predictions: [],
    resolved: [],
    inspected: [],
    reservoir: { capacity: init.reservoir.capacity, initial: init.reservoir.volume, volume: init.reservoir.volume },
    compost: { initial: init.compost.available, available: init.compost.available },
    fields: init.fields.map((f) => ({
      ...f,
      waterAllocated: 0,
      compostAllocated: 0,
      waterDelivered: 0,
      waterUsed: 0,
      runoff: 0,
      progress: 0,
    })),
  };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const totalAllocated = (s: HarvestState) => sum(s.fields.map((f) => f.waterAllocated));
export const totalCompost = (s: HarvestState) => sum(s.fields.map((f) => f.compostAllocated));

/** Limiting satisfaction as an exact fraction [num, den]. */
export function limitingFraction(f: Pick<Field, "waterDemand" | "nutrientNeed" | "nutrientBase" | "compostAllocated">, water: number): [number, number] {
  const w: [number, number] = [Math.min(water, f.waterDemand), f.waterDemand];
  const n: [number, number] = [Math.min(f.nutrientBase + f.compostAllocated, f.nutrientNeed), f.nutrientNeed];
  return w[0] * n[1] <= n[0] * w[1] ? w : n;
}

export const limitingFactor = (f: Field, water = f.waterAllocated): "water" | "nutrients" | "none" => {
  const ws = Math.min(water, f.waterDemand) * f.nutrientNeed;
  const ns = Math.min(f.nutrientBase + f.compostAllocated, f.nutrientNeed) * f.waterDemand;
  if (ws === ns) return ws === f.waterDemand * f.nutrientNeed ? "none" : "water";
  return ws < ns ? "water" : "nutrients";
};

/** Final yield for a field if the plan runs to completion. */
export function projectedYield(f: Field): number {
  const [num, den] = limitingFraction(f, f.waterAllocated);
  return Math.floor((f.potentialYield * num) / den);
}

function domain(state: HarvestState, action: AnyAction): ReturnType<ScenarioModule<HarvestState>["domain"]> {
  if (action.type !== "allocate" && action.type !== "compost" && action.type !== "clear") return null;
  if (state.status !== "planning") return reject(state, "wrong-phase", "Allocations are fixed once the season starts. Reset to change them.");
  if (action.type === "clear") {
    return {
      ok: true,
      state: {
        ...state,
        compost: { ...state.compost, available: state.compost.initial },
        fields: state.fields.map((f) => ({ ...f, waterAllocated: 0, compostAllocated: 0 })),
      },
      events: [{ type: "cleared", tick: state.tick, data: {} }],
    };
  }
  const field = state.fields.find((f) => f.id === action.fieldId);
  if (!field) return reject(state, "unknown-target", `No field ${String(action.fieldId)}.`);
  if (action.type === "allocate") {
    const liters = action.liters;
    if (!isInt(liters) || liters < 0) return reject(state, "bad-params", "Water must be a whole number of litres, 0 or more.");
    const others = totalAllocated(state) - field.waterAllocated;
    if (others + liters > state.reservoir.volume)
      return reject(
        state,
        "insufficient-resource",
        `The reservoir holds ${state.reservoir.volume} L; ${others} L is already allocated, so ${field.name} can get at most ${state.reservoir.volume - others} L.`,
      );
    return {
      ok: true,
      state: { ...state, fields: state.fields.map((f) => (f.id === field.id ? { ...f, waterAllocated: liters } : f)) },
      events: [{ type: "allocated", tick: state.tick, data: { fieldId: field.id, liters } }],
    };
  }
  const units = action.units;
  if (!isInt(units) || units < 0) return reject(state, "bad-params", "Compost must be a whole number of units, 0 or more.");
  const others = totalCompost(state) - field.compostAllocated;
  if (others + units > state.compost.initial)
    return reject(state, "insufficient-resource", `Only ${state.compost.initial - others} compost units are left for ${field.name}.`);
  return {
    ok: true,
    state: {
      ...state,
      compost: { ...state.compost, available: state.compost.initial - others - units },
      fields: state.fields.map((f) => (f.id === field.id ? { ...f, compostAllocated: units } : f)),
    },
    events: [{ type: "composted", tick: state.tick, data: { fieldId: field.id, units } }],
  };
}

function tick(state: HarvestState): { state: HarvestState; events: DomainEvent[] } {
  const t = state.tick + 1;
  const T = state.maxTicks;
  let drawn = 0;
  const events: DomainEvent[] = [];
  const fields = state.fields.map((f) => {
    const cumulative = Math.floor((f.waterAllocated * t) / T);
    const delivered = cumulative - f.waterDelivered;
    drawn += delivered;
    const used = Math.min(cumulative, f.waterDemand);
    const runoff = cumulative - used;
    // Growth accrues with water used so far; the nutrient cap applies throughout.
    const [num, den] = limitingFraction(f, used);
    const progress = Math.floor((f.potentialYield * num) / den);
    if (runoff > f.runoff && f.runoff === 0)
      events.push({ type: "runoff-started", tick: t, data: { fieldId: f.id, liters: runoff } });
    return { ...f, waterDelivered: cumulative, waterUsed: used, runoff, progress };
  });
  return { state: { ...state, fields, reservoir: { ...state.reservoir, volume: state.reservoir.volume - drawn } }, events };
}

function metrics(s: HarvestState): Record<string, number> {
  const m: Record<string, number> = {
    totalYield: sum(s.fields.map((f) => f.progress)),
    projectedYield: sum(s.fields.map(projectedYield)),
    runoff: sum(s.fields.map((f) => f.runoff)),
    projectedRunoff: sum(s.fields.map((f) => Math.max(0, f.waterAllocated - f.waterDemand))),
    reservoirRemaining: s.reservoir.volume,
    waterAllocated: totalAllocated(s),
    compostUsed: totalCompost(s),
  };
  for (const f of s.fields) {
    m[`field:${f.id}:yield`] = f.progress;
    m[`field:${f.id}:projectedYield`] = projectedYield(f);
  }
  // Lowest share of potential across fields, in whole percent (fairness lens).
  m.minFieldPct = Math.min(...s.fields.map((f) => Math.floor((projectedYield(f) * 100) / f.potentialYield)));
  return m;
}

function entities(s: HarvestState): Entity[] {
  const r = s.reservoir;
  const pct = Math.round((r.volume * 100) / r.capacity);
  const out: Entity[] = [
    {
      id: "reservoir",
      kind: "reservoir",
      label: "Reservoir",
      summary: `Reservoir holds ${r.volume} of ${r.capacity} litres (${pct}%). ${totalAllocated(s)} L allocated, ${r.initial - totalAllocated(s)} L unallocated.`,
      status: pct < 20 ? "critical" : pct < 50 ? "warning" : "ok",
      statusText: pct < 20 ? "▲ Low" : pct < 50 ? "◆ Falling" : "● Stable",
      facts: [
        { label: "Volume", value: `${r.volume} L` },
        { label: "Allocated", value: `${totalAllocated(s)} L` },
      ],
    },
    {
      id: "compost",
      kind: "store",
      label: "Compost store",
      summary: `Compost store: ${s.compost.available} of ${s.compost.initial} nutrient units unassigned.`,
      status: "ok",
      statusText: "● Available",
      facts: [{ label: "Unassigned", value: `${s.compost.available} units` }],
    },
  ];
  for (const f of s.fields) {
    const nutrients = f.nutrientBase + f.compostAllocated;
    const given =
      `${f.name} (${f.crop}) needs ${f.waterDemand} L of water and ${f.nutrientNeed} nutrient units for a full harvest of ${f.potentialYield} kg; ` +
      `it has ${f.waterAllocated} L allocated and ${nutrients} nutrient units.`;
    const givenFacts = [
      { label: "Water allocated", value: `${f.waterAllocated} L` },
      { label: "Water demand", value: `${f.waterDemand} L` },
      { label: "Nutrients", value: `${nutrients} / ${f.nutrientNeed} units` },
      { label: "Full harvest", value: `${f.potentialYield} kg` },
    ];
    if (s.status === "planning") {
      // Before the season runs a field states what is given and what was chosen, never the model's projection:
      // the learner predicts the outcome first.
      out.push({ id: f.id, kind: "field", label: f.name, summary: given, status: "inactive", statusText: "○ Waiting", facts: givenFacts });
      continue;
    }
    const limit = limitingFactor(f);
    const proj = projectedYield(f);
    const pctPot = Math.floor((proj * 100) / f.potentialYield);
    const done = s.status === "complete";
    out.push({
      id: f.id,
      kind: "field",
      label: f.name,
      summary:
        `${given} ` +
        (limit === "none" ? "Neither water nor nutrients limit it. " : `Growth is limited by ${limit}. `) +
        (done ? `Harvest ${f.progress} of ${f.potentialYield} kg.` : `${f.progress} kg grown so far, heading for ${proj} of ${f.potentialYield} kg.`) +
        (f.waterAllocated > f.waterDemand ? ` ${f.waterAllocated - f.waterDemand} L ${done ? "ran" : "runs"} off unused.` : ""),
      status: pctPot >= 90 ? "ok" : pctPot >= 50 ? "warning" : "critical",
      statusText: pctPot >= 90 ? "● Thriving" : pctPot >= 50 ? "◆ Stressed" : "▲ Failing",
      facts: [
        ...givenFacts,
        { label: "Limiting factor", value: limit },
        { label: "Harvest", value: `${f.progress} kg` },
        { label: "Runoff", value: `${f.runoff} L` },
      ],
    });
  }
  return out;
}

const sumDelivered = (s: HarvestState) => sum(s.fields.map((f) => f.waterDelivered));

/** Classify the committed plan into diagnostic signal outcomes (see content/scenarios/harvest.json). */
export function harvestSignals(s: HarvestState): GameplaySignal[] {
  const fields = s.fields;
  const total = totalAllocated(s);
  const demandSum = sum(fields.map((f) => f.waterDemand));
  // The season's starting volume, not what is left: the plan reads the same before, during and after the run.
  const usable = Math.min(s.reservoir.initial, demandSum);
  const mean = total / fields.length;
  const isEqual = total > 0 && fields.every((f) => Math.abs(f.waterAllocated - mean) <= Math.max(5, mean * 0.03));
  const isProportional = fields.every(
    (f) => Math.abs(f.waterAllocated - (f.waterDemand * usable) / demandSum) <= Math.max(5, f.waterDemand * 0.05),
  );
  const over = fields.some((f) => f.waterAllocated > f.waterDemand * 1.05);
  let allocation: string;
  if (isProportional) allocation = "proportional";
  else if (isEqual) allocation = "equal";
  else if (over) allocation = "over-demand";
  else if (total < usable * 0.9) allocation = "under-total";
  else allocation = "other";

  const deficit = fields.filter((f) => f.nutrientBase < f.nutrientNeed);
  const compostTotal = totalCompost(s);
  let compost: string;
  if (deficit.length === 0) compost = "other";
  else if (compostTotal === 0) compost = "none";
  else {
    const toDeficit = sum(deficit.map((f) => f.compostAllocated));
    const recipients = fields.filter((f) => f.compostAllocated > 0).length;
    compost = toDeficit * 10 >= compostTotal * 8 ? "limiting-field" : recipients >= 2 ? "spread" : "other";
  }
  return [
    { signalId: "harvest.allocation", outcome: allocation },
    { signalId: "harvest.compost", outcome: compost },
  ];
}

function explain(s: HarvestState, scenario: Scenario, topic?: string): string[] {
  const lines: string[] = [];
  const fields = topic ? s.fields.filter((f) => f.id === topic) : s.fields;
  for (const f of fields) {
    const water = Math.min(f.waterAllocated, f.waterDemand);
    const nutrients = Math.min(f.nutrientBase + f.compostAllocated, f.nutrientNeed);
    const wPct = Math.floor((water * 100) / f.waterDemand);
    const nPct = Math.floor((nutrients * 100) / f.nutrientNeed);
    const limit = limitingFactor(f);
    lines.push(
      `${f.name}: water covers ${wPct}% of demand, nutrients cover ${nPct}% of need. ` +
        (limit === "none"
          ? `Both are fully met, so it reaches its potential of ${f.potentialYield} kg.`
          : `The smaller share (${Math.min(wPct, nPct)}%, ${limit}) sets growth, so the harvest is about ${projectedYield(f)} kg.`) +
        (f.waterAllocated > f.waterDemand ? ` Extra water above ${f.waterDemand} L runs off and adds nothing.` : ""),
    );
  }
  if (!topic) lines.push(...scenario.simplifications.map((x) => `Model note: ${x}`));
  return lines;
}

function invariants(s: HarvestState): string[] {
  const errs: string[] = [];
  const delivered = sumDelivered(s);
  if (s.reservoir.volume + delivered !== s.reservoir.initial) errs.push("water conservation violated");
  if (s.reservoir.volume < 0) errs.push("negative reservoir");
  if (totalAllocated(s) > s.reservoir.initial) errs.push("over-allocation");
  if (totalCompost(s) + s.compost.available !== s.compost.initial) errs.push("compost conservation violated");
  for (const f of s.fields) {
    if (f.waterUsed + f.runoff !== f.waterDelivered) errs.push(`${f.id}: used + runoff != delivered`);
    if (f.waterUsed > f.waterDemand) errs.push(`${f.id}: used above demand`);
    if (f.progress > f.potentialYield || f.progress < 0) errs.push(`${f.id}: progress out of bounds`);
    if (f.waterDelivered > f.waterAllocated) errs.push(`${f.id}: delivered above allocation`);
  }
  return errs;
}

export const harvest: ScenarioModule<HarvestState> = {
  kind: "harvest",
  init: initHarvest,
  domain,
  tick,
  metrics,
  entities,
  signals: harvestSignals,
  signalOutcomes: {
    "harvest.allocation": ["proportional", "equal", "over-demand", "under-total", "other"],
    "harvest.compost": ["limiting-field", "spread", "none", "other"],
  },
  explain,
  invariants,
};
