// What the city scene shows while the city runs as one system, as plain data and in words. No three.js here.
import { CITY, LINKS, type NexusState } from "@aftermath/simulation";
import type { DistrictId } from "@aftermath/contracts";
import type { Recovery } from "./worldModel.js";

export const NEXUS_PLACES: readonly DistrictId[] = ["fields", "foundry", "exchange", "nexus"];

/** How far back each part looks. It follows the run's own stocks and flows, never the plan before it has run. */
export function stateOfPlace(s: NexusState, id: DistrictId): Recovery {
  const last = s.weeks.at(-1);
  switch (id) {
    case "fields":
      return last && last.arrivedKg >= CITY.eatenKg ? "restored" : s.growingL > 0 || (last && last.arrivedKg > 0) ? "stabilizing" : "damaged";
    case "foundry":
      return s.powerKw >= CITY.goalKw ? "restored" : s.powerKw > s.start.powerKw ? "stabilizing" : "damaged";
    case "exchange":
      return last && last.soldKg >= 200 ? "restored" : last && last.soldKg > 0 ? "stabilizing" : "damaged";
    case "nexus":
      return !last ? "stabilizing" : last.hungryKg > 0 ? "damaged" : "restored";
  }
}

/** The four links, and which of them moved something in the last week. */
export function linksOf(s: NexusState): { id: string; from: string; to: string; known: "observed" | "uncertain" }[] {
  const w = s.weeks.at(-1);
  const moved: Record<string, number> = { "power-water": w?.pumpedL ?? 0, "water-food": w?.arrivedKg ?? 0, "food-credits": w?.soldKg ?? 0, "credits-power": w?.lines ?? 0 };
  return LINKS.map((l) => ({ id: l.id, from: l.from.toLowerCase(), to: l.to.toLowerCase(), known: moved[l.id]! > 0 ? "observed" : "uncertain" }));
}

export function describeCity(s: NexusState): string {
  const moved = linksOf(s).filter((l) => l.known === "observed").length;
  return `The whole city from above, with lines between the districts. A full line carried something last week and a dotted line carried nothing. ${s.tick === 0 ? "Nothing has run yet." : `After week ${s.tick} of ${s.maxTicks}, ${moved} of 4 lines are full.`}`;
}
