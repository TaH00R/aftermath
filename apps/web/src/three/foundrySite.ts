// The Foundry site: yards in a row down a slope of open ground, generators at the top, each load beside its yard,
// and a duct for every line. Built from the scenario's network, so another network needs no new drawing.
import type * as THREE from "three";
import { mulberry32, type BlackoutState } from "@aftermath/simulation";
import type { Box, V3 } from "./frame.js";
import { fbm, Geo, heightfield, smooth, woods } from "./geo.js";
import { TONE } from "./palette.js";
import type { Put } from "./models.js";
import type { Spot } from "./props.js";
import { landTone } from "./site.js";

/** World width of one kilowatt in a duct, and world height of one on a generator's gauge. */
export const KW = 0.016;
export const GAUGE = 0.05;
export const CELL = { size: 0.42, pitch: 0.62 } as const;
export const STORE_HEIGHT = 2;

export type Look = "wind" | "engine" | "battery" | "clinic" | "pump" | "homes" | "workshop";
export interface Node {
  id: string;
  look: Look | "yard";
  x: number;
  z: number;
  /** Half its size on the ground, and its height. */
  half: number;
  tall: number;
}
export interface Duct {
  id: string;
  a: [number, number];
  b: [number, number];
  length: number;
  /** Turn about the vertical that lays a box's x axis along it. */
  turn: number;
  width: number;
  failed: boolean;
  /** How far beside it the spare link lies. */
  beside: number;
}
export interface Pane {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
}
export interface GridSite {
  nodes: Node[];
  ducts: Duct[];
  linkWidth: number;
  /** Where the spare link waits when it is not in use. */
  cart: { x: number; z: number };
  /** Windows, by load: dark in the building, lit by the state. */
  panes: Map<string, Pane[]>;
  meter: { x: number; z: number; dx: number; dz: number; turn: number };
  frame: V3[];
  extent: Box;
}

const STEP = [8, 5] as const;
const LEN = Math.hypot(...STEP);
const lookOf = (name: string): Look => (/turbine|wind/i.test(name) ? "wind" : /batter/i.test(name) ? "battery" : /diesel|generator|set/i.test(name) ? "engine" : /clinic|hospital/i.test(name) ? "clinic" : /pump/i.test(name) ? "pump" : /home|house/i.test(name) ? "homes" : "workshop");

export function layoutGrid(s: BlackoutState): GridSite {
  const nodes: Node[] = s.substations.map((x, i) => ({ id: x.id, look: "yard", x: i * STEP[0], z: i * STEP[1], half: 1.7, tall: 3 }));
  const at = (id: string): Node => nodes.find((n) => n.id === id)!;
  s.generators.forEach((g, i) => {
    const yard = at(s.lines.find((l) => l.from === g.id)!.to);
    const look = lookOf(g.name) === "wind" ? "wind" : lookOf(g.name) === "battery" ? "battery" : "engine";
    nodes.push({ id: g.id, look, x: yard.x + (i % 2 ? -7 : -6.6), z: yard.z + (i % 2 ? 2.8 : -5.4), half: 1.4, tall: look === "wind" ? 6.6 : 2.6 });
  });
  const used = new Map<string, number>();
  for (const l of s.loads) {
    const yard = at(l.at);
    const n = used.get(l.at) ?? 0;
    used.set(l.at, n + 1);
    const side = n % 2 ? -1 : 1; // the first load behind the yard, the next in front of it
    nodes.push({ id: l.id, look: lookOf(l.name), x: yard.x + side * 3.3, z: yard.z - side * 5.2, half: 1.6, tall: lookOf(l.name) === "homes" || lookOf(l.name) === "pump" ? 2.4 : 3 });
  }
  const between = (id: string, from: Node, to: Node, kw: number, failed: boolean): Duct => {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const d = Math.hypot(dx, dz);
    const [ux, uz] = [dx / d, dz / d];
    const a: [number, number] = [from.x + ux * (from.half + 0.2), from.z + uz * (from.half + 0.2)];
    const b: [number, number] = [to.x - ux * (to.half + 0.2), to.z - uz * (to.half + 0.2)];
    return { id, a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]), turn: -Math.atan2(dz, dx), width: kw * KW, failed, beside: 0 };
  };
  const linkWidth = s.link.capacityKw * KW;
  const ducts = [...s.lines.map((l) => between(l.id, at(l.from), at(l.to), l.capacityKw, l.failed)), ...s.loads.map((l) => between(l.id, at(l.at), at(l.id), l.demandKw, false))].map((d) => ({ ...d, beside: d.width / 2 + linkWidth / 2 + 0.32 }));
  const [ux, uz] = [STEP[0] / LEN, STEP[1] / LEN];
  const meter = { x: -uz * 10.4 + 1.5 * ux, z: ux * 10.4 + 1.5 * uz, dx: ux, dz: uz, turn: -Math.atan2(uz, ux) };
  const most = s.loads.reduce((a, l) => a + l.demandKw, 0);
  const rack = Math.min(20, Math.ceil((most * s.maxTicks * s.hoursPerTick) / 50)) * CELL.pitch;
  const frame: V3[] = [
    // A little wider than each object, to leave room for its name.
    ...nodes.flatMap((n): V3[] => [[n.x - n.half - 0.7, 0, n.z - n.half - 0.7], [n.x + n.half + 0.7, 0, n.z + n.half + 0.7], [n.x + n.half + 0.7, 0, n.z - n.half - 0.7], [n.x, n.tall + 0.9, n.z]]),
    [meter.x, 0, meter.z + 0.8],
    [meter.x + ux * rack, 0, meter.z + uz * rack + 0.8],
  ];
  const xs = frame.map((p) => p[0]);
  const zs = frame.map((p) => p[2]);
  const panes = new Map(nodes.filter((n) => n.look !== "yard").map((n) => [n.id, PANES[n.look as Look].map((p) => ({ ...p, x: n.x + p.x, z: n.z + p.z }))]));
  return { nodes, ducts, linkWidth, cart: { x: -3.4, z: 6.4 }, panes, meter, frame, extent: { min: [Math.min(...xs) - 5, -2, Math.min(...zs) - 5], max: [Math.max(...xs) + 5, 7, Math.max(...zs) + 5] } };
}

const PANES: Record<Look, Pane[]> = {
  wind: [], engine: [], battery: [],
  clinic: [{ x: -0.62, y: 1.4, z: 1.02, w: 0.4, h: 0.5 }, { x: 0, y: 1.4, z: 1.02, w: 0.4, h: 0.5 }, { x: 0.62, y: 1.4, z: 1.02, w: 0.4, h: 0.5 }, { x: 0, y: 0.1, z: 1.2, w: 1.5, h: 0.6 }],
  pump: [{ x: 0.75, y: 0.5, z: 0.82, w: 0.5, h: 0.4 }],
  homes: [{ x: -0.95, y: 0.4, z: 0.36, w: 0.4, h: 0.4 }, { x: 0.75, y: 0.4, z: -0.24, w: 0.4, h: 0.4 }, { x: 0.45, y: 0.4, z: 1.5, w: 0.4, h: 0.4 }],
  workshop: [{ x: -0.85, y: 1.45, z: 0.98, w: 0.45, h: 0.5 }, { x: 0, y: 1.45, z: 0.98, w: 0.45, h: 0.5 }, { x: 0.85, y: 1.45, z: 0.98, w: 0.45, h: 0.5 }, { x: 0.5, y: 0.35, z: 0.98, w: 1, h: 0.5 }],
};
const MOSSY = { top: TONE.moss, topShare: 0.4 };

/** Everything on the site that no state changes. */
export function buildGrid(site: GridSite, view: { generators: { id: string; capacity: number; store: number | null }[]; meter: { slots: number; goal: number | null } }): THREE.BufferGeometry {
  const g = new Geo(7);
  for (const n of site.nodes) {
    const { x, z, half } = n;
    g.box(half * 2, 0.5, half * 2, x, -0.38, z, TONE.concreteDark, { top: n.look === "yard" ? TONE.concrete : TONE.earthDark, vary: 0.1 });
    if (n.look === "yard") {
      g.box(1.1, 0.95, 0.8, x - 0.55, 0.12, z - 0.5, TONE.concreteLight, { vary: 0.08 }); // the transformer and its fins
      for (let i = 0; i < 5; i++) g.box(0.07, 0.7, 0.95, x - 0.95 + i * 0.2, 0.2, z - 0.5, TONE.concreteDark);
      for (const dx of [-1.2, 1.2]) g.box(0.12, 2, 0.12, x + dx, 0.1, z - 1.2, TONE.rust);
      g.box(2.6, 0.1, 0.12, x, 2.05, z - 1.2, TONE.rust);
      for (const dx of [-0.7, 0, 0.7]) g.cyl(0.05, 0.08, 0.34, x + dx, 1.72, z - 1.2, TONE.concreteLight, { sides: 6 });
      g.box(0.08, 2.5, 0.08, x + 0.95, 0.1, z + 0.7, TONE.concreteDark);
      g.box(0.34, 0.12, 0.34, x + 0.95, 2.6, z + 0.7, TONE.concreteDark);
      g.box(0.24, 0.2, 0.24, x + 0.95, 2.4, z + 0.7, TONE.pit, { vary: 0 }); // the yard's lamp, unlit
    } else if (n.look === "wind") {
      g.cyl(0.11, 0.24, 5.4, x, 0.1, z, TONE.concreteLight, { sides: 8 });
      g.box(0.34, 0.34, 0.8, x, 5.4, z, TONE.concreteLight);
    } else if (n.look === "engine" || n.look === "battery") {
      if (n.look === "engine") {
        g.box(1.5, 0.9, 1, x - 0.4, 0.1, z - 0.5, TONE.rust, { vary: 0.08 });
        g.cyl(0.08, 0.08, 0.9, x - 0.8, 0.95, z - 0.6, TONE.concreteDark);
      } else for (let i = 0; i < 4; i++) g.box(0.34, 1, 1, x - 1 + i * 0.4, 0.1, z - 0.5, TONE.panel, { top: TONE.concreteLight, vary: 0.05 });
    } else if (n.look === "clinic") {
      g.box(1.7, 2.1, 1.8, x, 0.1, z, TONE.concreteLight, { vary: 0.06, top: TONE.concrete });
      g.box(0.9, 0.05, 0.28, x, 2.5, z, TONE.mark, { vary: 0 });
      g.box(0.28, 0.05, 0.9, x, 2.5, z, TONE.mark, { vary: 0 });
    } else if (n.look === "pump") {
      g.cyl(0.8, 0.85, 1.7, x - 0.6, 0.1, z - 0.3, TONE.panel, { sides: 10 });
      g.box(1.2, 1.1, 1.2, x + 0.75, 0.1, z + 0.2, TONE.concrete, MOSSY);
      g.cyl(0.1, 0.1, 1.3, x - 0.1, 0.5, z + 0.5, TONE.rust, { rot: [0, 0, Math.PI / 2] });
    } else if (n.look === "homes") {
      for (const [dx, dz, h] of [[-0.95, -0.25, 0.95], [0.65, -0.85, 1.1], [0.45, 0.85, 0.9]] as const) {
        g.box(0.8, h * 0.8, 0.8, x + dx, 0.1, z + dz, TONE.concreteLight, { vary: 0.08 });
      }
    } else {
      g.box(2.4, 2, 1.8, x, 0.1, z, TONE.concrete, { vary: 0.1 });
    }
    for (const p of site.panes.get(n.id) ?? []) g.box(p.w, p.h, 0.04, p.x, p.y + 0.1, p.z - 0.02, TONE.pit, { vary: 0 });
    const gen = view.generators.find((v) => v.id === n.id);
    if (gen) {
      const h = gen.capacity * GAUGE;
      g.box(0.4, h + 0.12, 0.08, x + 0.95, 0.1, z + 0.86, TONE.pit, { vary: 0 }); // the gauge, a tooth for every 10 kW
      for (let kw = 0; kw <= gen.capacity; kw += 10) g.box(0.14, 0.03, 0.05, x + 1.24, 0.13 + kw * GAUGE, z + 0.9, TONE.mark, { vary: 0 });
      if (gen.store !== null) {
        for (const dx of [-0.42, 0.42]) for (const dz of [-0.42, 0.42]) g.box(0.07, STORE_HEIGHT + 0.1, 0.07, x - 0.6 + dx, 0.1, z + 0.75 + dz, TONE.concreteLight);
        g.box(0.95, 0.06, 0.95, x - 0.6, STORE_HEIGHT + 0.18, z + 0.75, TONE.concreteLight);
      }
    }
    if (site.panes.has(n.id) && !gen) g.box(0.07, 2.3, 0.07, x - 1.5, 0.1, z + 1.35, TONE.concreteLight, { vary: 0 }); // the pole of its switch flag
  }
  const kerbs = (d: Duct, from: number, to: number): void => {
    const mid = (from + to) / 2;
    const x = d.a[0] + (d.b[0] - d.a[0]) * mid;
    const z = d.a[1] + (d.b[1] - d.a[1]) * mid;
    const len = d.length * (to - from);
    const rot: [number, number, number] = [0, d.turn, 0];
    g.box(len, 0.2, d.width, x, -0.12, z, TONE.concreteDark, { rot, vary: 0.03 });
    for (const side of [-1, 1]) g.box(len, 0.26, 0.09, x + Math.sin(d.turn) * side * (d.width / 2 + 0.045), -0.08, z + Math.cos(d.turn) * side * (d.width / 2 + 0.045), TONE.concrete, { rot, vary: 0.1 });
  };
  for (const d of site.ducts) {
    if (!d.failed) {
      kerbs(d, 0, 1);
      continue;
    }
    kerbs(d, 0, 0.36);
    kerbs(d, 0.64, 1);
    for (let i = 0; i < 12; i++) {
      const t = 0.38 + g.rand() * 0.24;
      g.box(0.2 + g.rand() * 0.4, 0.14, 0.2 + g.rand() * 0.3, d.a[0] + (d.b[0] - d.a[0]) * t + g.rand() - 0.5, -0.05, d.a[1] + (d.b[1] - d.a[1]) * t + g.rand() - 0.5, i % 3 ? TONE.concrete : TONE.rust, { rot: [g.rand(), g.rand() * 3, g.rand()] });
    }
  }
  const { meter: m } = site;
  const long = view.meter.slots * CELL.pitch;
  g.box(long + 0.3, 0.5, 0.8, m.x + (m.dx * long) / 2, -0.32, m.z + (m.dz * long) / 2, TONE.concreteDark, { rot: [0, m.turn, 0], top: TONE.concrete });
  if (view.meter.goal !== null) {
    const along = view.meter.goal * CELL.pitch;
    for (const side of [-0.38, 0.38]) g.box(0.06, 1.1, 0.06, m.x + m.dx * along - m.dz * side, 0.18, m.z + m.dz * along + m.dx * side, TONE.mark, { vary: 0 });
    g.box(0.06, 0.06, 0.8, m.x + m.dx * along, 1.24, m.z + m.dz * along, TONE.mark, { rot: [0, m.turn, 0], vary: 0 });
  }
  return g.build();
}

const near = (site: GridSite, x: number, z: number): number => Math.min(...site.nodes.map((n) => Math.hypot(n.x - x, n.z - z) - n.half), ...site.ducts.map((d) => {
  const [dx, dz] = [d.b[0] - d.a[0], d.b[1] - d.a[1]];
  const t = Math.min(1, Math.max(0, ((x - d.a[0]) * dx + (z - d.a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(d.a[0] + dx * t - x, d.a[1] + dz * t - z) - 0.8;
}), Math.abs((x - site.meter.x) * -site.meter.dz + (z - site.meter.z) * site.meter.dx) + (x < site.meter.x - 2 || x > site.meter.x + 14 ? 9 : 0) - 0.8);

/** Open ground: level where people built, rough around it, with hills behind. */
const ground = (site: GridSite, x: number, z: number): number => {
  const d = near(site, x, z);
  const behind = -(x * 0.45 + z * 0.89) - 8;
  return -0.12 + smooth(1, 9, d) * (fbm(x * 0.14 + 2, z * 0.14 - 5) - 0.42) * 3.4 + smooth(0, 34, behind) * 9 * smooth(2, 12, d);
};
export const buildGround = (site: GridSite): THREE.BufferGeometry =>
  heightfield(site.extent.min[0] - 46, site.extent.min[2] - 62, site.extent.max[0] + 62, site.extent.max[2] + 30, 1.7, (x, z) => ground(site, x, z), (x, z, _y, steep) => landTone(x, z, steep));

export function groundSpots(site: GridSite, cover = true): Spot[] {
  const rand = mulberry32(17);
  const out: Spot[] = [];
  const [a, b] = [site.extent.min, site.extent.max];
  for (let i = 0; i < 260; i++) {
    const x = a[0] - 16 + rand() * (b[0] - a[0] + 32);
    const z = a[2] - 16 + rand() * (b[2] - a[2] + 28);
    const roll = rand();
    if (near(site, x, z) < 1.6 || TOWN.some(([, a, c, size]) => Math.hypot(x - a, z - c) < size * 1.1)) continue;
    const kind = roll < 0.45 ? "rock" : roll < 0.6 ? "rubble" : roll < 0.75 ? "dead" : "scrub";
    out.push({ kind, x, y: ground(site, x, z), z, size: kind === "dead" ? 1.2 + rand() * 1.4 : 0.18 + rand() * rand() * 0.8, turn: rand() * 6.28 });
  }
  out.push(...woods(23, [a[0] - 30, a[2] - 40, b[0] + 40, b[2] + 22], (x, z) => ground(site, x, z), (x, z) => (TOWN.some(([, a, c, size]) => Math.hypot(x - a, z - c) < size * 1.3) ? 0 : 1) * smooth(2, 7, near(site, x, z)) * (1 - smooth(b[2] - 4, b[2] + 8, z) * 0.9), 1, cover));
  return out;
}

/** The buildings that use power, dressed as houses and shops over the plain blocks, and the dark town behind them: [model, x, z, size, turn]. */
const ON: Partial<Record<Look, readonly (readonly [string, number, number, number, number])[]>> = {
  clinic: [["block_a", 0, 0, 1.5, 0]],
  workshop: [["block_b", 0, 0, 1.65, 0]],
  homes: [["home_a", -0.95, -0.25, 1.5, 0], ["home_c", 0.75, -0.85, 1.6, 0], ["home_b", 0.45, 0.85, 1.25, 0]],
};
const TOWN = [
  ["block_h", 13.5, -8.5, 2, -10], ["block_c", 18, -7, 2, -10], ["block_f", 22.5, -4.5, 2, -15], ["block_e", 26.5, -1, 2, -20], ["block_d", 8, -11.5, 2, 0],
  ["home_b", -2.5, 11, 2, 40], ["home_a", 0.4, 13.4, 2, 20], ["home_d", 3.6, 15.4, 1.9, 30], ["watertower", 24, 6, 5, 0], ["wagon", 10.5, 11.4, 1.6, 30], ["dumpster", -8.8, 0.6, 1.6, 20],
] as const;
export function gridModels(site: GridSite): Put[] {
  const put = (m: string, x: number, y: number, z: number, size: number, deg: number): Put => ({ m, x, y, z, size, turn: (deg * Math.PI) / 180 });
  return [
    ...site.nodes.flatMap((n) => (n.look === "yard" ? [] : (ON[n.look] ?? [])).map(([m, dx, dz, size, deg]) => put(m, n.x + dx, m.startsWith("block") ? -0.04 : 0.1, n.z + dz, size, deg))),
    ...TOWN.filter(([, x, z]) => near(site, x, z) > 1.5).map(([m, x, z, size, deg]) => put(m, x, ground(site, x, z) - 0.25, z, size, deg)),
  ];
}
