// The 3D city for a screen: the learner's own progress as districts, and the scene loaded when it is first needed.
import type { DistrictId } from "@aftermath/contracts";
import { lazy, type ReactNode } from "react";
import { beforeFinale, planFor, recoveryOf } from "../game/session.js";
import { useGame } from "../game/store.js";
import { webglAvailable } from "../three/support.js";
import type { WorldSceneProps } from "../three/worldModel.js";
import { DISTRICTS } from "./places.js";
import { SceneSlot } from "./SceneSlot.js";

const WorldScene = lazy(() => import("../three/WorldScene.js"));

export const useCity3d = (): boolean => useGame((g) => g.session.prefs.renderer) === "3d" && webglAvailable();

const nothing = (): void => {};
export function CityScene({ restored = false, selected = null, onSelect = nothing, onEnter = nothing, near, calm, insets, fallback }: Partial<Pick<WorldSceneProps, "near" | "calm" | "insets">> & { selected?: DistrictId | null; /** Show the whole city restored: the picture of what the game is for. */ restored?: boolean; onSelect?: WorldSceneProps["onSelect"]; onEnter?: WorldSceneProps["onEnter"]; fallback: ReactNode }) {
  const session = useGame((g) => g.session);
  const districts = DISTRICTS.map((d) => ({ id: d.id, label: d.name, available: restored || planFor(d.id) !== null || beforeFinale(session).length === 0, recovery: restored ? ("restored" as const) : recoveryOf(session, d.id) }));
  return (
    <SceneSlot fallback={fallback}>
      <WorldScene districts={districts} selected={selected} onSelect={onSelect} onEnter={onEnter} reducedMotion={session.prefs.reducedMotion} {...(near && { near })} {...(calm && { calm })} {...(insets && { insets })} />
    </SceneSlot>
  );
}
