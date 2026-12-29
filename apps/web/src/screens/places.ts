// The city's districts and the words for their state. A district is playable when a crisis is authored for it.
import type { DistrictId } from "@aftermath/contracts";
import type { MilestoneId, Recovery } from "../game/session.js";

export const DISTRICTS: readonly { id: DistrictId; name: string; about: string }[] = [
  { id: "fields", name: "Fields", about: "Grow enough food with the water that is left." },
  { id: "foundry", name: "Foundry", about: "Bring the lights back without overloading the lines." },
  { id: "exchange", name: "Exchange", about: "Run the market on a small budget." },
  { id: "nexus", name: "Nexus", about: "Run water, power and money as one city." },
];

export const RECOVERY_WORDS: Record<Recovery, { tone: "ok" | "warning" | "critical"; text: string }> = {
  damaged: { tone: "critical", text: "▲ Damaged" },
  stabilizing: { tone: "warning", text: "◆ Stabilizing" },
  restored: { tone: "ok", text: "● Restored" },
};

/** What a district calls its independent retry season. */
export const RETRY_NAME: Partial<Record<DistrictId, string>> = { fields: "drought season", exchange: "season after the frost", foundry: "long night" };

/** The same in a few words, for the city's cards. */
export const MILESTONE_SHORT: Record<MilestoneId, string> = { solved: "Solve the crisis", retry: "Solve it with new numbers", transfer: "Answer the new problems" };

export const MILESTONE_WORDS: Record<MilestoneId, string> = {
  solved: "A plan that meets every goal of the crisis.",
  retry: "The same in the retry season, with different numbers.",
  transfer: "The transfer problems answered.",
};
