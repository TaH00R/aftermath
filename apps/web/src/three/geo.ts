// Procedural low-poly geometry. Parts are merged into one flat-shaded, vertex-coloured mesh per group,
// so a whole structure costs one draw call and needs no textures.
import * as THREE from "three";
import { mulberry32 } from "@aftermath/simulation";
import type { Spot } from "./props.js";

export interface Part {
  /** Euler rotation in radians, about the part's base point. */
  rot?: readonly [number, number, number];
  /** Colour for faces that point up: moss on a wall top, earth on a block. */
  top?: THREE.Color;
  /** Share of up-facing faces that take `top` (default 1). */
  topShare?: number;
  /** Random tone change per face, as a share (default 0.07). */
  vary?: number;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const T = new THREE.Vector3();
const S = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();
const N = new THREE.Vector3();
const D = new THREE.Vector3();

/** A 1 x 1 x 1 box standing on the origin, and a faceted lump of radius 1 around it. Also the shapes of instanced parts. */
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed();
export const UNIT_BLOB = new THREE.IcosahedronGeometry(1, 0);
// A ramp: upright face at -x, sloping down to +x. Quads first, so paired triangles share a tone.
const UNIT_WEDGE = new THREE.BufferGeometry().setAttribute(
  "position",
  new THREE.Float32BufferAttribute(
    [
      [-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 0, -0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5], // back
      [-0.5, 1, -0.5], [-0.5, 1, 0.5], [0.5, 0, 0.5], [-0.5, 1, -0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], // slope
      [-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], // base
      [-0.5, 0, 0.5], [0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 0, -0.5], // ends
    ].flat(),
    3,
  ),
);

export class Geo {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  /** Seeded, so the same world is built every time. */
  readonly rand: () => number;
  /** When set, every part added is also placed by this matrix: build a thing in its own coordinates, anywhere in the world. */
  frame: THREE.Matrix4 | null = null;

  constructor(seed = 11) {
    this.rand = mulberry32(seed);
  }

  /** Append a geometry, scaled, turned and placed with its base point at (x, y, z). */
  add(src: THREE.BufferGeometry, sx: number, sy: number, sz: number, x: number, y: number, z: number, color: THREE.Color, o: Part = {}): this {
    const g = src.index ? src.toNonIndexed() : src;
    const r = o.rot ?? [0, 0, 0];
    M.compose(T.set(x, y, z), Q.setFromEuler(E.set(r[0], r[1], r[2])), S.set(sx, sy, sz));
    if (this.frame) M.premultiply(this.frame);
    const p = g.getAttribute("position");
    const vary = o.vary ?? 0.07;
    let tone = 1;
    let mossy = false;
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i).applyMatrix4(M);
      B.fromBufferAttribute(p, i + 1).applyMatrix4(M);
      C.fromBufferAttribute(p, i + 2).applyMatrix4(M);
      N.subVectors(C, B).cross(D.subVectors(A, B));
      if (i % 6 === 0) {
        tone = 1 + (this.rand() * 2 - 1) * vary;
        mossy = this.rand() < (o.topShare ?? 1);
      }
      const k = o.top && mossy && N.y > 0.55 * N.length() ? o.top : color;
      this.pos.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z);
      for (let j = 0; j < 3; j++) this.col.push(k.r * tone, k.g * tone, k.b * tone);
    }
    if (g !== src) g.dispose();
    return this;
  }

  /** A box w x h x d standing on (x, y, z). */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.Color, o?: Part): this {
    return this.add(UNIT_BOX, w, h, d, x, y, z, color, o);
  }

  /** An upright cylinder or cone frustum standing on (x, y, z). */
  cyl(rTop: number, rBottom: number, h: number, x: number, y: number, z: number, color: THREE.Color, o: Part & { sides?: number } = {}): this {
    const g = new THREE.CylinderGeometry(rTop, rBottom, h, o.sides ?? 6, 1).translate(0, h / 2, 0);
    this.add(g, 1, 1, 1, x, y, z, color, o);
    g.dispose();
    return this;
  }

  /** A faceted lump (rock, canopy, heap) centred on (x, y, z). */
  blob(rx: number, ry: number, rz: number, x: number, y: number, z: number, color: THREE.Color, o?: Part): this {
    return this.add(UNIT_BLOB, rx, ry, rz, x, y, z, color, o);
  }

  /** A ramp w x h x d standing on (x, y, z): upright at -x, sloping down to +x. */
  wedge(w: number, h: number, d: number, x: number, y: number, z: number, color: THREE.Color, o?: Part): this {
    return this.add(UNIT_WEDGE, w, h, d, x, y, z, color, o);
  }

  get empty(): boolean {
    return this.pos.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals(); // not indexed, so every face keeps its own normal: flat shading
    return g;
  }
}

/** A standalone part, for instanced meshes (a plant, a lump, a dead tree). */
export const part = (make: (g: Geo) => void, seed = 3): THREE.BufferGeometry => {
  const g = new Geo(seed);
  make(g);
  return g.build();
};

const hash = (x: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t: number): number => t * t * (3 - 2 * t);

/** Value noise in 0..1. */
export function noise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fz = fade(z - iz);
  const a = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * fx;
  const b = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * fx;
  return a + (b - a) * fz;
}
/** Three octaves of value noise in 0..1. */
export const fbm = (x: number, z: number): number => noise(x, z) * 0.57 + noise(x * 2.1 + 5.3, z * 2.1 - 1.7) * 0.29 + noise(x * 4.3 - 2.9, z * 4.3 + 8.1) * 0.14;

export const smooth = (a: number, b: number, x: number): number => fade(Math.min(1, Math.max(0, (x - a) / (b - a))));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * A smooth terrain over a rectangle. Cells are jittered so the grid does not show, and every vertex takes a
 * colour from its height and steepness; the terrain material turns those colours into grass, dirt and rock.
 */
export function heightfield(
  x0: number, z0: number, x1: number, z1: number, cell: number,
  height: (x: number, z: number) => number,
  color: (x: number, z: number, y: number, steep: number) => THREE.Color,
): THREE.BufferGeometry {
  const nx = Math.ceil((x1 - x0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const row = nz + 1;
  const pos = new Float32Array((nx + 1) * row * 3);
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const edge = i === 0 || j === 0 || i === nx || j === nz;
      const x = x0 + (i + (edge ? 0 : (hash(i, j) - 0.5) * 0.6)) * cell;
      const z = z0 + (j + (edge ? 0 : (hash(j + 91, i - 37) - 0.5) * 0.6)) * cell;
      pos.set([x, height(x, z), z], (i * row + j) * 3);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const [p00, p10, p01, p11] = [i * row + j, (i + 1) * row + j, i * row + j + 1, (i + 1) * row + j + 1];
      if ((i + j) % 2 === 0) index.push(p00, p01, p11, p00, p11, p10);
      else index.push(p00, p01, p10, p10, p01, p11);
    }
  }
  // Shared vertices and smooth normals: the ground reads as soil and grass, not as facets.
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const nrm = g.getAttribute("normal");
  const col = new Float32Array(pos.length);
  for (let k = 0; k < nrm.count; k++) {
    const c = color(pos[k * 3]!, pos[k * 3 + 2]!, pos[k * 3 + 1]!, 1 - Math.abs(nrm.getY(k)));
    col.set([c.r, c.g, c.b], k * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * Woods on open ground: stands of trees where a slow noise is high, shrubs at their edges, conifers on the higher
 * ground. `room` says how much may grow at a point, from 0 (a building, a road, the view of the site) to 1.
 */
export function woods(seed: number, bounds: readonly [number, number, number, number], height: (x: number, z: number) => number, room: (x: number, z: number) => number, scale = 1, cover = true): Spot[] {
  const step = 2.1 * scale;
  const rand = mulberry32(seed);
  const lay = mulberry32(seed + 1013); // the ground cover's own numbers, so the trees stay where they are
  const [x0, z0, x1, z1] = bounds;
  const [cx, cz, near] = [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) * 0.22];
  const out: Spot[] = [];
  for (let gx = x0; gx < x1; gx += step) {
    for (let gz = z0; gz < z1; gz += step) {
      const x = gx + (rand() - 0.5) * step * 0.9;
      const z = gz + (rand() - 0.5) * step * 0.9;
      const [r, roll, size, turn] = [room(x, z), rand(), rand(), rand() * 6.28];
      if (r <= 0) continue;
      const stand = fbm((x / scale) * 0.05 + seed, (z / scale) * 0.05 - seed) + (r - 1) * 0.4;
      const y = height(x, z);
      if (stand > 0.48) {
        const pine = fbm((x / scale) * 0.03 - 40, (z / scale) * 0.03 + 7) + (y / scale) * 0.02 > 0.55;
        out.push({ kind: pine ? "pine" : "tree", x, y, z, size: ((pine ? 3 : 2.5) + size * 1.6 * r) * scale, turn, lo: scale < 0.6 || Math.hypot(x - cx, z - cz) > near, extra: stand <= 0.52 });
      } else if (stand > 0.41 || (scale >= 0.6 && roll < 0.12 * r)) out.push({ kind: "scrub", x, y, z, size: (0.3 + size * 0.4) * scale, turn, lo: scale < 0.6 || Math.hypot(x - cx, z - cz) > near, extra: stand <= 0.44 && !(scale >= 0.6 && roll < 0.12 * r) });
      // Ground cover (the light setting draws none, so it is not made there either), by area: grass everywhere there
      // is room and long in meadow patches, ferns at the edge of the woods, flowers in the open.
      if (cover) {
        const meadow = fbm((x / scale) * 0.07 - seed, (z / scale) * 0.07 + 13);
        for (let n = Math.floor(step * step * (1 + meadow * 2) + lay()); n > 0; n--) {
          const [tx, tz, tall, turn2] = [x + (lay() - 0.5) * step, z + (lay() - 0.5) * step, lay(), lay() * 6.28];
          if (room(tx, tz) > 0) out.push({ kind: "grass", x: tx, y: height(tx, tz), z: tz, size: (0.28 + tall * 0.32) * (0.55 + meadow) * scale, turn: turn2 });
        }
        const [plant, px, pz] = [lay(), x + (lay() - 0.5) * step * 0.6, z + (lay() - 0.5) * step * 0.6];
        if (stand > 0.38 && stand < 0.58 && plant < 0.45) out.push({ kind: "fern", x: px, y: height(px, pz), z: pz, size: (0.5 + size * 0.45) * scale, turn });
        else if (stand < 0.42 && meadow > 0.45 && plant < 0.7) out.push({ kind: "flower", x: px, y: height(px, pz), z: pz, size: (0.35 + size * 0.3) * scale, turn });
      }
    }
  }
  return out;
}
