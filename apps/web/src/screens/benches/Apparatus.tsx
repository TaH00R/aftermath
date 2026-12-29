// The bench in 3D above its controls, for players who chose the 3D view. The readings beside it say the same.
import { lazy } from "react";
import { useGame } from "../../game/store.js";
import type { Column } from "../../three/ApparatusScene.js";
import { useCity3d } from "../CityScene.js";
import { SceneSlot } from "../SceneSlot.js";

const ApparatusScene = lazy(() => import("../../three/ApparatusScene.js"));

export function Apparatus({ columns, max }: { columns: readonly Column[]; max: number }) {
  const in3d = useCity3d();
  const reducedMotion = useGame((g) => g.session.prefs.reducedMotion);
  if (!in3d) return null;
  const description = `A lab bench with a glass column for each quantity. ${columns.map((c) => `${c.label}: ${c.words}${c.need === undefined ? "" : ", with a ring at the level that is needed"}.`).join(" ")}`;
  return (
    <div className="bench__apparatus">
      <SceneSlot fallback={null}>
        <ApparatusScene columns={columns} max={Math.max(1, max)} description={description} reducedMotion={reducedMotion} />
      </SceneSlot>
    </div>
  );
}
