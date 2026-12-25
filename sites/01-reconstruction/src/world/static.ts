// Everything in the valley that does not move: ground, walls, reservoir, station, poles. One mesh, one draw call.
// Each vertex has a ruined colour, a restored colour and the recovery level at which it starts to turn.
import { BufferAttribute, BufferGeometry, Color, Euler, Mesh, MeshLambertMaterial, Vector3 } from "three";
import { clamp01 } from "../math.js";
import {
  BEANS,
  BENCH,
  CHANNELS,
  FIELDS,
  FLOOR,
  floorY,
  GATES,
  ground,
  halfWidth,
  nearestWater,
  noise,
  pathDistance,
  rng,
  samplePath,
  STEP_HALF,
  STEPS,
  STREAM,
  TANK,
  WIDTH_PER_LITRE,
  type P3,
} from "./layout.js";

type RGB = readonly [number, number, number];
const rgb = (hex: number): RGB => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

const C = {
  concrete: rgb(0x9aa29b),
  slab: rgb(0x7c847e),
  mossWall: rgb(0x5f8068),
  mossTop: rgb(0x77a27a),
  dust: rgb(0x776c58),
  meadow: rgb(0x6c9463),
  scree: rgb(0x605d50),
  shrub: rgb(0x4f7256),
  rock: rgb(0x50534b),
  rockGreen: rgb(0x4b6351),
  gravel: rgb(0x8b846f),
  plain: rgb(0x696351),
  plainGreen: rgb(0x5e8259),
  steel: rgb(0x3b4341),
  wood: rgb(0x8a7a5e),
  white: rgb(0xc9d2cc),
  panel: rgb(0x27384a),
  dark: rgb(0x141a19),
  compost: rgb(0x2f271f),
  trunk: rgb(0x4d4439),
} as const;

/** Width over which a vertex turns from its ruined to its restored colour. */
const TURN = 0.22;

interface BoxOpts {
  /** Centre of the base. */
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Ruined colour, restored colour for the sides, restored colour for the top. */
  a: RGB;
  b?: RGB;
  bTop?: RGB;
  /** Recovery level at which the foot of the box starts to turn. */
  t?: number;
  /** Also build the underside, for slabs seen from below. */
  bottom?: boolean;
}

class Builder {
  readonly pos: number[] = [];
  readonly from: number[] = [];
  readonly to: number[] = [];
  readonly at: number[] = [];
  constructor(readonly rand: () => number) {}

  private vertex(p: P3 | Vector3, a: RGB, b: RGB, t: number, shade: number): void {
    if (p instanceof Vector3) this.pos.push(p.x, p.y, p.z);
    else this.pos.push(p[0], p[1], p[2]);
    this.from.push(a[0] * shade, a[1] * shade, a[2] * shade);
    this.to.push(b[0] * shade, b[1] * shade, b[2] * shade);
    this.at.push(t);
  }
  tri(p0: P3 | Vector3, p1: P3 | Vector3, p2: P3 | Vector3, a: RGB, b: RGB, t: readonly [number, number, number], shade: number): void {
    this.vertex(p0, a, b, t[0], shade);
    this.vertex(p1, a, b, t[1], shade);
    this.vertex(p2, a, b, t[2], shade);
  }
  /** Four corners, anticlockwise seen from outside. */
  quad(p0: P3 | Vector3, p1: P3 | Vector3, p2: P3 | Vector3, p3: P3 | Vector3, a: RGB, b: RGB, t: readonly [number, number, number, number]): void {
    const shade = 0.92 + this.rand() * 0.16;
    this.tri(p0, p1, p2, a, b, [t[0], t[1], t[2]], shade);
    this.tri(p0, p2, p3, a, b, [t[0], t[2], t[3]], shade);
  }
  box(o: BoxOpts): void {
    const turn = new Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    const c = (x: number, y: number, z: number): Vector3 => new Vector3((x * o.sx) / 2, y * o.sy, (z * o.sz) / 2).applyEuler(turn).add(new Vector3(o.x, o.y, o.z));
    const b = o.b ?? o.a;
    const lo = o.t ?? 1;
    const hi = lo + 0.3; // moss starts at the foot and climbs
    const side = [lo, lo, hi, hi] as const;
    const top = lo + 0.05;
    this.quad(c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1), o.a, o.bTop ?? b, [top, top, top, top]);
    this.quad(c(-1, 0, 1), c(1, 0, 1), c(1, 1, 1), c(-1, 1, 1), o.a, b, side);
    this.quad(c(1, 0, -1), c(-1, 0, -1), c(-1, 1, -1), c(1, 1, -1), o.a, b, side);
    this.quad(c(1, 0, 1), c(1, 0, -1), c(1, 1, -1), c(1, 1, 1), o.a, b, side);
    this.quad(c(-1, 0, -1), c(-1, 0, 1), c(-1, 1, 1), c(-1, 1, -1), o.a, b, side);
    if (o.bottom) this.quad(c(-1, 0, -1), c(1, 0, -1), c(1, 0, 1), c(-1, 0, 1), o.a, b, [lo, lo, lo, lo]);
  }
  /** A flat strip along a path, `shift` to one side of it. */
  ribbon(path: readonly P3[], width: number, lift: number, shift: number, a: RGB, b: RGB, t: number): void {
    const pts = samplePath(path, 0.9);
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      const at = (r: typeof p, k: number): P3 => [r.x + r.nx * (shift + (k * width) / 2), r.y + lift, r.z + r.nz * (shift + (k * width) / 2)];
      this.quad(at(p, -1), at(q, -1), at(q, 1), at(p, 1), a, b, [t, t, t, t]);
    }
  }
}

/** Grid lines for the ground: fine over the valley, coarse far away, and one line each side of every wall. */
function gridLines(): { xs: number[]; zs: number[] } {
  const xs: number[] = [];
  for (let x = -27; x <= 27.01; x += 1.5) xs.push(x);
  for (let x = 27, step = 3; x < 330; step *= 1.33) {
    x += step;
    xs.push(x);
    xs.unshift(-x);
  }
  const walls = STEPS.flatMap((s) => [s.z - STEP_HALF, s.z + STEP_HALF]);
  const zs: number[] = [...walls];
  for (let z = -56; z <= 30.01; z += 1.5) if (!walls.some((w) => Math.abs(w - z) < 0.75)) zs.push(z);
  for (let z = -56, step = 4; z > -330; step *= 1.35) zs.push((z -= step));
  for (let z = 30, step = 3; z < 360; step *= 1.22) zs.push((z += step));
  return { xs, zs: zs.sort((a, b) => a - b) };
}

function terrain(b: Builder): void {
  const { xs, zs } = gridLines();
  const point = (x: number, z: number): P3 => [x, ground(x, z), z];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const p00 = point(xs[i]!, zs[j]!);
      const p10 = point(xs[i + 1]!, zs[j]!);
      const p01 = point(xs[i]!, zs[j + 1]!);
      const p11 = point(xs[i + 1]!, zs[j + 1]!);
      const tris: [P3, P3, P3][] =
        (i + j) % 2 === 0
          ? [
              [p00, p01, p10],
              [p10, p01, p11],
            ]
          : [
              [p00, p01, p11],
              [p00, p11, p10],
            ];
      for (const [p, q, r] of tris) {
        const x = (p[0] + q[0] + r[0]) / 3;
        const y = (p[1] + q[1] + r[1]) / 3;
        const z = (p[2] + q[2] + r[2]) / 3;
        // Steepness: the upward part of the face normal.
        const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2];
        const vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const up = ny / (Math.hypot(nx, ny, nz) || 1);
        const out = Math.abs(x) - halfWidth(z);
        const patch = noise(x * 0.21 + 9, z * 0.21);
        let a: RGB, to: RGB, at: number;
        // Wall faces turn in patches, and some stay bare: the moss is still taking the concrete when the page ends.
        if (out < 0.5 && STEPS.some((s) => Math.abs(z - s.z) < STEP_HALF + 0.05)) [a, to, at] = [C.concrete, C.mossWall, 0.3 + patch * 0.95];
        else if (out < 0 && z > 22 && pathDistance(x, z, STREAM) < 2.2) [a, to, at] = [C.gravel, C.gravel, 1];
        else if (out < 0 && (z > 64 || z < -60)) [a, to, at] = [C.plain, C.plainGreen, 0.45 + patch * 0.35];
        else if (out < 0) [a, to, at] = [C.dust, C.meadow, 0.12 + 0.5 * clamp01(nearestWater(x, z) / 14) + patch * 0.14];
        else if (up < 0.8) [a, to, at] = [C.rock, C.rockGreen, 0.5 + patch * 0.3];
        else [a, to, at] = [C.scree, C.shrub, 0.3 + 0.35 * clamp01((y - floorY(z)) / 24) + patch * 0.18];
        b.tri(p, q, r, a, to, [at, at, at], 0.88 + b.rand() * 0.2);
      }
    }
}

export interface Sites {
  /** Instrument lights, in the order they come on. */
  lamps: P3[];
  /** Where moss clumps grow: x, y, z, size, recovery level at which it appears. */
  moss: [number, number, number, number, number][];
  /** Loose concrete and stone: x, y, z, size. */
  rubble: [number, number, number, number][];
  /** Trees: x, y of the crown, z, size, recovery level at which they leaf. */
  trees: [number, number, number, number, number][];
}

/** Build the fixed valley. `needs` are the three fields' water needs in litres: each channel bed is cut to its field's need. */
export function buildStatic(seed: number, needs: readonly number[]): { mesh: Mesh; sites: Sites; recolor(recovery: number): void } {
  const rand = rng(seed);
  const b = new Builder(rand);
  const sites: Sites = { lamps: [], moss: [], rubble: [], trees: [] };
  // Lights are collected by place and put in order at the end: station first, then reservoir, fields and the rest.
  const lit = { station: [] as P3[], tank: [] as P3[], fields: [] as P3[], rest: [] as P3[] };
  const concrete = (x: number, y: number, z: number, sx: number, sy: number, sz: number, extra: Partial<BoxOpts> = {}): void =>
    b.box({ x, y, z, sx, sy, sz, a: C.concrete, b: C.mossWall, bTop: C.mossTop, t: 0.42, ...extra });
  const plain = (x: number, y: number, z: number, sx: number, sy: number, sz: number, a: RGB, extra: Partial<BoxOpts> = {}): void => b.box({ x, y, z, sx, sy, sz, a, ...extra });

  terrain(b);

  // Bench walls: a coping along each edge, broken where water crosses, and buttresses against the face.
  const crossings: number[][] = [[], [-5, 0, 5], [-10.5, 0, 5], [-12.5, 0, 10.5]];
  STEPS.forEach((s, k) => {
    const gaps = [...crossings[k]!].sort((p, q) => p - q);
    let x0 = -FLOOR;
    for (const gap of [...gaps, FLOOR + 1.5]) {
      if (gap - 1.5 > x0) concrete((x0 + gap - 1.5) / 2, s.hi, s.z - 0.4, gap - 1.5 - x0, 0.3, 0.8, { t: 0.3 });
      x0 = gap + 1.5;
    }
    for (let x = -18; x <= 18; x += 4.5) {
      if (gaps.some((g) => Math.abs(g - x) < 2.2)) continue;
      concrete(x, s.lo, s.z + 0.7, 0.9, s.hi - s.lo - 0.7, 0.9, { t: 0.26 });
      sites.moss.push([x + (rand() - 0.5), s.hi - 0.6, s.z + 1.1, 0.5 + rand() * 0.4, 0.3 + rand() * 0.3]);
    }
    for (let n = 0; n < 12; n++) {
      const x = (rand() - 0.5) * 2 * (FLOOR - 1);
      sites.moss.push([x, s.lo + rand() * (s.hi - s.lo), s.z + 0.42, 0.45 + rand() * 0.6, 0.28 + rand() * 0.4]);
      sites.rubble.push([(rand() - 0.5) * 2 * (FLOOR - 1), s.lo + 0.1, s.z + 1.2 + rand() * 2.2, 0.25 + rand() * 0.55]);
    }
  });

  // Reservoir: an open concrete tank with three gates in its front wall and a staff gauge.
  const tankMid = (TANK.z0 + TANK.z1) / 2;
  const tankH = TANK.top - TANK.base;
  const tankW = TANK.x1 - TANK.x0;
  const tankD = TANK.z1 - TANK.z0;
  concrete(0, TANK.base, TANK.z0 + TANK.wall / 2, tankW, tankH, TANK.wall, { t: 0.36 });
  concrete(0, TANK.base, TANK.z1 - TANK.wall / 2, tankW, tankH, TANK.wall, { t: 0.36 });
  concrete(TANK.x0 + TANK.wall / 2, TANK.base, tankMid, TANK.wall, tankH, tankD - 2 * TANK.wall, { t: 0.36 });
  concrete(TANK.x1 - TANK.wall / 2, TANK.base, tankMid, TANK.wall, tankH, tankD - 2 * TANK.wall, { t: 0.36 });
  plain(0, TANK.base, tankMid, tankW - 2 * TANK.wall, 0.15, tankD - 2 * TANK.wall, C.dark);
  for (const gx of GATES) {
    plain(gx, TANK.base, TANK.z1 + 0.05, 1.3, 1.5, 0.1, C.dark);
    for (const side of [-1, 1]) plain(gx + side * 0.95, TANK.top, TANK.z1 - TANK.wall / 2, 0.24, 2.3, 0.24, C.steel);
    plain(gx, TANK.top + 2.3, TANK.z1 - TANK.wall / 2, 2.4, 0.26, 0.34, C.steel);
    plain(gx, TANK.top + 0.45, TANK.z1 - TANK.wall / 2, 1.5, 1.5, 0.1, C.steel);
    lit.tank.push([gx, TANK.top + 2.75, TANK.z1 - TANK.wall / 2]);
  }
  plain(TANK.x1 - 1.6, TANK.base, TANK.z1 - 1.8, 0.2, 4.9, 0.2, C.white, { b: C.white });
  for (let k = 1; k <= 7; k++) plain(TANK.x1 - 1.6, TANK.base + k * 0.6, TANK.z1 - 1.68, 0.55, 0.07, 0.06, C.dark);
  for (let n = 0; n < 10; n++) sites.moss.push([TANK.x0 + rand() * tankW, TANK.top - rand() * 1.6, TANK.z1 + 0.1, 0.4 + rand() * 0.5, 0.34 + rand() * 0.35]);

  // Channels: a concrete bed cut to each field's need, with a kerb on each side.
  CHANNELS.forEach((path, i) => {
    const bed = (needs[i] ?? 0) * WIDTH_PER_LITRE + 0.45;
    b.ribbon(path, bed, 0.1, 0, C.slab, C.slab, 1);
    for (const side of [-1, 1]) b.ribbon(path, 0.24, 0.24, side * (bed / 2 + 0.12), C.concrete, C.mossTop, 0.4);
  });

  // Fields: a kerb round each plot and a gauge post at its inlet.
  FIELDS.forEach((f, i) => {
    for (const side of [-1, 1]) {
      concrete(f.cx, f.y, f.cz + side * (f.d / 2 + 0.15), f.w + 0.6, 0.3, 0.3, { t: 0.4 });
      concrete(f.cx + side * (f.w / 2 + 0.15), f.y, f.cz, 0.3, 0.3, f.d, { t: 0.4 });
    }
    const inlet = CHANNELS[i]!.at(-1)!;
    const px = inlet[0] + 2.1;
    const pz = inlet[2] - 0.5;
    plain(px, f.y, pz, 0.16, 2.2, 0.16, C.steel);
    plain(px, f.y + 1.5, pz + 0.12, 0.6, 0.7, 0.2, C.white, { b: C.white });
    lit.fields.push([px, f.y + 2.4, pz]);
  });

  // Bean poles stand all year; the foliage that climbs them is instanced in living.ts.
  for (const [x, z] of BEANS) {
    const spin = rand() * 6.28;
    for (let k = 0; k < 3; k++) {
      const angle = spin + (k * 6.28) / 3;
      plain(x + Math.cos(angle) * 0.52, FIELDS[0]!.y, z + Math.sin(angle) * 0.52, 0.07, 2.6, 0.07, C.wood, { rz: 0.2 * Math.cos(angle), rx: -0.2 * Math.sin(angle) });
    }
  }

  // Compost store: three open bays on the upper terrace.
  for (let k = 0; k < 3; k++) {
    const x = 11.5 + k * 2.6;
    concrete(x, BENCH.a, -20.4, 2.6, 1.5, 0.25);
    concrete(x - 1.3, BENCH.a, -19.3, 0.25, 1.5, 2.2);
    plain(x, BENCH.a, -19.3, 1.9, 0.5 + 0.2 * k, 1.7, C.compost);
  }
  concrete(11.5 + 3 * 2.6 - 1.3, BENCH.a, -19.3, 0.25, 1.5, 2.2);
  lit.rest.push([10.4, BENCH.a + 1.9, -20.4]);
  plain(10.4, BENCH.a, -20.4, 0.14, 1.75, 0.14, C.steel);

  // Station: a two-storey concrete frame with part of its roof down, and a tower with a lamp room and a mast.
  const S = BENCH.station;
  // The station stands highest and driest, so moss reaches it last and only part of the way up.
  const high = (x: number, y: number, z: number, sx: number, sy: number, sz: number, extra: Partial<BoxOpts> = {}): void => concrete(x, y, z, sx, sy, sz, { t: 0.66, ...extra });
  const colX = [-12, -8, -4, 0];
  for (const x of colX)
    for (const z of [-50.5, -45.5]) {
      high(x, S, z, 0.6, 3.4, 0.6);
      const gone = x === 0 && z === -50.5;
      if (!gone) high(x, S + 3.8, z, 0.6, x === 0 ? 1.1 : 3.2, 0.6, { t: 0.9 });
    }
  high(-6, S + 3.4, -48, 13, 0.4, 6, { a: C.slab, bottom: true, t: 0.8 });
  high(-8, S + 7, -48, 9, 0.4, 6, { a: C.slab, bottom: true, t: 0.95 });
  high(2.7, S + 1.55, -48, 4.8, 0.4, 5.4, { a: C.slab, rz: -0.62, bottom: true, t: 0.5 });
  high(-10, S, -50.7, 3.4, 3.4, 0.25);
  high(-6, S, -50.7, 3.4, 3.4, 0.25);
  high(-2, S, -50.7, 3.4, 1.6, 0.25);
  high(-12.15, S, -48, 0.25, 3.4, 4.4);
  high(-10, S, -45.3, 3.4, 1.1, 0.25);
  high(-10, S + 3.8, -50.7, 3.4, 3.2, 0.25, { t: 0.9 });
  const TX = 6.5;
  const TZ = -47.5;
  high(TX, S, TZ, 3.6, 13, 3.6, { t: 0.74 });
  plain(TX, S + 13, TZ, 4.5, 0.5, 4.5, C.concrete);
  plain(TX, S + 13.5, TZ, 2.6, 2.2, 2.6, C.white, { b: C.white });
  plain(TX, S + 15.7, TZ, 3.1, 0.3, 3.1, C.concrete);
  plain(TX, S + 16, TZ, 0.16, 7.5, 0.16, C.steel);
  plain(TX, S + 21.5, TZ, 2.8, 0.1, 0.1, C.steel);
  plain(TX + 1.1, S + 21.55, TZ, 0.7, 0.36, 0.05, C.steel);
  plain(TX, S + 22.8, TZ, 0.07, 0.07, 1.5, C.steel);
  for (const side of [-1, 1]) plain(TX, S + 22.72, TZ + side * 0.75, 0.24, 0.24, 0.24, C.white, { b: C.white });
  // Lights come on in this order: lamp room, mast, the tower's three slits, the shelter, the solar panel.
  lit.station.push([TX, S + 14.6, TZ + 1.36], [TX - 1.36, S + 14.6, TZ], [TX, S + 23.7, TZ]);
  for (let k = 0; k < 3; k++) {
    plain(TX, S + 3 + k * 3.2, TZ + 1.8, 0.5, 1.3, 0.06, C.dark);
    lit.station.push([TX, S + 2.6 + k * 3.2, TZ + 1.9]);
  }
  for (const [dx, dz] of [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]] as const) plain(-2.2 + dx, S, -42.6 + dz, 0.08, 1.3, 0.08, C.wood);
  plain(-2.2, S + 1.3, -42.6, 1.2, 1, 1, C.white, { b: C.white });
  plain(-2.2, S + 2.3, -42.6, 1.5, 0.12, 1.3, C.white, { b: C.white, rx: 0.12 });
  lit.station.push([-2.2, S + 1.85, -42.02]);
  plain(0.4, S, -42.3, 0.4, 1.1, 0.4, C.steel);
  for (const dx of [-1, 1]) plain(3.4 + dx, S, -43, 0.1, 1.1, 0.1, C.steel);
  plain(3.4, S + 0.95, -43, 2.7, 0.1, 1.7, C.panel, { rx: 0.55 });
  lit.station.push([3.4, S + 0.45, -42.1]);
  for (let n = 0; n < 16; n++) sites.moss.push([-12 + rand() * 16, S + (rand() < 0.5 ? 0.2 : 3.9), -50.8 + rand() * 6, 0.5 + rand() * 0.7, 0.4 + rand() * 0.4]);
  for (let n = 0; n < 46; n++) sites.rubble.push([-15 + rand() * 26, S + 0.1, -53 + rand() * 12, 0.25 + rand() * 0.7]);

  // The reservoir's staff gauge and two survey posts by the stream carry the last lights.
  lit.tank.push([TANK.x1 - 1.6, TANK.base + 5.05, TANK.z1 - 1.8]);
  for (const [x, z] of [[5, 21], [-7, 46]] as const) {
    plain(x, floorY(z), z, 0.16, 2, 0.16, C.steel);
    lit.rest.push([x, floorY(z) + 2.15, z]);
  }

  // Trees: dead trunks on the slopes and a few on the terraces. Their crowns are instanced in living.ts.
  const spots: [number, number][] = [[16, -14], [-16, -5], [-18, 0.5], [-17, 9], [17.5, 10], [15, 26], [-19, 28], [-28, 44], [30, 52], [12, 60]];
  for (let n = 0; n < 64; n++) {
    const z = -56 + rand() * 170;
    const out = halfWidth(z) + 3 + rand() * 30;
    if (halfWidth(z) < 110) spots.push([(rand() < 0.5 ? -1 : 1) * out, z]);
  }
  for (const [x, z] of spots) {
    const y = ground(x, z);
    const height = 3.2 + rand() * 3.2;
    plain(x, y - 0.3, z, 0.34, height + 0.3, 0.34, C.trunk, { rz: (rand() - 0.5) * 0.16, rx: (rand() - 0.5) * 0.16 });
    plain(x, y + height * 0.55, z, 0.16, height * 0.45, 0.16, C.trunk, { rz: 0.7 + rand() * 0.3, ry: rand() * 6.28 });
    sites.trees.push([x, y + height, z, 1.5 + rand() * 1.3, 0.42 + rand() * 0.4]);
  }
  // Loose stone on the lowland and the lower slopes.
  for (let n = 0; n < 70; n++) {
    const z = 4 + rand() * 90;
    const x = (rand() - 0.5) * 2 * (halfWidth(z) + 12);
    if (nearestWater(x, z) > 2.5) sites.rubble.push([x, ground(x, z) + 0.1, z, 0.3 + rand() * 1.3]);
  }

  sites.lamps.push(...lit.station, ...lit.tank, ...lit.fields, ...lit.rest);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(b.pos), 3));
  const color = new BufferAttribute(new Float32Array(b.from), 3);
  geometry.setAttribute("color", color);
  geometry.computeVertexNormals(); // no index, so every face gets its own normal: flat shading
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const from = new Float32Array(b.from);
  const to = new Float32Array(b.to);
  const at = new Float32Array(b.at);
  const out = color.array as Float32Array;
  return {
    mesh,
    sites,
    recolor(recovery) {
      for (let v = 0; v < at.length; v++) {
        const t = clamp01((recovery - at[v]!) / TURN);
        const k = t * t * (3 - 2 * t);
        const o = v * 3;
        out[o] = from[o]! + (to[o]! - from[o]!) * k;
        out[o + 1] = from[o + 1]! + (to[o + 1]! - from[o + 1]!) * k;
        out[o + 2] = from[o + 2]! + (to[o + 2]! - from[o + 2]!) * k;
      }
      color.needsUpdate = true;
    },
  };
}
