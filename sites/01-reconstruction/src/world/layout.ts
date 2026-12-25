// The valley's fixed dimensions, in scene units (about a metre). Shared by the builders, the camera and the labels.
// x runs across the valley, y is up, z runs down the valley: the station is at negative z, the city at large positive z.
import { clamp01, smooth } from "../math.js";

export type P3 = readonly [number, number, number];

/** Deterministic pseudo-random numbers (mulberry32), so the valley is the same on every visit. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth value noise, 0..1. */
export function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = (x - xi) * (x - xi) * (3 - 2 * (x - xi));
  const v = (y - yi) * (y - yi) * (3 - 2 * (y - yi));
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---------------------------------------------------------------- ground

/** The valley floor is four level benches with a concrete wall between each pair. */
export const BENCH = { station: 22, tank: 16, a: 11, b: 6.5, low: 1.5 } as const;
export const STEPS = [
  { z: -40, hi: BENCH.station, lo: BENCH.tank },
  { z: -24, hi: BENCH.tank, lo: BENCH.a },
  { z: -10, hi: BENCH.a, lo: BENCH.b },
  { z: 3, hi: BENCH.b, lo: BENCH.low },
] as const;
/** Half the depth of a wall face, so the terrain grid can put a line on each side of it. */
export const STEP_HALF = 0.3;
/** Half the width of the benches. */
export const FLOOR = 21;

export function floorY(z: number): number {
  let y: number = BENCH.station;
  for (const s of STEPS) y += (s.lo - s.hi) * clamp01((z - (s.z - STEP_HALF)) / (2 * STEP_HALF));
  return y - 1.5 * smooth(20, 60, z);
}
/** Half the width of the level ground: the benches, the plateau behind the station, the plain in front. */
export const halfWidth = (z: number): number => FLOOR + 45 * smooth(3, 70, z) + 220 * smooth(70, 170, z) + 70 * smooth(-40, -64, z);
const ridge = (z: number): number => 44 - 26 * smooth(-20, 90, z) - 16 * smooth(90, 200, z);

export function ground(x: number, z: number): number {
  const floor = floorY(z);
  const out = Math.abs(x) - halfWidth(z);
  // Low hills behind the plateau, away from the line the camera looks along.
  const back = smooth(-90, -200, z) * smooth(40, 130, Math.abs(x)) * 30 * noise(x * 0.015 + 3, z * 0.015);
  if (out <= 0) return floor + (noise(x * 0.4, z * 0.4) - 0.5) * 0.1 + back;
  const k = smooth(0, 36, out);
  return floor + (ridge(z) - floor) * k + (noise(x * 0.08, z * 0.08) - 0.5) * 10 * k + (noise(x * 0.31, z * 0.31) - 0.5) * 2.4 * Math.min(1, out / 6) + back;
}

// ---------------------------------------------------------------- built things

export interface FieldPlot {
  cx: number;
  cz: number;
  /** Size across the valley and along it. */
  w: number;
  d: number;
  y: number;
}
/** Terrace A, Terrace B, Lowland C: plot areas are in the ratio of their water needs, about 2 : 3 : 5. */
export const FIELDS: readonly FieldPlot[] = [
  { cx: -10.5, cz: -17, w: 9, d: 6, y: BENCH.a },
  { cx: 10.5, cz: -3.6, w: 11, d: 7, y: BENCH.b },
  { cx: 0, cz: 11.5, w: 17, d: 8.5, y: BENCH.low },
];

export const TANK = { x0: -8, x1: 8, z0: -37.4, z1: -27.6, wall: 0.8, base: BENCH.tank, top: BENCH.tank + 3.2 } as const;
/** x of the three gates in the reservoir's front wall, for A, B and C. */
export const GATES = [-5, 5, 0] as const;

const drop = (x: number, step: (typeof STEPS)[number]): P3[] => [
  [x, step.hi, step.z - 0.45],
  [x, step.lo, step.z + 0.65],
];
/** One channel per field, from its gate to the field's upper edge. They drop down a chute at each wall. */
export const CHANNELS: readonly (readonly P3[])[] = [
  [[-5, BENCH.tank, TANK.z1], ...drop(-5, STEPS[1]), [-7.6, BENCH.a, -21.7], [-10.5, BENCH.a, -20.1]],
  [[5, BENCH.tank, TANK.z1], ...drop(5, STEPS[1]), ...drop(5, STEPS[2]), [7.6, BENCH.b, -8.3], [10.5, BENCH.b, -7.2]],
  [[0, BENCH.tank, TANK.z1], ...drop(0, STEPS[1]), ...drop(0, STEPS[2]), ...drop(0, STEPS[3]), [0, BENCH.low, 7.2]],
];
const STREAM_HEAD: P3 = [0, 1.3, 25];
/** Where water a field cannot use goes: past the field, over the walls below it and into the stream bed. */
export const SPILLS: readonly (readonly P3[])[] = [
  [[-10.5, BENCH.a, -14], ...drop(-10.5, STEPS[2]), [-12.5, BENCH.b, -3], ...drop(-12.5, STEPS[3]), [-11.5, BENCH.low, 17], [-4, 1.4, 22.5], STREAM_HEAD],
  [[10.5, BENCH.b, -0.1], ...drop(10.5, STEPS[3]), [11.8, BENCH.low, 17], [4, 1.4, 22.5], STREAM_HEAD],
  [[0, BENCH.low, 15.75], STREAM_HEAD],
];
/** The stream bed that carries on down the valley towards the city, in slow bends. Heights follow the ground. */
export const STREAM: readonly P3[] = Array.from({ length: 20 }, (_, i): P3 => [5 * Math.sin((i * 10) / 21), 0, STREAM_HEAD[2] + i * 10]);
/** Scene units of ribbon width per litre: 1,000 litres would be 3 units wide. Linear, so widths compare honestly. */
export const WIDTH_PER_LITRE = 3 / 1000;

/** City landmarks on the plain below the valley: name, x, z, height of the label anchor. */
export const CITY = [
  { name: "Foundry", x: -72, z: 188, top: 34 },
  { name: "Exchange", x: -12, z: 200, top: 24 },
  { name: "Nexus", x: 76, z: 184, top: 62 },
] as const;

/** Rows of plants inside a field, as [x, z] positions. */
export function plantGrid(field: FieldPlot, across: number, along: number, margin: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < across; i++)
    for (let j = 0; j < along; j++)
      out.push([
        field.cx - field.w / 2 + margin + ((field.w - 2 * margin) * i) / (across - 1),
        field.cz - field.d / 2 + margin + ((field.d - 2 * margin) * j) / (along - 1),
      ]);
  return out;
}
export const BEANS = plantGrid(FIELDS[0]!, 6, 4, 0.9);
export const MAIZE = plantGrid(FIELDS[1]!, 9, 6, 0.75);
export const RICE = plantGrid(FIELDS[2]!, 22, 10, 0.6);

// ---------------------------------------------------------------- camera

export interface View {
  /** The point the camera looks at. */
  target: P3;
  /** Degrees round the target: 0 looks up the valley from below, 180 looks down it from behind the station. */
  az: number;
  /** Degrees above the horizon. Negative looks up from below the target. */
  el: number;
  /** Vertical field of view on wide screens, in degrees. Narrow screens get a wider one. */
  fov: number;
  /** Width of valley that must fit in the clear part of the viewport, on wide and on narrow screens. */
  spanWide: number;
  spanNarrow: number;
  /** Height that must fit. */
  spanV: number;
  /** Fog end, in multiples of the camera distance. */
  haze: number;
  /** Extra elevation at the midpoint of the move into this view, so the camera clears the ridges. */
  arc: number;
  /** On narrow screens, how far above the middle of the viewport the subject sits, as a fraction of its height. */
  riseNarrow: number;
  /** Which DOM labels belong to this view. */
  labels: "none" | "fields" | "city";
}
/** One composed view per chapter, in CHAPTERS order. */
export const VIEWS: readonly View[] = [
  // The whole valley from its lower end.
  { target: [0, 16, -18], az: -6, el: 11, fov: 34, spanWide: 66, spanNarrow: 46, spanV: 50, haze: 3.4, arc: 0, riseNarrow: 0.2, labels: "none" },
  // The three fields from above: the Harvest instrument's display.
  { target: [0, 9, -11], az: -12, el: 46, fov: 34, spanWide: 50, spanNarrow: 44, spanV: 56, haze: 3.4, arc: 0, riseNarrow: 0.15, labels: "fields" },
  // From low on the right bank: the rice in front, the walls and their channels behind, the tower at the top.
  { target: [2, 10, -2], az: 18, el: 9, fov: 52, spanWide: 44, spanNarrow: 30, spanV: 50, haze: 5, arc: 0, riseNarrow: 0.1, labels: "none" },
  // The station, close.
  { target: [0, 31, -46.5], az: -30, el: 4, fov: 34, spanWide: 36, spanNarrow: 24, spanV: 30, haze: 3.6, arc: 0, riseNarrow: 0.1, labels: "none" },
  // Straight down, like a plan.
  { target: [0, 8, -12], az: 0, el: 84, fov: 34, spanWide: 64, spanNarrow: 46, spanV: 78, haze: 4, arc: 0, riseNarrow: 0.1, labels: "fields" },
  // From behind the tower, down the valley to the city.
  { target: [0, 25, 30], az: 179.5, el: 10, fov: 52, spanWide: 89, spanNarrow: 60, spanV: 80, haze: 4.2, arc: 0, riseNarrow: 0.1, labels: "city" },
  // The first view again.
  { target: [0, 16, -18], az: -6, el: 12, fov: 34, spanWide: 66, spanNarrow: 46, spanV: 50, haze: 3.4, arc: 18, riseNarrow: 0.2, labels: "none" },
];

// ---------------------------------------------------------------- paths

export interface PathPoint {
  x: number;
  y: number;
  z: number;
  /** Sideways unit vector, level with the ground. */
  nx: number;
  nz: number;
  /** Distance from the start of the path. */
  s: number;
}
/** Points along a path at most `step` apart. Heights never go below the bench the point is over. */
export function samplePath(path: readonly P3[], step: number): PathPoint[] {
  const out: PathPoint[] = [];
  let s = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const parts = Math.max(1, Math.ceil(len / step));
    for (let k = i === 0 ? 0 : 1; k <= parts; k++) {
      const t = k / parts;
      const z = a[2] + (b[2] - a[2]) * t;
      out.push({
        x: a[0] + (b[0] - a[0]) * t,
        y: Math.max(a[1] + (b[1] - a[1]) * t, floorY(z)),
        z,
        nx: (b[2] - a[2]) / flat,
        nz: -(b[0] - a[0]) / flat,
        s: s + len * t,
      });
    }
    s += len;
  }
  return out;
}

function segmentDistance(x: number, z: number, a: P3, b: P3): number {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const t = clamp01(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
}
export const pathDistance = (x: number, z: number, path: readonly P3[]): number => {
  let d = Infinity;
  for (let i = 0; i < path.length - 1; i++) d = Math.min(d, segmentDistance(x, z, path[i]!, path[i + 1]!));
  return d;
};
const boxDistance = (x: number, z: number, cx: number, cz: number, w: number, d: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - cx) - w / 2), Math.max(0, Math.abs(z - cz) - d / 2));

/** Distance over the ground to the nearest channel, field, reservoir or stream. Recovery spreads out from these. */
export function nearestWater(x: number, z: number): number {
  let d = boxDistance(x, z, 0, (TANK.z0 + TANK.z1) / 2, TANK.x1 - TANK.x0, TANK.z1 - TANK.z0);
  for (const path of [...CHANNELS, STREAM]) d = Math.min(d, pathDistance(x, z, path));
  for (const f of FIELDS) d = Math.min(d, boxDistance(x, z, f.cx, f.cz, f.w, f.d));
  return d;
}
