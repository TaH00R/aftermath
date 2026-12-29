// The city as one system: power runs the pump, water becomes food a week later, spare food is sold, the credits
// repair the grid, and a repaired line carries power from the week after. Six weeks, whole numbers, no chance.
// The rules, their units and their lags are in docs/CITY_SYSTEM.md.
//
// The app registers this module itself (apps/web/src/content.ts). The API and the parity vectors cover the three
// district crises only, and authored content cannot ask for this kind.
import type { Scenario } from "@aftermath/contracts";
import { isInt, reject } from "./engine.js";
import type { AnyAction, BaseState, DomainEvent, Entity, ScenarioModule, TransitionResult } from "./types.js";

export const CITY = {
  weeks: 6,
  /** Always served first. */
  clinicKw: 10,
  pumpMaxKw: 50,
  marketMaxKw: 40,
  litresPerKw: 10,
  /** Kilograms of food from a litre of water, one week later. The same as the Fields: 2 kg per litre. */
  kgPerLitre: 2,
  eatenKg: 400,
  /** What the market can sell in a week for each kW it has. */
  soldKgPerKw: 10,
  kgPerCredit: 2,
  lineCredits: 100,
  lineKw: 10,
  linesPerWeek: 2,
  waterL: 2000,
  goalKw: 80,
  goalFoodKg: 400,
  goalWaterL: 400,
} as const;

/** What the city starts with. Each amount comes from one district and stays inside its bounds. */
export interface CityStart {
  foodKg: number;
  powerKw: number;
  credits: number;
}
export const START_BOUNDS = { foodKg: [600, 1000], powerKw: [40, 50], credits: [50, 150] } as const;
/** The start of a practice run, and the lowest a real one can have. */
export const LOWEST_START: CityStart = { foodKg: START_BOUNDS.foodKg[0], powerKw: START_BOUNDS.powerKw[0], credits: START_BOUNDS.credits[0] };

const within = (x: number, [lo, hi]: readonly [number, number], step: number): number => Math.min(hi, Math.max(lo, Math.round(x / step) * step));
/** How three district results become a start: half the harvest, the mean power delivered less what the yards keep, a tenth of the profit. */
export const startFrom = (r: { harvestKg: number; servedKw: number; profit: number }): CityStart => ({
  foodKg: within(r.harvestKg / 2, START_BOUNDS.foodKg, 50),
  powerKw: within(r.servedKw - 20, START_BOUNDS.powerKw, 5),
  credits: within(r.profit / 10, START_BOUNDS.credits, 10),
});

export interface Week {
  pumpKw: number;
  marketKw: number;
  pumpedL: number;
  arrivedKg: number;
  hungryKg: number;
  soldKg: number;
  earned: number;
  lines: number;
}

export interface NexusState extends BaseState {
  kind: "nexus";
  start: CityStart;
  /** Settings. They hold from week to week until they are changed. */
  pumpKw: number;
  marketKw: number;
  lines: number;
  /** Stocks. */
  powerKw: number;
  waterL: number;
  foodKg: number;
  credits: number;
  /** Pumped last week, food this week. */
  growingL: number;
  weeks: Week[];
}

export const spareKw = (s: NexusState): number => s.powerKw - CITY.clinicKw - s.pumpKw - s.marketKw;
const total = (s: NexusState, key: keyof Week): number => s.weeks.reduce((a, w) => a + w[key], 0);

function init(scenario: Scenario): NexusState {
  const start = scenario.initialState as unknown as CityStart;
  for (const key of ["foodKg", "powerKw", "credits"] as const) {
    const [lo, hi] = START_BOUNDS[key];
    if (!isInt(start[key]) || start[key] < lo || start[key] > hi) throw new Error(`nexus: ${key} must be a whole number from ${lo} to ${hi}`);
  }
  return {
    kind: "nexus", scenarioId: scenario.id, scenarioVersion: scenario.version, seed: scenario.seed,
    tick: 0, maxTicks: CITY.weeks, status: "planning", paused: false, predictions: [], resolved: [], inspected: [],
    start: { foodKg: start.foodKg, powerKw: start.powerKw, credits: start.credits },
    pumpKw: 0, marketKw: 0, lines: 0, powerKw: start.powerKw, waterL: CITY.waterL, foodKg: start.foodKg, credits: start.credits, growingL: 0, weeks: [],
  };
}

function domain(state: NexusState, action: AnyAction): TransitionResult<NexusState> | null {
  if (action.type !== "share" && action.type !== "repairs" && action.type !== "clear") return null;
  if (state.status === "complete") return reject(state, "wrong-phase", "The six weeks are over. Start over to change the plan.");
  if (action.type === "clear") return { ok: true, state: { ...state, pumpKw: 0, marketKw: 0, lines: 0 }, events: [{ type: "cleared", tick: state.tick, data: {} }] };
  if (action.type === "repairs") {
    if (!isInt(action.lines) || action.lines < 0 || action.lines > CITY.linesPerWeek) return reject(state, "out-of-bounds", `The crew can repair 0 to ${CITY.linesPerWeek} lines a week.`);
    return { ok: true, state: { ...state, lines: action.lines }, events: [{ type: "repairs-set", tick: state.tick, data: { lines: action.lines } }] };
  }
  if (action.to !== "pump" && action.to !== "market") return reject(state, "unknown-target", `Power cannot be sent to ${String(action.to)}.`);
  const key = action.to === "pump" ? "pumpKw" : "marketKw";
  const max = action.to === "pump" ? CITY.pumpMaxKw : CITY.marketMaxKw;
  const { kw } = action;
  if (!isInt(kw) || kw < 0) return reject(state, "bad-params", "Power must be a whole number of kW, 0 or more.");
  if (kw > max) return reject(state, "out-of-bounds", `The ${action.to} can use at most ${max} kW.`);
  const free = spareKw(state) + state[key];
  if (kw > free) return reject(state, "insufficient-resource", `The grid gives ${state.powerKw} kW and the clinic takes ${CITY.clinicKw} kW first, so the ${action.to} can get at most ${free} kW.`);
  return { ok: true, state: { ...state, [key]: kw }, events: [{ type: "shared", tick: state.tick, data: { to: action.to, kw } }] };
}

/** One week, in this order: last week's water arrives as food, people eat, the market sells, the pump runs, lines are repaired. */
function tick(s: NexusState): { state: NexusState; events: DomainEvent[] } {
  const t = s.tick + 1;
  const arrivedKg = s.growingL * CITY.kgPerLitre;
  const larder = s.foodKg + arrivedKg;
  const eaten = Math.min(CITY.eatenKg, larder);
  const soldKg = Math.min(s.marketKw * CITY.soldKgPerKw, larder - eaten);
  const earned = Math.floor(soldKg / CITY.kgPerCredit);
  const pumpedL = Math.min(s.pumpKw * CITY.litresPerKw, s.waterL);
  const purse = s.credits + earned;
  const lines = Math.min(s.lines, Math.floor(purse / CITY.lineCredits));
  const week: Week = { pumpKw: s.pumpKw, marketKw: s.marketKw, pumpedL, arrivedKg, hungryKg: CITY.eatenKg - eaten, soldKg, earned, lines };
  const events: DomainEvent[] = [];
  if (week.hungryKg > 0) events.push({ type: "hungry", tick: t, data: { kg: week.hungryKg } });
  if (lines > 0) events.push({ type: "lines-repaired", tick: t, data: { lines } });
  return {
    state: {
      ...s,
      waterL: s.waterL - pumpedL,
      growingL: pumpedL,
      foodKg: larder - eaten - soldKg,
      credits: purse - lines * CITY.lineCredits,
      powerKw: s.powerKw + lines * CITY.lineKw,
      weeks: [...s.weeks, week],
    },
    events,
  };
}

const metrics = (s: NexusState): Record<string, number> => ({
  hungryKg: total(s, "hungryKg"),
  powerKw: s.powerKw,
  foodKg: s.foodKg,
  waterL: s.waterL,
  credits: s.credits,
  harvestKg: total(s, "arrivedKg"),
  soldKg: total(s, "soldKg"),
  linesRepaired: total(s, "lines"),
});

function entities(s: NexusState): Entity[] {
  const planning = s.status === "planning";
  const last = s.weeks.at(-1);
  const waiting = { status: "inactive", statusText: "○ Waiting" } as const;
  const hungry = total(s, "hungryKg");
  return [
    {
      id: "fields", kind: "pump", label: "Fields",
      summary: `The pump has ${s.pumpKw} kW, which lifts ${s.pumpKw * CITY.litresPerKw} L a week. The reservoir holds ${s.waterL} L. ${s.growingL} L is growing food that arrives next week, 2 kg for each litre.`,
      ...(planning ? waiting : last && last.arrivedKg > 0 ? { status: "ok", statusText: "● Growing" } : { status: "warning", statusText: "◆ Dry" }),
      facts: [
        { label: "Pump power", value: `${s.pumpKw} kW` },
        { label: "Water left", value: `${s.waterL} L` },
        { label: "Food on the way", value: `${s.growingL * CITY.kgPerLitre} kg` },
      ],
    },
    {
      id: "exchange", kind: "market", label: "Exchange",
      summary: `The market has ${s.marketKw} kW, enough to sell up to ${s.marketKw * CITY.soldKgPerKw} kg a week of the food that is left after everyone has eaten. The city has ${s.credits} credits.`,
      ...(planning ? waiting : last && last.soldKg > 0 ? { status: "ok", statusText: "● Trading" } : { status: "warning", statusText: "◆ Quiet" }),
      facts: [
        { label: "Market power", value: `${s.marketKw} kW` },
        { label: "Credits", value: `${s.credits}` },
        { label: "Sold last week", value: `${last?.soldKg ?? 0} kg` },
      ],
    },
    {
      id: "foundry", kind: "grid", label: "Foundry",
      summary: `The grid gives ${s.powerKw} kW. The crew is set to repair ${s.lines} lines a week at ${CITY.lineCredits} credits each. Each repaired line adds ${CITY.lineKw} kW from the next week.`,
      ...(planning ? waiting : s.powerKw >= CITY.goalKw ? { status: "ok", statusText: "● Strong" } : s.powerKw > s.start.powerKw ? { status: "warning", statusText: "◆ Growing" } : { status: "critical", statusText: "▲ Weak" }),
      facts: [
        { label: "Grid power", value: `${s.powerKw} kW` },
        { label: "Repairs set", value: `${s.lines} a week` },
        { label: "Lines repaired", value: `${total(s, "lines")}` },
      ],
    },
    {
      id: "nexus", kind: "people", label: "Nexus",
      summary: `The people eat ${CITY.eatenKg} kg a week. ${s.foodKg} kg is in store. The clinic always gets its ${CITY.clinicKw} kW first, and ${spareKw(s)} kW is not used.`,
      ...(planning ? waiting : hungry > 0 ? { status: "critical", statusText: "▲ Hungry" } : { status: "ok", statusText: "● Fed" }),
      facts: [
        { label: "Food in store", value: `${s.foodKg} kg` },
        { label: "Eaten each week", value: `${CITY.eatenKg} kg` },
        { label: "Power not used", value: `${spareKw(s)} kW` },
      ],
    },
  ];
}

const NOTES = [
  "Every litre becomes 2 kg of food, and only water limits the crops. Real crops also need nutrients, light and time.",
  "Prices and what people eat never change. In the Exchange you saw that prices move what people buy.",
  "A repaired line adds the same power every time, and nothing breaks. The Foundry's network is finer than this.",
].map((x) => `Model note: ${x}`);

function explain(s: NexusState): string[] {
  if (s.weeks.length === 0) return ["Nothing has run yet. Power lifts water, water is food a week later, spare food earns credits, and credits repair lines that carry power from the next week.", ...NOTES];
  const lines = s.weeks.map((w, i) => {
    const before = s.weeks[i - 1];
    return (
      `Week ${i + 1}: ` +
      (before ? `the ${before.pumpedL} L pumped the week before came in as ${w.arrivedKg} kg of food. ` : "no food came in, because nothing was pumped before. ") +
      (w.hungryKg > 0 ? `People were ${w.hungryKg} kg short. ` : "") +
      (w.soldKg > 0 ? `${w.soldKg} kg was sold for ${w.earned} credits. ` : "Nothing was sold. ") +
      (w.lines > 0 ? `${w.lines === 1 ? "One line was" : `${w.lines} lines were`} repaired, for ${w.lines * CITY.lineKw} kW more from the next week.` : "No line was repaired.")
    );
  });
  return [...lines, ...NOTES];
}

function invariants(s: NexusState): string[] {
  const bad: string[] = [];
  const eaten = s.weeks.length * CITY.eatenKg - total(s, "hungryKg");
  if (s.waterL !== CITY.waterL - total(s, "pumpedL")) bad.push("water is not conserved");
  if (s.foodKg !== s.start.foodKg + total(s, "arrivedKg") - eaten - total(s, "soldKg")) bad.push("food is not conserved");
  if (s.credits !== s.start.credits + total(s, "earned") - total(s, "lines") * CITY.lineCredits) bad.push("credits are not conserved");
  if (s.powerKw !== s.start.powerKw + total(s, "lines") * CITY.lineKw) bad.push("power does not match the repaired lines");
  if (Math.min(s.waterL, s.foodKg, s.credits, s.growingL, spareKw(s)) < 0) bad.push("a stock is below zero");
  return bad;
}

export const nexus: ScenarioModule<NexusState> = { kind: "nexus", init, domain, tick, metrics, entities, signals: () => [], signalOutcomes: {}, explain, invariants };

/** The links between the districts, for the list beside the controls and for docs/CITY_SYSTEM.md. */
export const LINKS: readonly { id: string; from: string; to: string; what: string; lag: string }[] = [
  { id: "power-water", from: "Foundry", to: "Fields", what: `1 kW on the pump lifts ${CITY.litresPerKw} L a week`, lag: "Same week" },
  { id: "water-food", from: "Fields", to: "Nexus", what: `1 L of water grows ${CITY.kgPerLitre} kg of food`, lag: "One week later" },
  { id: "food-credits", from: "Fields", to: "Exchange", what: `Spare food sells at ${CITY.kgPerCredit} kg for 1 credit, up to ${CITY.soldKgPerKw} kg for each kW the market has`, lag: "Same week" },
  { id: "credits-power", from: "Exchange", to: "Foundry", what: `${CITY.lineCredits} credits repair a line, which adds ${CITY.lineKw} kW`, lag: "One week later" },
];

const FINALE = /^city~(\d+)~(\d+)~(\d+)(~practice)?$/;
export const cityId = (s: CityStart, practice: boolean): string => `city~${s.foodKg}~${s.powerKw}~${s.credits}${practice ? "~practice" : ""}`;

/** The finale a scenario id stands for, or null when the id is not one or its start is out of bounds. */
export function cityScenario(id: string): Scenario | null {
  const m = FINALE.exec(id);
  if (!m) return null;
  const start: CityStart = { foodKg: Number(m[1]), powerKw: Number(m[2]), credits: Number(m[3]) };
  for (const key of ["foodKg", "powerKw", "credits"] as const) if (start[key] < START_BOUNDS[key][0] || start[key] > START_BOUNDS[key][1]) return null;
  const goal = (gid: string, description: string, metric: string, op: ">=" | "<=", value: number) => ({ id: gid, description, metric, op, value, conceptIds: [] });
  const target = (metric: string, label: string, unit: string, absTolerance: number) => ({ metric, label, unit, conceptIds: [], tolerancePct: 5, absTolerance });
  return {
    id, version: 1, seed: 1, kind: "nexus", district: "nexus",
    title: m[4] ? "Practice: one city" : "Nexus: one city",
    briefing: `Now run the districts together for six weeks. The grid gives ${start.powerKw} kW, there is ${start.foodKg} kg of food in store, and you have ${start.credits} credits. Power runs the pump and the market. Water is food a week later. Spare food earns credits, and credits repair the lines that bring more power. Feed everyone, and end with a stronger city than you started with.`,
    initialState: { ...start }, rules: { weeks: CITY.weeks },
    actionSchema: [
      { type: "share", description: "Set the power the pump or the market gets each week.", params: { to: "string", kw: "integer" } },
      { type: "repairs", description: "Set how many lines are repaired each week.", params: { lines: "integer" } },
      { type: "clear", description: "Set the pump, the market and the repairs back to 0.", params: {} },
    ],
    conceptIds: [],
    objectives: [
      goal("o.fed", "Feed everyone in all six weeks.", "hungryKg", "<=", 0),
      goal("o.grid", `Bring the grid up to at least ${CITY.goalKw} kW.`, "powerKw", ">=", CITY.goalKw),
      goal("o.store", `End with at least ${CITY.goalFoodKg} kg of food in store.`, "foodKg", ">=", CITY.goalFoodKg),
      goal("o.water", `Leave at least ${CITY.goalWaterL} L in the reservoir.`, "waterL", ">=", CITY.goalWaterL),
    ],
    predictionTargets: [target("powerKw", "Grid power after six weeks", "kW", 5), target("foodKg", "Food in store after six weeks", "kg", 100), target("waterL", "Water left after six weeks", "L", 100)],
    assessmentIds: [], transferAssessmentIds: [], interventionIds: [],
    accessibleDescriptions: {
      scene: "The whole city from above: the Fields below their reservoir, the Foundry and its lines, the Exchange market, and the Nexus where people live.",
      goal: "Feed everyone, repair the grid, and keep food and water in store.",
      controls: "Set the power for the pump and the market, and how many lines to repair each week. You can change them between weeks: use Run one week, or pause.",
    },
    simplifications: NOTES.map((n) => n.slice("Model note: ".length)),
    diagnostics: { hypotheses: [], signals: [], abstainBelow: 1, minMargin: 1, maxProbes: 0 },
  };
}
