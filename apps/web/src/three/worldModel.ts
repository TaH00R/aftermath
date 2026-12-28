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
