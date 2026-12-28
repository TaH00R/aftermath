// The terrace site: a reservoir on the top shelf, one walled terrace per field stepping down the slope, the
// channel that feeds them and the compost store. This file lays it out and builds everything that never moves.
// The crisis scene and the city's Fields district both use it, so they are the same place.
import type * as THREE from "three";
import { mulberry32 } from "@aftermath/simulation";
import { APRON_END } from "./crisisModel.js";
import type { Box, V3 } from "./frame.js";
import { fbm, Geo, heightfield, lerp, smooth, woods } from "./geo.js";
import { mix, TONE } from "./palette.js";
import type { Spot } from "./props.js";

/** Height between terraces, and a terrace's depth from its back wall to its front edge. */
export const STEP = 1.1;
export const LEVEL_DEPTH = 3;
export const FIELD_DEPTH = 2.2;
/** West and east ends of the shelves. Terraces start at x = 0, where the water comes in. */
export const X0 = -3.2;
export const X1 = 10.9;
export const CHANNEL_X = -1.5;
export const TOP_DEPTH = 5.2;
/** Ground level below the lowest terrace. */
export const FLOOR = -1.7;
/** Across a terrace, from its back edge: the centres of the four planted ridges and the five furrows between them. */
export const RIDGES = [0.3275, 0.8425, 1.3575, 1.8725] as const;
export const FURROWS = [0.07, 0.585, 1.1, 1.615, 2.13] as const;

/** Crates on the dock in front of the lowest terrace: their size, and the length each one takes. */
export const CRATE = { size: 0.4, pitch: 0.5 } as const;
export const dockAt = (site: Pick<Site, "zEnd">, crate: number): { x: number; y: number; z: number } => ({ x: crate * CRATE.pitch, y: FLOOR + 0.22, z: site.zEnd + 1.35 });

export interface Level {
  /** Height of the shelf. */
  y: number;
  /** Back of the shelf, and the back, front and middle of its bed. */
  z0: number;
  fz0: number;
  fz1: number;
  zc: number;
  /** Length of the bed: the field's water need on the shared scale. */
  length: number;
}
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
}
export interface Site {
  levels: Level[];
  topY: number;
  zEnd: number;
  /** Inside of the reservoir; y is its floor. */
  basin: Rect & { depth: number };
  /** The sight gauge on the reservoir's front wall. */
  gauge: { x: number; y: number; z: number; h: number };
  store: Rect;
  /** The points a camera must keep in view to show the whole site. */
  frame: V3[];
  /** The site and the ground around it: what the sun's shadow has to cover. */
  extent: Box;
}

export function layoutSite(lengths: readonly number[]): Site {
  const n = lengths.length;
  const topY = n * STEP;
  const zEnd = n * LEVEL_DEPTH;
  const levels = lengths.map((length, i) => {
    const z0 = i * LEVEL_DEPTH;
    const fz0 = z0 + 0.42;
    return { y: (n - 1 - i) * STEP, z0, fz0, fz1: fz0 + FIELD_DEPTH, zc: fz0 + FIELD_DEPTH / 2, length };
  });
  const basin = { x0: -2.3, x1: 3.3, z0: -4.5, z1: -1.5, y: topY + 0.15, depth: 1.5 };
  return {
    levels,
    topY,
    zEnd,
    basin,
    gauge: { x: 2.5, y: basin.y, z: basin.z1 + 0.3, h: basin.depth },
    store: { x0: 5.5, x1: 8.9, z0: -4.4, z1: -1.8, y: topY },
    frame: [X0, X1].flatMap((x): V3[] => [[x, topY + 3.3, basin.z0], [x, topY, -TOP_DEPTH], [x, FLOOR - 0.4, zEnd + 2.6], [x, (levels[n - 1]?.y ?? 0) + 0.5, zEnd]]),
    extent: { min: [X0 - 9, FLOOR - 2, -TOP_DEPTH - 9], max: [X1 + 13, topY + 4, zEnd + 9] },
  };
}

/** Litres between ruler marks: a round number that puts the marks about 0.8 world units apart. */
export function rulerStep(scale: number): number {
  const raw = 0.8 / scale;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
}

const MOSSY = { top: TONE.moss, topShare: 0.4 };

/** Everything on the site that does not change with the state, as one mesh. `scale` is world units per litre. */
export function buildSite(site: Site, scale: number, dock: { slots: number; goal: number | null }): THREE.BufferGeometry {
  const g = new Geo(5);
  const W = X1 - X0;
  const cx = (X0 + X1) / 2;
  const tick = rulerStep(scale) * scale;

  // Shelves: an earth block. The station yard on top is paved. Lower down only the walk beside the channel is,
  // and the rest is bare ground with a few slabs left.
  const shelf = (y: number, z0: number, depth: number, paved: number): void => {
    g.box(W, 4, depth, cx, y - 4, z0 + depth / 2, TONE.earthDark);
    const rows = Math.round(depth / 1.5);
    const d = depth / rows;
    for (let x = X0; x < X1 - 0.05; x += 1.41) {
      for (let r = 0; r < rows; r++) {
        const w = Math.min(1.41, X1 - x);
        const zc = z0 + (r + 0.5) * d;
        if (g.rand() < (x < -0.5 ? 0.92 : paved)) g.box(w - 0.04, 0.07, d - 0.04, x + w / 2, y - 0.02, zc, g.rand() < 0.3 ? mix(TONE.concrete, TONE.moss, 0.5) : TONE.concrete, { vary: 0.1 });
        else g.box(w, 0.04, d, x + w / 2, y - 0.02, zc, landTone(x + w / 2, zc, 0), { vary: 0.1 });
      }
    }
  };
  shelf(site.topY, -TOP_DEPTH, TOP_DEPTH, 0.8);
  for (const L of site.levels) shelf(L.y, L.z0, LEVEL_DEPTH, 0.12);

  // Retaining walls. The wall below a terrace carries a ruler on the shared litre scale: a tooth every `tick`.
  const wall = (z: number, y: number, h: number, ruled: boolean): void => {
    for (let x = X0; x < X1 - 0.05; x += 1.41) {
      const w = Math.min(1.41, X1 - x);
      g.box(w - 0.05, h - g.rand() * 0.09, 0.3, x + w / 2, y, z + 0.15, TONE.concrete, { vary: 0.13, ...MOSSY });
    }
    for (let x = X0 + 0.25; x < X1; x += 2.82) g.box(0.36, h + 0.04, 0.44, x, y, z + 0.22, TONE.concreteDark);
    g.box(W + 0.5, 0.13, 0.56, cx, y + h - 0.03, z + 0.22, TONE.concreteLight, { top: TONE.moss, topShare: 0.25 });
    g.box(W + 0.1, 0.2, 0.38, cx, y, z + 0.19, TONE.concreteDark, { top: TONE.moss, topShare: 0.5 }); // a damp foot
    for (let i = 0; i < 7; i++) g.box(0.1 + g.rand() * 0.14, 0.25 + g.rand() * 0.4, 0.02, X0 + 0.6 + g.rand() * (W - 1.2), y + 0.2, z + 0.31, mix(TONE.concrete, TONE.moss, 0.6), { vary: 0.1 }); // moss creeping up
    if (!ruled) return;
    for (let i = 0; i * tick <= APRON_END + 0.01; i++) {
      const len = i % 2 === 0 ? 0.42 : 0.2;
      g.box(0.09, len, 0.05, i * tick, y + h - 0.04 - len, z + 0.5, TONE.mark, { vary: 0 });
    }
  };
  site.levels.forEach((L, i) => wall(L.z0, L.y, STEP, i > 0));
  wall(site.zEnd, FLOOR - 1.3, 1.3 - FLOOR, true); // the lowest wall goes down into the ground, which is not level there
  for (const x of [X0 - 0.15, X1 + 0.15]) {
    g.box(0.3, 2.7, TOP_DEPTH, x, site.topY - 2.6, -TOP_DEPTH / 2, TONE.concrete, MOSSY);
    for (const L of site.levels) g.box(0.3, 2.7, LEVEL_DEPTH, x, L.y - 2.6, L.z0 + LEVEL_DEPTH / 2, TONE.concrete, MOSSY);
  }

  // A flume: two kerbs and a dark floor.
  const flumeZ = (x: number, y: number, za: number, zb: number): void => {
    for (const side of [-0.27, 0.27]) g.box(0.1, 0.22, zb - za, x + side, y, (za + zb) / 2, TONE.concrete);
    g.box(0.44, 0.07, zb - za, x, y, (za + zb) / 2, TONE.concreteDark, { vary: 0.03 });
  };
  const flumeX = (z: number, y: number, xa: number, xb: number, wide = 0.27): void => {
    for (const side of [-wide, wide]) g.box(xb - xa, 0.22, 0.1, (xa + xb) / 2, y, z + side, TONE.concrete);
    g.box(xb - xa, 0.07, wide * 2 - 0.1, (xa + xb) / 2, y, z, TONE.concreteDark, { vary: 0.03 });
  };

  // Terraces: a kerbed bed, posts at its far end (its full water need), and a chute for water that runs past the end.
  site.levels.forEach((L, i) => {
    const last = i === site.levels.length - 1;
    for (const z of [L.fz0 - 0.06, L.fz1 + 0.06]) {
      g.box(L.length + 0.24, 0.17, 0.12, L.length / 2, L.y, z, TONE.concreteLight, { vary: 0.1 });
      g.box(0.2, 0.46, 0.2, L.length + 0.06, L.y, z, TONE.concreteLight, { top: TONE.moss });
    }
    for (const z of [L.fz0 + 0.38, L.fz1 - 0.38]) g.box(0.12, 0.17, 0.76, -0.06, L.y, z, TONE.concreteLight);
    g.box(0.12, 0.1, FIELD_DEPTH, L.length + 0.06, L.y, L.zc, TONE.concreteDark);
    flumeX(L.zc, L.y, L.length + 0.12, APRON_END, 0.3);
    // the feed: a drop down the wall behind, a run along the shelf, a branch to the bed and its sluice frame
    g.box(0.64, STEP + 0.12, 0.12, CHANNEL_X, L.y, L.z0 + 0.58, TONE.concreteDark, { vary: 0.03 });
    for (const side of [-0.27, 0.27]) g.box(0.1, STEP + 0.12, 0.22, CHANNEL_X + side, L.y, L.z0 + 0.6, TONE.concrete);
    flumeZ(CHANNEL_X, L.y, L.z0 + 0.64, last ? L.zc + 0.27 : L.z0 + LEVEL_DEPTH + 0.5);
    flumeX(L.zc, L.y, CHANNEL_X + 0.32, -0.12);
    for (const z of [L.zc - 0.33, L.zc + 0.33]) g.box(0.09, 0.7, 0.09, -0.3, L.y, z, TONE.rust);
    g.box(0.09, 0.09, 0.75, -0.3, L.y + 0.7, L.zc, TONE.rust);
  });

  // Reservoir: an open basin. Marks every tenth of its depth on the far wall, and a sight gauge on the front.
  const b = site.basin;
  const rim = b.y + b.depth - site.topY;
  const bw = b.x1 - b.x0;
  const bd = b.z1 - b.z0;
  const bx = (b.x0 + b.x1) / 2;
  const bz = (b.z0 + b.z1) / 2;
  g.box(bw + 0.6, 0.15, bd + 0.6, bx, site.topY, bz, TONE.concreteDark);
  for (const z of [b.z0 - 0.15, b.z1 + 0.15]) g.box(bw + 0.6, rim, 0.3, bx, site.topY, z, TONE.concrete, { vary: 0.1, ...MOSSY });
  for (const x of [b.x0 - 0.15, b.x1 + 0.15]) g.box(0.3, rim, bd, x, site.topY, bz, TONE.concrete, { vary: 0.1, ...MOSSY });
  for (const x of [b.x0 - 0.2, bx, b.x1 + 0.2]) for (const z of [b.z0 - 0.3, b.z1 + 0.3]) g.box(0.44, rim + 0.1, 0.36, x, site.topY, z, TONE.concreteDark, MOSSY);
  for (let i = 1; i <= 10; i++) g.box(i % 5 === 0 ? 1 : 0.5, 0.04, 0.03, b.x1 - 0.8, b.y + (b.depth * i) / 10 - 0.02, b.z0 + 0.015, TONE.mark, { vary: 0 });
  const q = site.gauge;
  g.box(0.36, q.h + 0.16, 0.06, q.x, q.y - 0.08, q.z + 0.03, TONE.pit, { vary: 0 });
  for (let i = 0; i <= 10; i++) g.box(i % 5 === 0 ? 0.22 : 0.12, 0.035, 0.04, q.x + 0.3, q.y + (q.h * i) / 10 - 0.0175, q.z + 0.03, TONE.mark, { vary: 0 });
  // outlet, valve wheel, and the flume from the reservoir to the first drop
  g.cyl(0.15, 0.15, 0.5, CHANNEL_X, site.topY + 0.32, b.z1 + 0.28, TONE.rust, { rot: [Math.PI / 2, 0, 0], sides: 7 });
  g.box(0.05, 0.55, 0.05, CHANNEL_X, site.topY + 0.45, b.z1 + 0.5, TONE.rust);
  g.cyl(0.24, 0.24, 0.05, CHANNEL_X, site.topY + 1, b.z1 + 0.5, TONE.rust, { rot: [Math.PI / 2, 0, 0], sides: 8 });
  flumeZ(CHANNEL_X, site.topY, b.z1 + 0.7, 0.5);
  // a ladder and a walkway, for scale
  for (let i = 0; i < 6; i++) g.box(0.4, 0.035, 0.05, b.x1 + 0.34, site.topY + 0.22 + i * 0.26, bz + 0.6, TONE.rust);
  for (const z of [bz + 0.4, bz + 0.8]) g.box(0.04, rim + 0.3, 0.04, b.x1 + 0.34, site.topY, z, TONE.rust);

  // Compost store: a low three-walled bay with what is left of its roof frame.
  const s = site.store;
  const sw = s.x1 - s.x0;
  const sd = s.z1 - s.z0;
  g.box(sw, 0.08, sd, (s.x0 + s.x1) / 2, s.y, (s.z0 + s.z1) / 2, TONE.concreteDark);
  g.box(sw + 0.3, 0.95, 0.22, (s.x0 + s.x1) / 2, s.y, s.z0 - 0.04, TONE.concrete, { vary: 0.1, ...MOSSY });
  for (const x of [s.x0 - 0.04, s.x1 + 0.04]) g.box(0.22, 0.7, sd, x, s.y, (s.z0 + s.z1) / 2, TONE.concrete, { vary: 0.1, ...MOSSY });
  for (const x of [s.x0, s.x1]) g.box(0.14, 1.75, 0.14, x, s.y, s.z0, TONE.timber);
  for (const x of [s.x0, s.x1]) g.box(0.14, 1.35, 0.14, x, s.y, s.z1, TONE.timber);
  for (const x of [s.x0, (s.x0 + s.x1) / 2, s.x1]) g.box(0.08, 0.08, sd + 0.5, x, s.y + 1.52, (s.z0 + s.z1) / 2, TONE.timber, { rot: [0.15, 0, 0] });

  // Tools left by the store: a wheelbarrow, two crates and a spade.
  const tx = s.x0 - 1.1;
  const tz = s.z1 + 0.9;
  g.box(0.62, 0.2, 0.42, tx, s.y + 0.22, tz, TONE.rust, { rot: [0, 0.5, 0.12] });
  g.cyl(0.14, 0.14, 0.06, tx + 0.34, s.y + 0.14, tz - 0.19, TONE.pit, { rot: [Math.PI / 2, 0.5, 0], sides: 7 });
  for (const side of [-0.16, 0.16]) g.box(0.5, 0.03, 0.03, tx - 0.42 + side * 0.5, s.y + 0.3, tz + 0.23 + side, TONE.timber, { rot: [0, 0.5, 0.1] });
  g.box(0.4, 0.3, 0.4, s.x1 + 0.6, s.y + 0.05, s.z1 - 0.3, TONE.timber, { rot: [0, 0.3, 0], vary: 0.14 });
  g.box(0.36, 0.26, 0.36, s.x1 + 0.7, s.y + 0.35, s.z1 - 0.34, TONE.timber, { rot: [0, -0.2, 0], vary: 0.14 });
  g.box(0.03, 0.8, 0.03, tx + 0.9, s.y + 0.05, tz + 0.5, TONE.timber, { rot: [0.12, 0, 0.1] });

  // The dock: a slab with a line for every fifth crate, and a flagged post where the harvest meets the goal.
  const d0 = dockAt(site, 0);
  const dockLength = dock.slots * CRATE.pitch;
  g.box(dockLength + 0.3, 1.6, 0.8, d0.x + dockLength / 2, d0.y - 1.6, d0.z, TONE.concreteDark, { top: TONE.concrete });
  for (let c = 0; c <= dock.slots; c += 5) g.box(0.05, 0.03, 0.8, dockAt(site, c).x, d0.y, d0.z, TONE.mark, { vary: 0 });
  if (dock.goal !== null) {
    const at = dockAt(site, dock.goal);
    for (const z of [at.z - 0.36, at.z + 0.36]) g.box(0.06, 1.05, 0.06, at.x, at.y, z, TONE.mark, { vary: 0 });
    g.box(0.06, 0.06, 0.78, at.x, at.y + 1.02, at.z, TONE.mark, { vary: 0 });
    g.box(0.4, 0.26, 0.03, at.x + 0.22, at.y + 0.8, at.z + 0.36, TONE.mark, { vary: 0 });
  }

  // A soil probe at the head of each terrace: where a reading is taken. It shows no value.
  for (const L of site.levels) {
    g.cyl(0.03, 0.03, 0.95, 0.32, L.y, L.fz0 - 0.22, TONE.rust, { sides: 5 });
    g.box(0.24, 0.2, 0.12, 0.32, L.y + 0.85, L.fz0 - 0.22, TONE.concreteLight, { vary: 0 });
    g.box(0.16, 0.1, 0.02, 0.32, L.y + 0.9, L.fz0 - 0.15, TONE.panel, { vary: 0 });
  }

  // Scenery: the road past the dock, the settlement it leads to, and a dry water tower on the hill.
  for (const [x, z, turn] of roadSlabs(site)) if (g.rand() < 0.9) g.box(0.92, 0.5, 1.15, x, siteHill(site, x, z) - 0.42, z, g.rand() < 0.3 ? mix(TONE.concrete, TONE.moss, 0.5) : TONE.concrete, { rot: [0, turn, 0], vary: 0.1 });
  for (const [dx, dz, w, dp, h, turn] of HOUSES) {
    const x = SETTLEMENT.x + dx;
    const z = SETTLEMENT.z + dz;
    const y = siteHill(site, x, z) - 0.5;
    const put = (part: (t: { rot: [number, number, number] }) => void): void => part({ rot: [0, turn, 0] });
    put((t) => g.box(w, h + 0.5, dp, x, y, z, TONE.concreteLight, { ...t, vary: 0.08 }));
    // A gable roof of clay tiles: two slopes meeting over the middle, and a chimney through one of them.
    const along = (a: number): [number, number] => [x + Math.cos(turn) * a, z - Math.sin(turn) * a];
    const [rx, rz] = along(w / 4 + 0.06);
    const [lx, lz] = along(-w / 4 - 0.06);
    g.wedge(w / 2 + 0.12, 0.62, dp + 0.3, rx, y + h + 0.5, rz, TONE.tile, { rot: [0, turn, 0], vary: 0.1 });
    g.wedge(w / 2 + 0.12, 0.62, dp + 0.3, lx, y + h + 0.5, lz, TONE.tile, { rot: [0, turn + Math.PI, 0], vary: 0.1 });
    const [cx, cz] = along(w * 0.22);
    g.box(0.2, 0.75, 0.2, cx, y + h + 0.5, cz, TONE.concreteDark, { rot: [0, turn, 0], vary: 0.05 });
    const front = (along: number, up: number, ww: number, hh: number, tone: THREE.Color): void =>
      void g.box(ww, hh, 0.04, x + Math.sin(turn) * (dp / 2) + Math.cos(turn) * along, y + up, z + Math.cos(turn) * (dp / 2) - Math.sin(turn) * along, tone, { rot: [0, turn, 0], vary: 0 });
    front(-w * 0.22, 0.5, 0.3, 0.6, TONE.timber);
    front(w * 0.2, 0.85, 0.32, 0.26, TONE.lamp);
  }
  const wx = X1 + 2.6;
  const wz = -TOP_DEPTH - 0.6;
  const wy = siteHill(site, wx, wz) - 0.3;
  for (const dx of [-0.6, 0.6]) for (const dz of [-0.6, 0.6]) g.box(0.12, 3, 0.12, wx + dx, wy, wz + dz, TONE.rust);
  for (const h of [1, 2]) for (const dz of [-0.6, 0.6]) g.box(1.3, 0.07, 0.07, wx, wy + h, wz + dz, TONE.rust);
  g.cyl(0.95, 0.95, 1.3, wx, wy + 3, wz, TONE.concreteDark, { sides: 9, vary: 0.14 });
  g.cyl(0.1, 1.05, 0.5, wx, wy + 4.3, wz, TONE.rust, { sides: 9 });

  // What is left of the research station: an instrument mast, broken walls with their rebar, a fallen slab.
  const mx = 4.5;
  const mz = -0.9;
  g.cyl(0.04, 0.07, 3.6, mx, site.topY, mz, TONE.rust, { sides: 5 });
  g.box(1.1, 0.05, 0.05, mx, site.topY + 3.1, mz, TONE.rust);
  for (const dx of [-0.5, 0.5]) g.blob(0.1, 0.1, 0.1, mx + dx, site.topY + 3.2, mz, TONE.concreteLight);
  g.box(0.5, 0.34, 0.03, mx + 0.1, site.topY + 2.3, mz + 0.08, TONE.panel, { rot: [-0.5, 0.3, 0], vary: 0 });
  g.box(0.3, 0.34, 0.26, mx, site.topY + 1.2, mz, TONE.concreteLight, { top: TONE.moss });
  const ruin = (x: number, z: number, w: number, h: number, turn: number): void => {
    const y = siteHill(site, x, z) - 0.4;
    g.box(w, h, 0.42, x, y, z, TONE.concrete, { rot: [0, turn, 0], vary: 0.14, ...MOSSY });
    g.box(w * 0.45, h * 0.5, 0.42, x + Math.cos(turn) * w * 0.72, y, z - Math.sin(turn) * w * 0.72, TONE.concreteDark, { rot: [0, turn, 0], ...MOSSY });
    for (let i = 0; i < 3; i++) g.cyl(0.02, 0.02, 0.5 + g.rand() * 0.4, x + (i - 1) * w * 0.3, y + h - 0.05, z, TONE.rust, { rot: [g.rand() * 0.5 - 0.25, 0, g.rand() * 0.6 - 0.3], sides: 4 });
  };
  ruin(-1, -TOP_DEPTH - 1.9, 3.4, 2.1, 0.08);
  ruin(4.6, -TOP_DEPTH - 2.5, 2.6, 2.5, -0.2);
  ruin(9, -TOP_DEPTH - 1.7, 2.2, 1.5, 0.3);
  g.box(2.6, 0.3, 1.8, 7.6, siteHill(site, 7.6, -TOP_DEPTH - 3.8) - 0.1, -TOP_DEPTH - 3.8, TONE.concreteDark, { rot: [0.3, 0.5, 0.1], ...MOSSY });
  return g.build();
}

const SETTLEMENT = { x: -8.6, z: 5.6 } as const;
/** Houses: offset from the settlement's middle, width, depth, height, turn. */
const HOUSES = [
  [-1.7, -1.8, 1.7, 1.3, 1, 0.5],
  [0.7, -1.2, 1.4, 1.2, 1.25, 0.25],
  [-3.2, 0.5, 1.5, 1.3, 1.1, 0.8],
  [-0.9, 1.3, 1.9, 1.3, 1, 0.35],
  [1.6, 1.4, 1.2, 1.1, 0.9, 0.1],
] as const;

/** The road: slabs from the settlement down to the dock and on along the valley, each [x, z, turn]. */
function roadSlabs(site: Site): [number, number, number][] {
  const line: [number, number][] = [[SETTLEMENT.x - 0.4, SETTLEMENT.z + 2.8], [-5.6, site.zEnd + 1.6], [-2.6, site.zEnd + 2.5], [12, site.zEnd + 2.6], [30, site.zEnd + 1.4]];
  const out: [number, number, number][] = [];
  for (let i = 1; i < line.length; i++) {
    const [x0, z0] = line[i - 1]!;
    const [x1, z1] = line[i]!;
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.98);
    for (let s = 0; s < n; s++) out.push([lerp(x0, x1, s / n), lerp(z0, z1, s / n), -Math.atan2(z1 - z0, x1 - x0)]);
  }
  return out;
}

/** The colour of open ground. Moss and dry patches fade in and out; steep faces are bare rock; `bed` (0..1) is how much of a dry riverbed it is. */
export function landTone(x: number, z: number, steep: number, bed = 0): THREE.Color {
  if (steep > 0.36) return TONE.rock;
  const moss = smooth(0.4, 0.66, fbm(x * 0.21 + 11, z * 0.21 + 4));
  const dry = smooth(0.5, 0.8, fbm(x * 0.13 - 6, z * 0.13 + 19)) * (1 - moss);
  const tone = mix(TONE.ground, TONE.mossy, moss).lerp(TONE.groundDry, dry * 0.7);
  return bed > 0 ? tone.lerp(TONE.gravel, bed) : tone;
}

/** The dry riverbed in front of the site: its line, and how deep it lies below the foot of the lowest wall. */
const riverZ = (site: Site, x: number): number => site.zEnd + 6 + Math.sin(x * 0.12 + 1) * 2;
const RIVER_DEPTH = 1.7;
/** Old terraces, long abandoned, still step the hillside around the site. `weight` is how sharp the steps are. */
const benched = (y: number, weight: number): number => lerp(y, Math.round(y / STEP) * STEP - 0.2, weight);

/**
 * The natural ground around the site, in the site's own coordinates. The shelves are cut into a hillside: the
 * slope carries on beside them and rises behind them. In front it runs out to a dry riverbed and the far bank,
 * unless `river` is false (the city has its own valley floor).
 */
export function siteHill(site: Site, x: number, z: number, river = true): number {
  const zTop = -TOP_DEPTH;
  const zEnd = site.zEnd;
  const out = Math.max(X0 - x, x - X1, 0);
  const rough = fbm(x * 0.16 + 3.1, z * 0.16 - 7.7) - 0.5;
  const side = x < X0 ? (X0 - x) * 0.1 : -smooth(2, 18, x - X1) * 2.2; // the hill climbs to the west and falls to the east
  if (z < zTop) {
    const y = site.topY - 0.1 + (zTop - z) * 0.42 + side + rough * Math.min(3.2, (zTop - z) * 0.5 + out * 0.3);
    return benched(y, 0.75 * smooth(0.5, 3, zTop - z) * (1 - smooth(14, 28, zTop - z)));
  }
  if (z < zEnd) {
    const stair = z < 0 ? site.topY : site.levels[Math.floor(z / LEVEL_DEPTH)]!.y;
    if (out === 0) return stair - 0.7; // under the shelves
    const slope = lerp(site.topY, FLOOR, (z - zTop) / (zEnd - zTop));
    const y = lerp(stair - 0.3, slope + side, smooth(0, 2.6, out)) + rough * Math.min(2.4, out * 0.3);
    return benched(y, 0.75 * smooth(1.5, 4, out) * (1 - smooth(16, 30, out)));
  }
  const ahead = z - zEnd;
  const floor = FLOOR - 0.1 + side * 0.5;
  if (!river) return floor - smooth(0, 6, ahead) * 0.5 + rough * Math.min(2, ahead * 0.3);
  const bank = smooth(1.4, 5.2, Math.abs(z - riverZ(site, x)));
  return lerp(floor - RIVER_DEPTH, floor, bank) + smooth(9, 24, ahead) * 5.5 + rough * Math.min(2, ahead * 0.25) * bank;
}

/** The ground around the site as one faceted mesh. */
export function buildSiteTerrain(site: Site): THREE.BufferGeometry {
  return heightfield(
    X0 - 36, -TOP_DEPTH - 36, X1 + 44, site.zEnd + 32, 1.25,
    (x, z) => siteHill(site, x, z),
    (x, z, _y, steep) => landTone(x, z, steep, z > site.zEnd ? 1 - smooth(1, 3.6, Math.abs(z - riverZ(site, x))) : 0),
  );
}

/** Rocks, dead trees and scrub on the ground around the site, and rubble on its shelves. */
export function siteSpots(site: Site, seed = 9): Spot[] {
  const rand = mulberry32(seed);
  const out: Spot[] = [];
  const road = roadSlabs(site);
  const taken = (x: number, z: number): boolean => Math.hypot(x - SETTLEMENT.x + 0.8, z - SETTLEMENT.z) < 4.4 || road.some(([a, b]) => Math.hypot(x - a, z - b) < 1.3) || (x > -0.8 && x < X1 && z > site.zEnd && z < site.zEnd + 2.2);
  // Reeds stand in clumps along both edges of the old riverbed.
  for (let i = 0; i < 90; i++) {
    const clump = X0 - 12 + (i % 15) * 2.6;
    const x = clump + (rand() - 0.5) * 1.5;
    const z = riverZ(site, clump) + (i % 2 ? 2.2 : -2.2) + (rand() - 0.5) * 0.9;
    if (!taken(x, z)) out.push({ kind: "reed", x, y: siteHill(site, x, z), z, size: 0.7 + rand() * 0.6, turn: rand() * 6.28 });
  }
  for (let i = 0; i < 300; i++) {
    const x = X0 - 24 + rand() * (X1 - X0 + 52);
    const z = -TOP_DEPTH - 22 + rand() * (TOP_DEPTH + site.zEnd + 40);
    const roll = rand();
    if (x > X0 - 0.7 && x < X1 + 0.7 && z > -TOP_DEPTH - 0.5 && z < site.zEnd + 0.9) continue;
    if (taken(x, z)) continue;
    const inBed = z > site.zEnd && Math.abs(z - riverZ(site, x)) < 3; // only stones lie in the riverbed
    const kind = roll < 0.46 || inBed ? "rock" : roll < 0.7 ? "dead" : "scrub";
    out.push({ kind, x, y: siteHill(site, x, z), z, size: kind === "dead" ? 1.3 + rand() * 1.6 : kind === "rock" ? 0.2 + rand() * rand() * 1.1 : 0.25 + rand() * 0.4, turn: rand() * 6.28 });
  }
  // Woods behind and beside the site; thinner across the river, where the camera looks from.
  out.push(
    ...woods(31, [X0 - 30, -TOP_DEPTH - 30, X1 + 36, site.zEnd + 26], (x, z) => siteHill(site, x, z), (x, z) => {
      if (taken(x, z) || (z > site.zEnd && Math.abs(z - riverZ(site, x)) < 3.4)) return 0;
      const d = Math.hypot(Math.max(X0 - x, x - X1, 0), Math.max(-TOP_DEPTH - z, z - site.zEnd, 0));
      return smooth(1.2, 5, d) * (1 - smooth(site.zEnd, site.zEnd + 12, z) * 0.8);
    }),
  );
  const shelves = [{ y: site.topY, z0: -TOP_DEPTH, depth: TOP_DEPTH, from: X0 + 0.3, zc: 99 }, ...site.levels.map((L) => ({ y: L.y, z0: L.z0, depth: LEVEL_DEPTH, from: L.length + 0.7, zc: L.zc }))];
  for (const shelf of shelves) {
    for (let i = 0; i < 14; i++) {
      const x = shelf.from + rand() * (X1 - 0.4 - shelf.from);
      const z = shelf.z0 + 0.7 + rand() * (shelf.depth - 1);
      const inBasin = shelf.zc === 99 && ((x > site.basin.x0 - 0.8 && x < site.basin.x1 + 0.8 && z < site.basin.z1 + 0.7) || (x > site.store.x0 - 0.5 && x < site.store.x1 + 0.5 && z < site.store.z1 + 0.3) || Math.abs(x - CHANNEL_X) < 0.6);
      if (inBasin || Math.abs(z - shelf.zc) < 0.5) continue;
      out.push({ kind: rand() < 0.75 ? "rubble" : "scrub", x, y: shelf.y + 0.06, z, size: 0.07 + rand() * 0.12, turn: rand() * 6.28 });
    }
  }
  return out;
}
