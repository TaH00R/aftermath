// What the three fields show, as numbers. No three.js here: the scene and its written description both read this.
import { harvestLimits, runHarvestDemo, type HarvestDemoResult } from "@aftermath/showcase";
import { CHAPTERS, type FieldShown } from "./contracts.js";
import { lerp, smooth } from "./math.js";

const L = harvestLimits;
if (L.fields.length !== 3) console.error("[scene] the valley is drawn for three fields; the scenario has", L.fields.length);

/**
 * The restored valley is not made up: it is the engine's result for the plan that gives every field
 * the water it needs and puts the compost where nutrients are short.
 */
export const RESTORED: HarvestDemoResult = (() => {
  let store = L.compost;
  const compost = L.fields.map((f) => {
    const units = Math.min(store, Math.max(0, f.nutrientNeed - f.nutrientBase));
    store -= units;
    return units;
  });
  return runHarvestDemo({ water: L.fields.map((f) => f.waterDemand) as [number, number, number], compost: compost as [number, number, number] });
})();
if (!RESTORED.ok) console.error("[scene] the engine rejected the by-need plan:", RESTORED.error);

export interface Shown {
  fields: FieldShown[];
  reservoir: number;
}

/** A finished run, as the scene shows it. */
export const shownFromResult = (r: HarvestDemoResult): Shown => ({
  fields: r.fields.map((f, i) => ({
    reach: 1,
    water: f.waterAllocated,
    growth: f.growth,
    runoff: f.runoff,
    compost: f.nutrients - (L.fields[i]?.nutrientBase ?? 0),
  })),
  reservoir: r.reservoirLeft / r.reservoirStart,
});

/** How far the water has come and how tall the crops stand while no plan has been run, for a recovery level. */
export const ambientLevels = (recovery: number): { water: number; growth: number } => ({
  water: smooth(0.06, 0.5, recovery),
  growth: smooth(0.3, 0.98, recovery),
});

/** With no run, the fields follow the page: the restored result, scaled by how far the valley has recovered. */
export function ambient(recovery: number): Shown {
  const { water, growth } = ambientLevels(recovery);
  const restored = shownFromResult(RESTORED);
  return {
    fields: restored.fields.map((f) => ({ reach: water, water: f.water, growth: f.growth * growth, runoff: 0, compost: f.compost * smooth(0.3, 0.6, recovery) })),
    reservoir: 1, // the 1,000 litres the crisis starts with
  };
}

/** Recovery level at a fractional chapter position. */
export function recoveryAt(chapter: number): number {
  const i = Math.min(CHAPTERS.length - 2, Math.max(0, Math.floor(chapter)));
  return lerp(CHAPTERS[i]!.recovery, CHAPTERS[i + 1]!.recovery, Math.min(1, Math.max(0, chapter - i)));
}

/** The recovery level at which each instrument light in the scene comes on, station first. */
export const LAMP_ON_AT: readonly number[] = Array.from({ length: 18 }, (_, k) => 0.36 + k * 0.034);
export const lampsOn = (recovery: number): number => LAMP_ON_AT.filter((t) => recovery >= t).length;
