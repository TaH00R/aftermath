// Small things both scenes scatter and mark with: rocks and rubble, dead trees, scrub, selection brackets.
import { useEffect, useMemo } from "react";
import type * as THREE from "three";
import { Geo, part, UNIT_BLOB } from "./geo.js";
import { Batch } from "./harvestRig.js";
import { MAT } from "./materials.js";
import { mix, P, TONE } from "./palette.js";

export interface Spot {
  kind: "rock" | "rubble" | "dead" | "scrub" | "reed";
  x: number;
  y: number;
  z: number;
  size: number;
  turn: number;
}

let dead: THREE.BufferGeometry | undefined;
/** A dead tree of height 1: a leaning trunk and three bare limbs. */
const deadTree = (): THREE.BufferGeometry =>
  (dead ??= part((g) => {
    const bark = mix(TONE.timber, P.obsidian, 0.45);
    g.cyl(0.02, 0.07, 1, 0, 0, 0, bark, { rot: [0.06, 0, -0.05], sides: 5 });
    g.cyl(0.008, 0.03, 0.5, 0.01, 0.45, 0, bark, { rot: [0.2, 0.4, -0.9], sides: 4 });
    g.cyl(0.008, 0.028, 0.44, 0, 0.6, 0.01, bark, { rot: [-0.3, 2.2, 0.8], sides: 4 });
    g.cyl(0.006, 0.02, 0.3, -0.02, 0.78, 0, bark, { rot: [0.7, 4, 0.5], sides: 4 });
  }));

let reeds: THREE.BufferGeometry | undefined;
/** A clump of reeds of height 1. */
const reedClump = (): THREE.BufferGeometry =>
  (reeds ??= part((g) => {
    for (const [x, z, h, lean] of [[0, 0, 1, 0.05], [0.09, 0.04, 0.8, -0.14], [-0.08, 0.06, 0.88, 0.16], [0.03, -0.09, 0.7, -0.08], [-0.05, -0.05, 0.62, 0.22]] as const) {
      g.box(0.025, h, 0.025, x, 0, z, mix(TONE.moss, TONE.straw, 0.4), { rot: [lean, 0, lean * 0.7] });
      if (h > 0.75) g.cyl(0.03, 0.03, 0.18, x + Math.sin(-lean * 0.7) * h, h * 0.92, z + Math.sin(lean) * h, TONE.timber, { sides: 5 });
    }
  }));

const TINT: Record<Exclude<Spot["kind"], "dead" | "reed">, THREE.Color> = { rock: TONE.rock, rubble: TONE.concrete, scrub: mix(TONE.moss, TONE.ground, 0.35) };

/** Rocks, rubble, dead trees, scrub and reeds, as three instanced meshes. They never move. */
export function Scatter({ spots }: { spots: readonly Spot[] }) {
  const batches = useMemo(() => {
    const lumps = new Batch(UNIT_BLOB, MAT.tint, spots.length);
    const trees = new Batch(deadTree(), MAT.matte, spots.length);
    const rushes = new Batch(reedClump(), MAT.matte, spots.length);
    for (const s of spots) {
      if (s.kind === "dead") trees.put(s.x, s.y - 0.05, s.z, s.size, s.size, s.size, undefined, s.turn);
      else if (s.kind === "reed") rushes.put(s.x, s.y - 0.05, s.z, s.size, s.size, s.size, undefined, s.turn);
      else lumps.put(s.x, s.y, s.z, s.size, s.size * (s.kind === "scrub" ? 0.75 : 0.6), s.size * 0.85, TINT[s.kind], s.turn, 0.85 + ((s.turn * 7) % 0.3));
    }
    lumps.end();
    trees.end();
    rushes.end();
    return [lumps, trees, rushes];
  }, [spots]);
  useEffect(() => () => batches.forEach((b) => b.mesh.dispose()), [batches]);
  return (
    <>
      {batches.map((b, i) => (
        <primitive key={i} object={b.mesh} />
      ))}
    </>
  );
}

/** Four corner brackets around a rectangle on the ground: the selection mark. A shape, not a colour change. */
export function Brackets({ x0, x1, z0, z1, y }: { x0: number; x1: number; z0: number; z1: number; y: number }) {
  const shape = useMemo(() => {
    const g = new Geo(1);
    const arm = Math.min(0.9, (x1 - x0) / 3, (z1 - z0) / 3);
    for (const [x, sx] of [[x0, 1], [x1, -1]] as const) {
      for (const [z, sz] of [[z0, 1], [z1, -1]] as const) {
        g.box(arm, 0.09, 0.09, x + (sx * arm) / 2, y, z, TONE.mark, { vary: 0 });
        g.box(0.09, 0.09, arm, x, y, z + (sz * arm) / 2, TONE.mark, { vary: 0 });
        g.box(0.09, 0.5, 0.09, x, y, z, TONE.mark, { vary: 0 });
      }
    }
    return g.build();
  }, [x0, x1, z0, z1, y]);
  useEffect(() => () => shape.dispose(), [shape]);
  return <mesh geometry={shape} material={MAT.mark} />;
}
