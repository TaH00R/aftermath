import type { HarvestDemoResult } from "@aftermath/showcase";

/** What the Harvest instrument holds at any moment: the plan on the tabs and, once run, the engine's answer. */
export interface HarvestView {
  water: number[];
  compost: number[];
  /** The engine's result for exactly this plan. Null until the season is run, and again when the plan changes. */
  result: HarvestDemoResult | null;
  /** The engine's own message when it rejects this plan. */
  error: string | null;
}

export const fmt = (n: number): string => Math.round(n).toLocaleString("en-US");
export const pct = (p: number): string => `${Math.round(p * 100)}%`;

/** In the valley scene one crop card stands for this much harvest when it is fully grown. */
export const KG_PER_CARD = 100;
