// The story of the intro: what fell, in what order, and what the captions say. The finale repairs the same loop.
import type { DistrictId } from "@aftermath/contracts";

export interface Beat {
  /** Seconds from the start. */
  from: number;
  words: string;
  /** The moment shown as a still, when nothing moves. */
  still: number;
}
export const BEATS: readonly Beat[] = [
  { from: 0, still: 4, words: "This city grew its own food, made its own power and ran its own market." },
  { from: 7, still: 13.6, words: "Then the rain stopped. The pumps ran day and night, and the reservoir still went down." },
  { from: 14.5, still: 20.6, words: "The pumps overloaded one power line. It failed, and then the next one did." },
  { from: 21.5, still: 27, words: "With no harvest and no power, the market had nothing to sell." },
  { from: 28, still: 33, words: "Each failure caused another. Nobody saw how they were linked until it was too late." },
  { from: 35, still: 39, words: "People left, and the city went quiet." },
  { from: 41, still: 43, words: "Years later" },
];
export const LENGTH = 45;

/** When each district falls, in seconds. */
export const FALLS: Record<DistrictId, number> = { fields: 10.5, foundry: 17.6, exchange: 24, nexus: 30 };

export const beatAt = (t: number): number => BEATS.reduce((at, b, i) => (t >= b.from ? i : at), 0);
