// The city's districts and the words for their state. A district is playable when a crisis is authored for it.
import type { DistrictId } from "@aftermath/contracts";
import type { MilestoneId, Recovery } from "../game/session.js";

export const DISTRICTS: readonly { id: DistrictId; name: string; about: string }[] = [
  { id: "fields", name: "Fields", about: "Terraces below the last reservoir. Water, nutrients, and who gets how much." },
  { id: "foundry", name: "Foundry", about: "Generators, substations and everything that depends on them." },
  { id: "exchange", name: "Exchange", about: "The market hall. Budgets, prices, and what a choice costs." },
  { id: "nexus", name: "Nexus", about: "Where water, energy and budget have to be planned together." },
];

export const RECOVERY_WORDS: Record<Recovery, { tone: "ok" | "warning" | "critical"; text: string }> = {
  damaged: { tone: "critical", text: "▲ Damaged" },
  stabilizing: { tone: "warning", text: "◆ Stabilizing" },
  restored: { tone: "ok", text: "● Restored" },
};

/** What a district calls its independent retry season. */
export const RETRY_NAME: Partial<Record<DistrictId, string>> = { fields: "drought season", exchange: "season after the frost", foundry: "long night" };

export const MILESTONE_WORDS: Record<MilestoneId, string> = {
  solved: "A plan that meets every goal of the crisis.",
  retry: "The same in the retry season, with different numbers.",
  transfer: "The transfer problems answered.",
};
