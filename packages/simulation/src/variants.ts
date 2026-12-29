// Practice crises with other numbers, made from a seed. The same seed always gives the same crisis. Every one is solved
// by the engine before it is offered: a plan is found first, and the goals are set from what that plan reaches, with
// some slack. They are practice only: never evidence about the learner, and never a milestone.
import type { Objective, Scenario } from "@aftermath/contracts";
import { evaluateObjectives, transition } from "./engine.js";
import { moduleFor } from "./registry.js";
import { mulberry32, randInt } from "./rng.js";
import type { AnyAction, BaseState } from "./types.js";

/** Changing how variants are made changes what a seed means, so it changes this. */
export const VARIANT_VERSION = 1;
/** The seeds the game offers. The tests solve every one of them. */
export const RELEASED_SEEDS = 24;

export const variantId = (baseId: string, seed: number): string => `${baseId}~${seed}`;
export const isPractice = (scenarioId: string): boolean => scenarioId.includes("~") && !/^city~\d+~\d+~\d+$/.test(scenarioId);

type Rand = () => number;
const oneOf = <T>(rand: Rand, xs: readonly T[]): T => xs[randInt(rand, 0, xs.length - 1)]!;
const n = (x: number): string => x.toLocaleString("en-US");

interface Draft {
  initialState: Record<string, unknown>;
  rules: Scenario["rules"];
  /** Plans to try, as lists of commands. */
  plans(): AnyAction[][];
  /** How good a finished plan is, or null when it breaks a rule that no goal may bend. */
  score(m: Record<string, number>): number | null;
  /** The words and goals, once the best plan's numbers are known. */
  finish(m: Record<string, number>): { briefing: string; goal: string; values: Record<string, number>; words: Record<string, string>; rules?: Scenario["rules"] };
}

function harvestDraft(rand: Rand, base: Scenario): Draft {
  const given = (base.initialState as { fields: { id: string; name: string; crop: string }[] }).fields;
  const [small, middle, large] = [randInt(rand, 3, 5) * 50, randInt(rand, 5, 7) * 50, randInt(rand, 8, 11) * 50];
  const demands = oneOf(rand, [[small!, middle!, large!], [middle!, small!, large!], [large!, small!, middle!], [small!, large!, middle!]]);
  const poor = randInt(rand, 0, 2);
  const fields = given.map((f, i) => {
    const need = demands[i]! / 10;
    const base10 = i === poor ? need - Math.max(5, Math.round((need * oneOf(rand, [0.3, 0.4, 0.5])) / 5) * 5) : need;
    return { id: f.id, name: f.name, crop: f.crop, waterDemand: demands[i]!, nutrientNeed: need, nutrientBase: base10, potentialYield: demands[i]! * 2 };
  });
  const demand = demands.reduce((a, b) => a + b, 0);
  const water = Math.round((demand * oneOf(rand, [0.8, 0.85, 0.9, 0.95])) / 50) * 50;
  const short = fields[poor]!.nutrientNeed - fields[poor]!.nutrientBase;
  const compost = short + oneOf(rand, [0, 5]);
  return {
    initialState: { reservoir: { capacity: Math.max(1000, water), volume: water }, compost: { available: compost }, fields },
    rules: { ticksPerSeason: 10, harvestTarget: 0 },
    plans: () => [
      [
        ...fields.map((f) => ({ type: "allocate", fieldId: f.id, liters: Math.floor((f.waterDemand * water) / demand / 10) * 10 })),
        { type: "compost", fieldId: fields[poor]!.id, units: short },
      ],
    ],
    score: (m) => (m.runoff === 0 && m.minFieldPct! >= 75 ? m.totalYield! : null),
    finish: (m) => {
      const target = Math.floor((m.totalYield! * 0.96) / 50) * 50;
      return {
        briefing: `The numbers have changed. The reservoir holds ${n(water)} litres and the store ${compost} compost units. The terraces need ${fields.map((f) => `${f.waterDemand} L (${f.name})`).join(", ")}, and ${fields[poor]!.name} is short of nutrients. Harvest at least ${n(target)} kg, let no crop fail, and waste no water.`,
        goal: `Share ${n(water)} litres and ${compost} compost units among three terraces to harvest at least ${n(target)} kg.`,
        values: { "o.feed": target },
        words: { "o.feed": `Harvest at least ${n(target)} kg.` },
        rules: { ticksPerSeason: 10, harvestTarget: target },
      };
    },
  };
}

function exchangeDraft(rand: Rand, base: Scenario): Draft {
  type Good = { id: string; name: string; listPrice: number; unitCost: number; baseDemand: number; priceStep: number; demandMin: number; demandMax: number; stock: number };
  const half = rand() < 0.5;
  const [cut, back, opening] = half ? [50, 100, 1] : [20, 25, 2];
  const days = randInt(rand, 5, 6);
  const goods = (base.initialState as { goods: Good[] }).goods.map((g) => {
    const price = g.id === "bread" ? oneOf(rand, half ? [20, 30] : [20, 25, 30]) : g.id === "candles" ? oneOf(rand, [40, 50, 60]) : oneOf(rand, [100, 120]);
    const cost = g.id === "bread" ? price - oneOf(rand, [8, 10]) : g.id === "candles" ? price / 2 : price - oneOf(rand, [10, 20]);
    return { ...g, listPrice: price, unitCost: cost, baseDemand: g.id === "bread" ? randInt(rand, 8, 12) : g.id === "candles" ? randInt(rand, 5, 7) : 2, priceStep: g.id === "bread" ? g.priceStep : price / 10, stock: g.id === "candles" ? randInt(rand, 0, 4) : 0 };
  });
  const [bread, candles, blankets] = goods as [Good, Good, Good];
  const reserve = oneOf(rand, [100, 150, 200]);
  const wanted = bread.baseDemand * days * bread.unitCost + candles.baseDemand * days * candles.unitCost + 6 * blankets.unitCost;
  const budget = reserve + Math.round((wanted * oneOf(rand, [0.7, 0.75, 0.8])) / 50) * 50;
  const unmetMax = 10;
  return {
    initialState: { budget, goods },
    rules: { days, openingDays: opening, openingCutPct: cut, minChangePct: -50, maxChangePct: 150, reserve, staple: "bread", stapleUnmetMax: unmetMax },
    plans: () => {
      const out: AnyAction[][] = [];
      const most = bread.baseDemand * days + 20;
      for (let b = Math.max(0, most - 40); b <= most; b += 5)
        for (let c = 0; c <= candles.baseDemand * days + 10; c += 4) {
          const left = budget - reserve - b * bread.unitCost - c * candles.unitCost;
          if (left < 0) continue;
          for (const k of [0, 3, 6]) if (k * blankets.unitCost <= left) out.push([{ type: "produce", goodId: "bread", units: b }, { type: "produce", goodId: "candles", units: c }, { type: "produce", goodId: "blankets", units: k }, { type: "reprice", percent: back }]);
        }
      return out;
    },
    score: (m) => (m.priceGap === 0 && m.heldBack! >= reserve && m["good:bread:unmet"]! <= unmetMax ? m.profit! : null),
    finish: (m) => {
      const target = Math.floor((m.profit! * 0.9) / 50) * 50;
      const from = opening + 1;
      return {
        briefing: `The numbers have changed. You have ${n(budget)} credits and ${days} market days. Every price is ${cut}% below its list price ${opening === 1 ? "on day 1" : `on days 1 to ${opening}`}. Decide how much to make of each good and by what percent the opening prices change from day ${from}. The council asks for a profit of at least ${n(target)} credits, no more than ${unmetMax} loaves of bread demand left unmet, at least ${reserve} credits held back, and every good back at its list price from day ${from}.`,
        goal: `Spend up to ${n(budget)} credits to earn a profit of at least ${n(target)} credits, and return every price to its list price from day ${from}.`,
        values: { "o.profit": target, "o.bread": unmetMax, "o.reserve": reserve },
        words: { "o.profit": `Earn a profit of at least ${n(target)} credits over the ${days} days.`, "o.bread": `Let no more than ${unmetMax} loaves of bread demand go unmet.`, "o.reserve": `Hold back at least ${reserve} credits of the budget.`, "o.list-price": `From day ${from}, sell every good at its list price again.` },
      };
    },
  };
}

function blackoutDraft(rand: Rand, base: Scenario): Draft {
  type Night = { generators: { id: string; capacityKw: number; storeKwh: number | null; dispatchKw: number }[]; substations: unknown[]; lines: { id: string; capacityKw: number; failed: boolean }[]; loads: { id: string; demandKw: number; critical: boolean }[] };
  const from = base.initialState as Night;
  const hours = randInt(rand, 5, 8);
  const [clinic, pump, homes, workshop] = [randInt(rand, 2, 4) * 5, randInt(rand, 4, 6) * 5, randInt(rand, 4, 7) * 5, randInt(rand, 4, 7) * 5];
  const demand: Record<string, number> = { clinic: clinic!, pump: pump!, homes: homes!, workshop: workshop! };
  const asked = clinic! + pump! + homes! + workshop!;
  const turbine = Math.round((asked * oneOf(rand, [0.5, 0.55, 0.6])) / 5) * 5;
  const diesel = oneOf(rand, [30, 35, 40]);
  // Enough fuel for part of the night only: the trap of the Foundry is that power is not energy.
  const store = oneOf(rand, [15, 20, 25]) * hours;
  const failed = oneOf(rand, ["L2", "L3"]);
  const cap: Record<string, number> = { L1: turbine + 10, L2: pump! + clinic! + homes! + oneOf(rand, [-10, 5]), L3: clinic! + homes!, L4: diesel };
  const link = Math.max(clinic! + pump!, oneOf(rand, [40, 45, 50]));
  const loads = from.loads.map((l) => ({ ...l, demandKw: demand[l.id]!, on: true }));
  const spare = loads.filter((l) => !l.critical).map((l) => l.id);
  return {
    initialState: {
      ...from,
      generators: from.generators.map((g) => (g.id === "G1" ? { ...g, capacityKw: turbine, dispatchKw: turbine } : { ...g, capacityKw: diesel, storeKwh: store, dispatchKw: 0 })),
      lines: from.lines.map((l) => ({ ...l, capacityKw: cap[l.id]!, failed: l.id === failed })),
      loads,
    },
    rules: { ...base.rules, ticks: hours, hoursPerTick: 1, linkKw: link, energyTargetKwh: 0, surplusLimitKwh: 20 },
    plans: () => {
      const out: AnyAction[][] = [];
      for (const lineId of ["L2", "L3"])
        for (const off of [[], [spare[0]!], [spare[1]!], spare])
          for (let kw = 0; kw <= Math.min(diesel, store / hours); kw += 5)
            for (const t of [turbine, turbine - 5, turbine - 10])
              out.push([{ type: "bridge", lineId }, { type: "closeLine", lineId: "L4" }, { type: "dispatch", generatorId: "G1", kw: t }, { type: "dispatch", generatorId: "G2", kw }, ...off.map((loadId) => ({ type: "shed", loadId }))]);
      return out;
    },
    score: (m) => (m.criticalHoursMissed === 0 && m.brokenPromiseHours === 0 && m.surplusKwh! <= 20 ? m.servedKwh! : null),
    finish: (m) => {
      const target = Math.floor((m.servedKwh! * 0.95) / 10) * 10;
      return {
        briefing: `Another storm, and the numbers have changed. The line from ${failed === "L2" ? "North yard to Mill yard" : "Mill yard to South yard"} has failed. The hill turbine gives up to ${turbine} kW. The diesel set gives up to ${diesel} kW from a store of ${store} kWh, and the night lasts ${hours} hours. The loads ask for ${asked} kW: the clinic ${clinic} kW, the water pump ${pump} kW, the homes ${homes} kW and the workshop ${workshop} kW. The spare link adds ${link} kW alongside one line. The clinic and the pump need power in every hour, every load you switch on must keep its power, at least ${target} kWh must reach the loads, and no more than 20 kWh may be left unused.`,
        goal: `Keep the clinic and the water pump supplied for ${hours} hours and deliver at least ${target} kWh.`,
        values: { "o.energy": target },
        words: { "o.promise": `Every load you switch on keeps its power for all ${hours} hours.`, "o.energy": `Deliver at least ${target} kWh to the loads over the ${hours} hours.` },
        rules: { ...base.rules, ticks: hours, hoursPerTick: 1, linkKw: link, energyTargetKwh: target, surplusLimitKwh: 20 },
      };
    },
  };
}

const DRAFTS: Partial<Record<Scenario["kind"], (rand: Rand, base: Scenario) => Draft>> = { harvest: harvestDraft, exchange: exchangeDraft, blackout: blackoutDraft };

/** Run a plan to the end. Null when the engine refuses any part of it. */
export function playPlan(scenario: Scenario, plan: readonly AnyAction[]): BaseState | null {
  const mod = moduleFor(scenario);
  let state = mod.init(scenario);
  for (const action of [...plan, { type: "run" }]) {
    const r = transition(mod, scenario, state, action);
    if (!r.ok) return null;
    state = r.state;
  }
  return state;
}

export interface Variant {
  scenario: Scenario;
  /** A plan that meets every goal. For the tests: the game never shows it. */
  witness: AnyAction[];
}

/** The practice crisis for a seed. A draft that no plan solves is thrown away and the next one drawn, always in the same order. */
export function makeVariant(base: Scenario, seed: number): Variant {
  const make = DRAFTS[base.kind];
  if (!make || base.variantOf) throw new Error(`no variants of ${base.id}`);
  if (!Number.isSafeInteger(seed) || seed < 1) throw new Error(`variant seed must be a whole number from 1, not ${seed}`);
  const rand = mulberry32(base.seed * 1000 + seed);
  for (let i = 0; i < 40; i++) {
    const draft = make(rand, base);
    const bare: Scenario = { ...base, id: variantId(base.id, seed), variantOf: base.id, version: VARIANT_VERSION, seed, initialState: draft.initialState, rules: draft.rules };
    let best: { plan: AnyAction[]; score: number; m: Record<string, number> } | null = null;
    for (const plan of draft.plans()) {
      const end = playPlan(bare, plan);
      if (!end) continue;
      const m = moduleFor(bare).metrics(end);
      const score = draft.score(m);
      if (score !== null && score > 0 && (!best || score > best.score)) best = { plan, score, m };
    }
    if (!best) continue;
    const done = draft.finish(best.m);
    const objectives: Objective[] = base.objectives.map((o) => ({ ...o, value: done.values[o.id] ?? o.value, description: done.words[o.id] ?? o.description }));
    const { network: _, ...descriptions } = base.accessibleDescriptions;
    const scenario: Scenario = { ...bare, title: `Practice ${seed}: ${base.title.split(": ")[1] ?? base.title}`, briefing: done.briefing, objectives, rules: done.rules ?? draft.rules, accessibleDescriptions: { ...descriptions, goal: done.goal } };
    const end = playPlan(scenario, best.plan)!;
    if (evaluateObjectives(moduleFor(scenario), scenario, end).every((o) => o.met)) return { scenario, witness: best.plan };
  }
  throw new Error(`no solvable variant of ${base.id} for seed ${seed}`);
}
