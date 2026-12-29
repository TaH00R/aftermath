// What the crisis scene draws, as plain numbers, and the same thing in words. No three.js here, so the app can
// use the description without loading the 3D code, and the mapping can be tested in Node.
import type { Scenario } from "@aftermath/contracts";
import { limitingFactor, moduleFor, projectedYield, totalAllocated, type BaseState, type BlackoutState, type Entity, type ExchangeState, type Flow, type HarvestState, type NexusState } from "@aftermath/simulation";
import { describeShop } from "./exchangeModel.js";
import { describeGrid } from "./foundryModel.js";
import type { Insets } from "./insets.js";
import { describeCity } from "./nexusModel.js";
import type { Quality } from "./quality.js";

export interface CrisisSceneProps {
  scenario: Scenario;
  /** The state of the scenario's own kind. */
  state: BaseState;
  /** An entity id from the scenario module, such as "A" or "reservoir". */
  selected: string | null;
  onSelect: (id: string) => void;
  reducedMotion: boolean;
  /** CSS pixels at each edge that something else covers. The camera frames the crisis in what is left. */
  insets?: Insets;
  quality?: Quality;
  /** The wheel moves the view closer. Only where the page behind does not scroll. */
  wheel?: boolean;
  /** The season is playing: water ripples in the channel. When it is not, the picture is still. */
  playing?: boolean;
  /** Objects to mark as different, when two timelines are compared. */
  changed?: readonly string[];
  /** Flows to draw as lines over the scene: full, dashed or dotted by how they are known. */
  flows?: readonly Pick<Flow, "id" | "from" | "to" | "known">[];
}

/** World length of the terrace with the largest water need. All terraces share its litre scale. */
export const MAX_FIELD_LENGTH = 8;
/** World x where the apron past a terrace's end stops. Runoff is drawn to scale up to here. */
export const APRON_END = 10;
/** Spacing of crop columns along a terrace, and the rows across it. */
export const COLUMN = 0.32;
export const ROWS = 4;
/** Places for plants on a terrace of this world length. */
export const slotsFor = (length: number): number => Math.max(1, Math.round(length / COLUMN)) * ROWS;

export const isHarvest = (scenario: Scenario, state: BaseState): state is HarvestState => scenario.kind === "harvest" && state.kind === "harvest";

/** The scenario module's objects, or none when this kind has no simulation module. */
export function entitiesOf(scenario: Scenario, state: BaseState): Entity[] {
  try {
    return moduleFor({ kind: state.kind }).entities(state, scenario);
  } catch {
    return [];
  }
}

/** The total harvest the crisis asks for, in kg. */
const goalOf = (scenario: Scenario): number | null => scenario.objectives.find((o) => o.metric === "totalYield")?.value ?? null;

export interface FieldView {
  id: string;
  crop: string;
  /** World length: the water need on the shared litre scale. */
  length: number;
  /** World x of the marker: the litres assigned, on the same scale. It can stand past the terrace's end. */
  planX: number;
  /** World x the water has reached inside the terrace: litres used so far. */
  wetX: number;
  /** World length of water past the terrace's end: litres of runoff so far. */
  spill: number;
  /** More ran off than the apron can show to scale. */
  spillClipped: boolean;
  /** Share of the length whose soil had enough nutrients before compost, and has now. */
  base: number;
  fertile: number;
  /** Places for plants, and how many have grown (the last one can be partly grown). */
  slots: number;
  plants: number;
  /** Final harvest over full harvest for this plan: how tall and how green the crop is. null while planning. */
  vigour: number | null;
  /** Compost units lying on the terrace, and how many of them cover soil that was short of nutrients. */
  compost: number;
  compostUsed: number;
  /** Water on its way to the terrace right now, as a share of the reservoir's starting volume. 0 when none is arriving. */
  flow: number;
  status: Entity["status"];
  /** null while planning: the plan view gives no verdict. */
  limiting: "water" | "nutrients" | "none" | null;
  runoff: boolean;
}

export interface HarvestView {
  /** World units per litre. */
  scale: number;
  reservoir: { level: number; unassigned: number; status: Entity["status"] };
  store: { units: number; status: Entity["status"] };
  /** The dock below the terraces: one crate for every `unit` kg grown so far, room for `slots`, a post at `goal` crates. */
  dock: { unit: number; crates: number; slots: number; goal: number | null };
  fields: FieldView[];
}

const NICE = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000] as const;
/** Kilograms in one crate: a round number that makes at most 20 crates of a full harvest. */
const crateOf = (kg: number): number => NICE.find((n) => kg / n <= 20) ?? Math.ceil(kg / 20);

/** Every drawn quantity of a Harvest state. Planning shows what is given and what was chosen, never a projection. */
export function harvestView(scenario: Scenario, state: HarvestState): HarvestView {
  const status = new Map(entitiesOf(scenario, state).map((e) => [e.id, e.status]));
  const scale = MAX_FIELD_LENGTH / Math.max(...state.fields.map((f) => f.waterDemand));
  const planning = state.status === "planning";
  const r = state.reservoir;
  const full = state.fields.reduce((a, f) => a + f.potentialYield, 0);
  const unit = crateOf(full);
  const goal = goalOf(scenario);
  return {
    scale,
    reservoir: { level: r.volume / r.capacity, unassigned: Math.max(0, r.initial - totalAllocated(state)) / r.capacity, status: status.get("reservoir") ?? "ok" },
    store: { units: state.compost.available, status: status.get("compost") ?? "ok" },
    dock: { unit, crates: state.fields.reduce((a, f) => a + f.progress, 0) / unit, slots: Math.ceil(full / unit), goal: goal === null ? null : goal / unit },
    fields: state.fields.map((f) => {
      const length = f.waterDemand * scale;
      const slots = slotsFor(length);
      const room = APRON_END - length;
      return {
        id: f.id,
        crop: f.crop,
        length,
        planX: Math.min(f.waterAllocated * scale, APRON_END),
        wetX: f.waterUsed * scale,
        spill: Math.min(f.runoff * scale, room),
        spillClipped: f.runoff * scale > room,
        base: Math.min(f.nutrientBase, f.nutrientNeed) / f.nutrientNeed,
        fertile: Math.min(f.nutrientBase + f.compostAllocated, f.nutrientNeed) / f.nutrientNeed,
        slots,
        plants: (slots * f.progress) / f.potentialYield,
        vigour: planning ? null : projectedYield(f) / f.potentialYield,
        compost: f.compostAllocated,
        compostUsed: Math.min(f.compostAllocated, Math.max(0, f.nutrientNeed - f.nutrientBase)),
        flow: state.status === "running" && f.waterDelivered < f.waterAllocated ? f.waterAllocated / r.initial : 0,
        status: status.get(f.id) ?? "inactive",
        limiting: planning ? null : limitingFactor(f),
        runoff: f.runoff > 0,
      };
    }),
  };
}

/** The scene in words, with its quantities: the text equivalent of the canvas. */
export function describeScene(scenario: Scenario, state: BaseState, selected: string | null): string {
  const entities = entitiesOf(scenario, state);
  const chosen = entities.find((e) => e.id === selected);
  const tail = chosen ? ` ${chosen.label} is selected.` : "";
  if (state.kind === "nexus") return describeCity(state as NexusState) + tail;
  if (state.kind === "blackout") return describeGrid(scenario, state as BlackoutState) + tail;
  if (state.kind === "exchange") return describeShop(scenario, state as ExchangeState) + tail;
  if (!isHarvest(scenario, state)) {
    if (entities.length === 0) return `${scenario.title}. No simulation is available for this crisis yet, so nothing is drawn.`;
    return `${scenario.title}, shown as a stand-in: ${entities.length} labelled blocks, one for each object. ${entities.map((e) => `${e.summary} (${e.statusText})`).join(" ")}${tail}`;
  }
  const planning = state.status === "planning";
  const when = planning ? "before the season runs" : state.status === "complete" ? "after the season" : `at tick ${state.tick} of ${state.maxTicks}${state.paused ? ", paused" : ""}`;
  const r = state.reservoir;
  const lines = [
    `${scenario.title}, ${when}.`,
    `A concrete reservoir above ${state.fields.length} terraces holds ${r.volume} of ${r.capacity} litres; ${totalAllocated(state)} L are assigned.`,
    "Each terrace is drawn as long as its water need, and a flagged line across it marks the water assigned to it.",
  ];
  for (const f of state.fields) {
    const nutrients = f.nutrientBase + f.compostAllocated;
    let s = `${f.name} (${f.crop}): needs ${f.waterDemand} L, ${f.waterAllocated} L assigned`;
    if (!planning) s += `, ${f.waterDelivered} L delivered`;
    s += `; nutrients ${nutrients} of ${f.nutrientNeed} units`;
    if (f.compostAllocated > 0) s += `, ${f.compostAllocated} of them compost`;
    if (nutrients < f.nutrientNeed) s += ", so part of its soil is pale";
    if (!planning) {
      const limit = limitingFactor(f);
      s += `; crop at ${f.progress} of ${f.potentialYield} kg`;
      if (limit !== "none") s += `, held back by ${limit}`;
      if (f.runoff > 0) s += `; ${f.runoff} L ran off past its end`;
    }
    lines.push(`${s}.`);
  }
  lines.push(`Compost store: ${state.compost.available} of ${state.compost.initial} units left.`);
  const { unit } = harvestView(scenario, state).dock;
  const goal = goalOf(scenario);
  const grown = state.fields.reduce((a, f) => a + f.progress, 0);
  lines.push(`On a dock below the terraces one crate stands for every ${unit} kg grown: ${planning ? "it is empty" : `${grown} kg so far`}${goal === null ? "" : `, and a post marks the goal of ${goal} kg`}.`);
  if (planning) lines.push("Nothing has been delivered and nothing has grown yet.");
  lines.push("A road runs past the dock to a small settlement. A rusted water tower on the hill is dry. These are scenery.");
  return lines.join(" ") + tail;
}
