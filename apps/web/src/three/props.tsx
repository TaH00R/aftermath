// Small things every scene scatters and marks with: woods, shrubs, rocks and rubble, dead trees, reeds, selection brackets.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mulberry32 } from "@aftermath/simulation";
import { fbm, Geo, part, UNIT_BLOB } from "./geo.js";
import { Batch } from "./harvestRig.js";
import { useKit } from "./kit.js";
import { MAT } from "./materials.js";
import { useStageQuality } from "./stage.js";
import { mix, P, TONE } from "./palette.js";

export interface Spot {
  kind: "rock" | "rubble" | "dead" | "scrub" | "reed" | "tree" | "pine" | "grass" | "fern" | "flower";
  x: number;
  y: number;
  z: number;
  size: number;
  turn: number;
  /** Draw with the low-detail model: a small tree, or one far from the middle of the scene. */
  lo?: boolean;
  /** Only on the full setting: the denser part of the woods. Ground cover always is. */
  extra?: boolean;
}

let dead: THREE.BufferGeometry | undefined;
/** A dead tree of height 1: a leaning trunk and three bare limbs. Stands in until the kit's own arrives. */
const deadTree = (): THREE.BufferGeometry =>
  (dead ??= part((g) => {
    g.cyl(0.02, 0.07, 1, 0, 0, 0, TONE.bark, { rot: [0.06, 0, -0.05], sides: 5 });
    g.cyl(0.008, 0.03, 0.5, 0.01, 0.45, 0, TONE.bark, { rot: [0.2, 0.4, -0.9], sides: 4 });
    g.cyl(0.008, 0.028, 0.44, 0, 0.6, 0.01, TONE.bark, { rot: [-0.3, 2.2, 0.8], sides: 4 });
    g.cyl(0.006, 0.02, 0.3, -0.02, 0.78, 0, TONE.bark, { rot: [0.7, 4, 0.5], sides: 4 });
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

type V3 = [number, number, number];
/** Flower heads: amber, white and mauve, from the palette. */
const BLOOM = [mix(P.warning, P.text, 0.2), P.text, mix(P.scientific, P.critical, 0.55)];
const covers = new Map<string, THREE.BufferGeometry>();
/**
 * Ground cover of height 1, built once: grass (thin blades leaning out from the root), a fern (fronds that arch and
 * droop) or a clump of flowers. Its normals all point up, so it is lit like the ground it grows from; the root is
 * darker than the tip, the way light falls into a tuft.
 */
function coverShape(key: string): THREE.BufferGeometry {
  const made = covers.get(key);
  if (made) return made;
  const rand = mulberry32(key.length * 97 + key.charCodeAt(key.length - 1));
  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: V3, b: V3, c: V3, ca: THREE.Color, cb = ca, cc = cb): void => {
    pos.push(...a, ...b, ...c);
    for (const k of [ca, cb, cc]) col.push(k.r, k.g, k.b);
  };
  const grey = (v: number): THREE.Color => new THREE.Color(v, v, v);
  const out = (a: number, d: number, y: number): V3 => [Math.cos(a) * d, y, Math.sin(a) * d];
  if (key === "grass") {
    // Pale tips catch the low sun; the roots are darker, and the tuft as a whole about as bright as the ground.
    for (let i = 0; i < 12; i++) {
      const [a, h, w, r0] = [(i / 12) * Math.PI * 2 + rand(), 0.55 + rand() * 0.45, 0.045 + rand() * 0.03, rand() * 0.14];
      const [root, tip] = [out(a, r0, 0), out(a, r0 + 0.12 + rand() * 0.38 * h, h)];
      tri([root[0] - Math.sin(a) * w, 0, root[2] + Math.cos(a) * w], [root[0] + Math.sin(a) * w, 0, root[2] - Math.cos(a) * w], tip, grey(0.66), grey(0.66), grey(1.45));
    }
  } else if (key === "fern") {
    const [root, mid, tip] = [mix(TONE.leaf, P.obsidian, 0.45), TONE.leaf, mix(TONE.leaf, TONE.leafLight, 0.5)];
    for (let i = 0; i < 8; i++) {
      const [a, d] = [(i / 8) * Math.PI * 2 + rand() * 0.5, 0.75 + rand() * 0.35];
      const [m, e] = [out(a, d * 0.5, 0.75 + rand() * 0.25), out(a, d, 0.35 + rand() * 0.2)];
      const [l, rgt] = [out(a + 0.35, d * 0.45, m[1] - 0.05), out(a - 0.35, d * 0.45, m[1] - 0.05)];
      tri([0, 0, 0], l, m, root, mid, mid);
      tri([0, 0, 0], m, rgt, root, mid, mid);
      tri(l, e, m, mid, tip, mid);
      tri(m, e, rgt, mid, tip, mid);
    }
  } else {
    const [stem, head] = [mix(TONE.leaf, P.obsidian, 0.3), BLOOM[Number(key.at(-1)) % BLOOM.length]!];
    for (let i = 0; i < 7; i++) {
      const [a, d, h] = [rand() * Math.PI * 2, rand() * 0.35, 0.55 + rand() * 0.45];
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      tri([x - 0.02, 0, z], [x + 0.02, 0, z], [x, h, z], stem, stem, stem);
      const s = 0.09 + rand() * 0.05;
      tri([x - s, h, z], [x, h + s * 0.4, z - s], [x + s, h, z], head);
      tri([x - s, h, z], [x + s, h, z], [x, h + s * 0.4, z + s], head);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  covers.set(key, g);
  return g;
}
/** Grass by patch: lush, green, olive and dry, so a meadow is never one flat colour. */
const GRASS = [mix(TONE.mossy, TONE.leaf, 0.35), TONE.mossy, mix(TONE.mossy, TONE.ground, 0.5), mix(TONE.mossy, TONE.straw, 0.45)];
const grassTint = (s: Spot): THREE.Color => GRASS[Math.min(GRASS.length - 1, Math.max(0, Math.floor((fbm(s.x * 0.05 + 7, s.z * 0.05 - 3) - 0.3) * 6 + ((s.turn * 53.1) % 1))))]!;

const TINT: Record<"rock" | "rubble" | "scrub", THREE.Color> = { rock: TONE.rock, rubble: TONE.concrete, scrub: mix(TONE.moss, TONE.ground, 0.35) };
/** No two trees quite alike: a little more olive or more yellow, lighter or darker. */
const SHADES = [mix(TONE.mark, TONE.straw, 0.25), mix(TONE.mark, TONE.moss, 0.2), TONE.mark, mix(TONE.mark, P.warning, 0.3), mix(TONE.mark, P.ruins, 0.2)].map((c) => c.clone().multiplyScalar(1 / Math.max(c.r, c.g, c.b)));

/** Every spot as one of a few instanced meshes. They never move. Kit models replace the plain shapes once they arrive; ground cover is left out of the light setting. */
export function Scatter({ spots }: { spots: readonly Spot[] }) {
  const kit = useKit();
  const light = useStageQuality() === "light";
  const batches = useMemo(() => {
    const groups = new Map<string, Spot[]>();
    for (const s of spots) {
      const pick = (n: number): number => Math.floor(((s.turn * 977.3) % 1) * n);
      const cover = s.kind === "grass" || s.kind === "fern" || s.kind === "flower";
      const key =
        light && (cover || s.extra) ? ""
        : cover ? (s.kind === "flower" ? `flower_${pick(3)}` : s.kind)
        : s.kind === "reed" ? "reed"
        : s.kind === "rubble" ? "lump"
        : !kit ? (s.kind === "dead" ? "dead" : s.kind === "rock" || s.kind === "scrub" ? "lump" : "")
        : s.kind === "tree" ? (s.lo || light ? `broadleaf_lo_${pick(3)}` : `broadleaf_${pick(3)}`)
        : s.kind === "pine" ? (s.lo || light ? "conifer_lo_0" : `conifer_${pick(2)}`)
        : s.kind === "scrub" ? (s.lo || light ? "shrub_lo_0" : `shrub_${pick(2)}`)
        : s.kind === "dead" ? "snag_0"
        : `rock_${pick(3)}`;
      if (key) groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    return [...groups].map(([key, list]) => {
      const model = kit?.get(key);
      const cover = key === "grass" || key === "fern" || key.startsWith("flower");
      const b = cover
        ? new Batch(coverShape(key), MAT.cover, list.length, false)
        : new Batch(key === "reed" ? reedClump() : key === "dead" ? deadTree() : key === "lump" ? UNIT_BLOB : model!, key === "lump" ? MAT.tint : model ? MAT.kit : MAT.matte, list.length);
      for (const s of list) {
        const shade = SHADES[Math.floor(((s.turn * 131.7) % 1) * SHADES.length)];
        if (cover) b.put(s.x, s.y - 0.03 * s.size, s.z, s.size, s.size, s.size, key === "grass" ? grassTint(s) : key === "fern" ? shade : undefined, s.turn);
        else if (key === "lump") b.put(s.x, s.y, s.z, s.size, s.size * (s.kind === "scrub" ? 0.75 : 0.6), s.size * 0.85, TINT[s.kind as keyof typeof TINT], s.turn, 0.85 + ((s.turn * 7) % 0.3));
        else if (s.kind === "rock") b.put(s.x, s.y - s.size * 0.25, s.z, s.size * 2, s.size * 2.2, s.size * 1.8, undefined, s.turn);
        else if (s.kind === "scrub") b.put(s.x, s.y - 0.05, s.z, s.size * 1.9, s.size * 1.5, s.size * 1.9, shade, s.turn);
        else b.put(s.x, s.y - 0.08, s.z, s.size, s.size, s.size, s.kind === "tree" || s.kind === "pine" ? shade : undefined, s.turn);
      }
      b.end();
      return b;
    });
  }, [spots, kit, light]);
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
