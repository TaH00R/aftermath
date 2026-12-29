// The city scene's props and its description in words. No three.js here.
import type { Insets } from "./insets.js";
import type { DistrictId } from "@aftermath/contracts";
import type { Recovery } from "../game/session.js";

export type { Recovery };

export interface District {
  id: DistrictId;
  label: string;
  /** false: the district is shown dormant and cannot be entered. */
  available: boolean;
  recovery: Recovery;
  /** The symbol on its name plate, when it is not the recovery's. */
  mark?: "ok" | "warning" | "critical" | "inactive";
}

export interface WorldSceneProps {
  districts: District[];
  selected: DistrictId | null;
  onSelect: (id: DistrictId) => void;
  onEnter: (id: DistrictId) => void;
  reducedMotion: boolean;
  /** The places the camera frames. None: the whole city. */
  near?: readonly (DistrictId | "station")[];
  /** A picture only: no names, nothing to pick, no view controls. */
  calm?: boolean;
  /** Edges of the picture that the screen covers, so the camera frames what is left. */
  insets?: Insets;
  /** The wheel moves the view closer. */
  wheel?: boolean;
  /** Another text equivalent, when the city is shown for something else than its recovery. */
  description?: string;
  /** Lines between districts: full where something moved last week, dotted where nothing did. */
  flows?: readonly { id: string; from: string; to: string; known: "observed" | "inferred" | "uncertain" }[];
}

export const LEVEL: Record<Recovery, 0 | 1 | 2> = { damaged: 0, stabilizing: 1, restored: 2 };

/** The state a district is drawn in. A district that is not available is always drawn dormant. */
export type Shown = Recovery | "dormant";
export const shownAs = (d: Pick<District, "available" | "recovery">): Shown => (d.available ? d.recovery : "dormant");

const PLACE: Record<DistrictId, string> = {
  fields: "terraces below a reservoir",
  foundry: "a generator hall, wind turbines and pylons",
  exchange: "a vaulted market hall with stalls",
  nexus: "a ring-shaped hub",
};

const STATE: Record<Shown, string> = {
  dormant: "dormant: dark and under mist",
  damaged: "damaged: broken and dark, with gaps in its road",
  stabilizing: "stabilizing: partly working, with the first trees and a few lights",
  restored: "restored: whole, green and lit",
};

/** The city in words: the text equivalent of the canvas. */
export function describeScene(districts: readonly District[], selected: DistrictId | null): string {
  const chosen = districts.find((d) => d.id === selected);
  return (
    `The city seen from above: the research station, with one lit room, and ${districts.length} districts joined by roads. ` +
    districts.map((d) => `${d.label} (${PLACE[d.id]}) is ${STATE[shownAs(d)]}.`).join(" ") +
    (chosen ? ` ${chosen.label} is selected.` : "")
  );
}
