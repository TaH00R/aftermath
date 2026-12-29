// The city as geometry: a valley floor, the research station, and four districts joined by roads at the Nexus.
// How far a district has come back decides what is built there. It is a picture of milestones, not of numbers.
import type * as THREE from "three";
import type { DistrictId } from "@aftermath/contracts";
import type { Box, V3 } from "./frame.js";
import { fbm, Geo, heightfield, smooth, woods } from "./geo.js";
import { mix, TONE } from "./palette.js";
import type { Spot } from "./props.js";
import { landTone } from "./site.js";
import { LEVEL, type Shown } from "./worldModel.js";

export type PlaceId = DistrictId | "station";
interface Place {
  x: number;
  z: number;
  /** Half its size on the ground, and its height. */
  half: number;
  tall: number;
}
export const PLACES: Record<PlaceId, Place> = {
  fields: { x: -13, z: -8, half: 5, tall: 3.6 },
  exchange: { x: 13, z: -8, half: 4.6, tall: 4.4 },
  foundry: { x: -11.5, z: 9, half: 5, tall: 6 },
  nexus: { x: 0, z: 0, half: 4.2, tall: 2.6 },
  station: { x: 11, z: 9, half: 3.4, tall: 4 },
};
export const EXTENT: Box = { min: [-20, -1, -15], max: [20, 7, 16] };

const cornersOf = (p: Place): V3[] => [[p.x - p.half, 0, p.z - p.half], [p.x + p.half, 0, p.z - p.half], [p.x - p.half, 0, p.z + p.half], [p.x + p.half, 0, p.z + p.half], [p.x, p.tall + 1, p.z]];
/** What the camera frames: some places, or the whole city. */
export const pointsOf = (ids: readonly PlaceId[]): V3[] => (ids.length ? ids : (Object.keys(PLACES) as PlaceId[])).flatMap((id) => cornersOf(PLACES[id]));

const clearOf = (x: number, z: number): number => {
  const nearest = Object.values(PLACES).map((p) => Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - p.half);
  // The roads run from every place to the Nexus.
  const roads = Object.values(PLACES).map((p) => {
    const d = p.x * p.x + p.z * p.z;
    if (d === 0) return 99;
    const t = Math.min(1, Math.max(0, (x * p.x + z * p.z) / d));
    return Math.hypot(x - p.x * t, z - p.z * t) - 0.9;
  });
  return Math.min(...nearest, ...roads);
};
const height = (x: number, z: number): number => {
  const far = Math.max(0, Math.hypot(x, z * 1.15) - 21);
  return -0.12 + smooth(0.5, 6, clearOf(x, z)) * (fbm(x * 0.13 + 4, z * 0.13 + 1) - 0.4) * 2.6 + smooth(0, 34, far) * 13 * (z < 8 ? 1 : 0.35) * (0.7 + fbm(x * 0.07, z * 0.07) * 0.6);
};
let valley: THREE.BufferGeometry | undefined;
/** The same on every visit, so built once (12 ms). Disposing it on leaving frees only its copy on the graphics card. */
export const buildValley = (): THREE.BufferGeometry => (valley ??= heightfield(-66, -74, 66, 48, 2, height, (x, z, _y, steep) => landTone(x, z, steep)));

const scenery = new Map<string, Spot[]>();
/** Scenery in the open, the same on every visit: built once (about 65 ms with the ground cover). */
export const valleySpots = (seed = 21, cover = true): readonly Spot[] => {
  const key = `${seed}:${cover}`;
  return scenery.get(key) ?? (scenery.set(key, scatterValley(seed, cover)), scenery.get(key)!);
};

/** Scenery in the open. It thins out where people are at work again, and is the same otherwise. */
function scatterValley(seed: number, cover: boolean): Spot[] {
  const g = new Geo(seed);
  const out: Spot[] = [];
  for (let i = 0; i < 300; i++) {
    const [x, z, roll] = [g.rand() * 72 - 36, g.rand() * 60 - 34, g.rand()];
    if (clearOf(x, z) < 1) continue;
    const kind = roll < 0.45 ? "rock" : roll < 0.7 ? "scrub" : "dead";
    out.push({ kind, x, z, y: height(x, z), size: kind === "dead" ? 1.1 + g.rand() * 1.3 : 0.2 + g.rand() * g.rand() * 0.9, turn: g.rand() * 6.28 });
  }
  out.push(...woods(seed + 5, [-56, -60, 56, 40], height, (x, z) => smooth(1.5, 5, clearOf(x, z)) * (1 - smooth(6, 18, z) * 0.85), 0.42, cover));
  return out;
}

export interface Built {
  solid: THREE.BufferGeometry;
  /** Lamps and lit windows. */
  glow: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
}
export interface Mill {
  at: V3;
  size: number;
  /** The level from which it stands and turns. */
  from: 1 | 2;
}
export const MILLS: readonly Mill[] = [
  { at: [PLACES.foundry.x - 3.4, 5.2, PLACES.foundry.z - 3.1], size: 1.9, from: 1 },
  { at: [PLACES.foundry.x + 0.2, 4.6, PLACES.foundry.z - 4], size: 1.7, from: 2 },
];

class Kit {
  readonly solid: Geo;
  readonly glow = new Geo(2);
  readonly water = new Geo(4);
  constructor(readonly x: number, readonly z: number, readonly level: number, seed: number) {
    this.solid = new Geo(seed);
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, o?: Parameters<Geo["box"]>[7]): void {
    this.solid.box(w, h, d, this.x + x, y, this.z + z, c, o);
  }
  cyl(a: number, b: number, h: number, x: number, y: number, z: number, c: THREE.Color, o?: Parameters<Geo["cyl"]>[7]): void {
    this.solid.cyl(a, b, h, this.x + x, y, this.z + z, c, o);
  }
  /** A window: a dark recess that lights from `level` on. */
  pane(w: number, h: number, x: number, y: number, z: number, level: number): void {
    const lit = this.level >= level;
    (lit ? this.glow : this.solid).box(w, h, 0.06, this.x + x, y, this.z + z, lit ? TONE.lamp : TONE.pit, { vary: 0 });
  }
  /** A living tree. */
  tree(x: number, z: number, h: number): void {
    this.cyl(0.05, 0.09, h * 0.5, x, 0, z, TONE.timber, { sides: 5 });
    this.solid.blob(h * 0.3, h * 0.34, h * 0.3, this.x + x, h * 0.72, this.z + z, TONE.leaf, { vary: 0.12 });
    this.solid.blob(h * 0.2, h * 0.22, h * 0.2, this.x + x + h * 0.14, h * 0.98, this.z + z, TONE.leafLight, { vary: 0.1 });
  }
  rubble(n: number, x: number, z: number, spread: number): void {
    const r = this.solid.rand;
    for (let i = 0; i < n; i++) this.box(0.2 + r() * 0.5, 0.16 + r() * 0.2, 0.2 + r() * 0.4, x + (r() - 0.5) * spread, -0.02, z + (r() - 0.5) * spread, i % 4 ? TONE.concrete : TONE.rust, { rot: [r() * 0.5, r() * 3, r() * 0.5] });
  }
  build(): Built {
    const done = (g: Geo): THREE.BufferGeometry | null => (g.empty ? null : g.build());
    return { solid: this.solid.build(), glow: done(this.glow), water: done(this.water) };
  }
}

/** Trees around the edge of a place: none, a few, or many. */
function green(k: Kit, half: number): void {
  const many = [0, 5, 13][k.level]!;
  for (let i = 0; i < many; i++) {
    const a = (i / many) * Math.PI * 2 + 0.5;
    const r = half + 0.1 + (i % 3) * 0.4;
    k.tree(Math.cos(a) * r, Math.sin(a) * r, 1.1 + ((i * 5) % 4) * 0.22);
  }
}

function fields(k: Kit): void {
  const { level } = k;
  // The reservoir at the top, and three terraces below it.
  k.box(9, 2.5, 2.2, 0, -0.2, -3.8, TONE.concreteDark, { top: TONE.concrete });
  k.box(7.6, 0.06, 1.3, 0, 2.31, -3.8, TONE.pit, { vary: 0 });
  if (level > 0) k.water.box(7.6, 0.05, 1.3, k.x, 2.36, k.z - 3.8, TONE.water);
  for (const dz of [-4.75, -2.85]) k.box(9, 0.35, 0.3, 0, 2.3, dz, TONE.concreteLight);
  for (let t = 0; t < 3; t++) {
    const y = 1.6 - t * 0.6;
    const z = -1.6 + t * 2.1;
    const alive = level === 2 || (level === 1 && t === 0);
    k.box(9, y + 0.2, 2.1, 0, -0.2, z, TONE.concrete, { top: alive ? TONE.soilDamp : TONE.soilPale, vary: 0.08 });
    k.box(9.1, 0.18, 0.22, 0, y, z + 1, TONE.concreteLight);
    if (!alive) continue;
    k.water.box(0.34, 0.05, 2, k.x - 4, y + 0.01, k.z + z, TONE.water);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 17; i++) k.solid.blob(0.16, 0.17 + k.solid.rand() * 0.08, 0.16, k.x - 3.3 + i * 0.46, y + 0.12, k.z + z - 0.7 + r * 0.42, (i + r) % 5 ? TONE.leaf : TONE.leafLight);
  }
  if (level === 0) k.rubble(14, 2.6, 1.5, 3.4);
  k.box(1.2, 1, 1, 3.8, -0.1, 4.6, TONE.concreteLight);
  k.solid.wedge(1.4, 0.5, 1.2, k.x + 3.8, 0.9, k.z + 4.6, TONE.rust);
  k.pane(0.36, 0.36, 3.6, 0.3, 5.12, 1);
}

function foundry(k: Kit): void {
  const { level } = k;
  k.box(5.6, 2, 3.4, 0.6, -0.1, 0.8, TONE.concrete, { vary: 0.1 });
  for (let i = 0; i < 4; i++) if (level > 0 || i !== 2) k.solid.wedge(1.4, 0.8, 3.4, k.x - 1.5 + i * 1.4, 1.9, k.z + 0.8, TONE.concreteDark);
  if (level === 0) k.rubble(16, 1.3, 3.4, 2.6);
  for (let i = 0; i < 5; i++) k.pane(0.6, 0.7, -1.6 + i * 1.1, 0.7, 2.53, i % 2 ? 2 : 1);
  k.cyl(0.32, 0.42, 3.4, 4.2, -0.1, 0.2, TONE.rust, { sides: 8 });
  for (const m of MILLS) {
    const [x, y, z] = [m.at[0] - k.x, m.at[1], m.at[2] - k.z];
    if (level >= m.from) {
      k.cyl(0.09, 0.2, y + 0.1, x, -0.1, z, TONE.concreteLight, { sides: 8 });
      k.box(0.26, 0.26, 0.6, x, y - 0.13, z, TONE.concreteLight);
    } else {
      k.cyl(0.14, 0.2, y * 0.35, x, -0.1, z, TONE.concreteLight, { sides: 8 }); // a broken stump, and what fell
      k.cyl(0.09, 0.14, y * 0.6, x + 0.3, 0.12, z + 0.4, TONE.concrete, { sides: 8, rot: [0, 0.5, Math.PI / 2 - 0.04] });
    }
  }
  // Pylons, with a lamp on each once there is power.
  for (let i = 0; i < 3; i++) {
    const x = -3.4 + i * 3;
    for (const s of [-1, 1]) k.box(0.09, 2.3, 0.09, x + s * 0.24, -0.1, 4.3, TONE.rust, { rot: [0, 0, s * 0.08] });
    k.box(1.1, 0.08, 0.08, x, 1.9, 4.3, TONE.rust);
    k.pane(0.2, 0.2, x, 2.15, 4.3, i === 0 ? 1 : 2);
    if (i > 0) k.box(3, 0.03, 0.03, x - 1.5, 1.95, 4.3, TONE.pit);
  }
}

function exchange(k: Kit): void {
  const { level } = k;
  k.box(8, 0.3, 6.4, 0, -0.15, 0, TONE.concreteDark, { top: TONE.concrete });
  // A vault of ribs and panels. Damage opens it to the sky.
  const n = 9;
  for (let bay = 0; bay < 5; bay++) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI;
      const missing = level === 0 ? (bay * 3 + i) % 4 === 0 || (bay === 2 && i > 3) : level === 1 && bay === 2 && i > 5;
      if (missing) continue;
      const [y, z] = [Math.sin(a) * 2.5 + 0.9, -Math.cos(a) * 2.3 - 0.7];
      k.box(1.26, 0.1, 0.92, -2.7 + bay * 1.35, y, z, i % 3 === 1 ? TONE.panel : TONE.concreteLight, { rot: [a - Math.PI / 2, 0, 0], vary: 0.08 });
    }
  }
  for (const x of [-3.3, 3.3]) for (const z of [-3, 1.6]) k.box(0.3, 1.2, 0.3, x, 0, z, TONE.concreteLight);
  if (level === 0) k.rubble(16, 0.2, 0.6, 3.4);
  // Stalls in front: bare frames, then awnings and goods.
  for (let i = 0; i < 4; i++) {
    const x = -3 + i * 2;
    const open = level === 2 || (level === 1 && i < 2);
    for (const s of [-0.6, 0.6]) k.box(0.07, 1.1, 0.07, x + s, 0.1, 3.4, TONE.timber);
    if (!open) continue;
    k.box(1.5, 0.08, 1.1, x, 1.2, 3.2, i % 2 ? TONE.rust : TONE.panel, { rot: [0.25, 0, 0] });
    k.box(1.2, 0.4, 0.6, x, 0.1, 3.2, TONE.timber);
    for (let j = 0; j < 4; j++) k.solid.blob(0.13, 0.12, 0.13, k.x + x - 0.42 + j * 0.28, 0.58, k.z + 3.2, j % 2 ? TONE.leafLight : TONE.straw);
    k.pane(0.2, 0.16, x, 1, 3.6, 1);
  }
  for (let i = 0; i < 3; i++) k.pane(0.7, 0.9, -2 + i * 2, 0.2, 1.66, i === 1 ? 1 : 2);
}

function nexus(k: Kit): void {
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const h = 1 + ((i * 7) % 5) * 0.16;
    if (i % 4 !== 2) k.box(1.2, h, 0.7, Math.cos(a) * 3.1, -0.1, Math.sin(a) * 3.1, TONE.concreteDark, { rot: [0, -a + Math.PI / 2, 0], top: TONE.concrete });
  }
  k.cyl(1.5, 1.7, 0.5, 0, -0.1, 0, TONE.concreteDark, { sides: 6 });
  k.cyl(0.3, 0.7, 1.8, 0, 0.4, 0, TONE.rock, { sides: 6 });
}

function station(k: Kit): void {
  k.box(5, 1.5, 3, 0, -0.1, 0, TONE.concrete, { vary: 0.1, top: TONE.concreteDark });
  k.cyl(1.1, 1.3, 0.5, -1.2, 1.4, -0.2, TONE.concreteLight, { sides: 10 });
  k.solid.blob(1.15, 0.9, 1.15, k.x - 1.2, 1.9, k.z - 0.2, TONE.panel, { vary: 0.1 });
  k.box(0.1, 2.6, 0.1, 1.9, 1.4, -0.8, TONE.rust);
  k.cyl(0.6, 0.12, 0.3, 1.9, 3.4, -0.8, TONE.concreteLight, { sides: 8, rot: [0.7, 0, 0.3] });
  for (let i = 0; i < 4; i++) k.pane(0.6, 0.6, -1.8 + i * 1.2, 0.5, 1.53, i === 2 ? 0 : 9); // power came back to one room
  k.rubble(10, -1.6, 2.4, 2.4);
}

const MAKE: Record<PlaceId, (k: Kit) => void> = { fields, foundry, exchange, nexus, station };

/** One place in the state it is shown in, with its road to the Nexus. */
export function buildPlace(id: PlaceId, shown: Shown): Built {
  const p = PLACES[id];
  const level = shown === "dormant" ? 0 : LEVEL[shown];
  const k = new Kit(p.x, p.z, level, 31 + p.x);
  MAKE[id](k);
  if (id === "station" || id === "nexus") {
    if (id === "nexus") return k.build();
  } else green(k, p.half);
  // The road: slabs with gaps, fewer gaps, then whole and lit.
  const d = Math.hypot(p.x, p.z);
  const [ux, uz] = [p.x / d, p.z / d];
  const turn = -Math.atan2(uz, ux);
  const from = PLACES.nexus.half;
  const to = d - p.half - 0.2;
  const slabs = Math.floor((to - from) / 0.9);
  for (let i = 0; i < slabs; i++) {
    const at = from + (i + 0.5) * 0.9;
    const lost = id !== "station" && ((level === 0 && (i * 7) % 5 < 2) || (level === 1 && i % 6 === 4));
    if (!lost) k.solid.box(0.84, 0.12, 1.1, ux * at, -0.08, uz * at, mix(TONE.concrete, TONE.ground, level === 2 ? 0.1 : 0.4), { rot: [0, turn, 0], vary: 0.12 });
    if (i % 3 !== 1 || id === "station") continue;
    const [lx, lz] = [ux * at - uz * 0.85, uz * at + ux * 0.85];
    k.solid.box(0.07, 0.9, 0.07, lx, -0.1, lz, TONE.concreteDark);
    (level === 2 ? k.glow : k.solid).box(0.18, 0.16, 0.18, lx, 0.8, lz, level === 2 ? TONE.lamp : TONE.pit, { vary: 0 });
  }
  return k.build();
}
