// Procedural low-poly geometry. Parts are merged into one flat-shaded, vertex-coloured mesh per group,
// so a whole structure costs one draw call and needs no textures.
import * as THREE from "three";
import { mulberry32 } from "@aftermath/simulation";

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
 * A faceted terrain over a rectangle. Cells are jittered so the grid does not show, and every triangle takes
 * one colour, chosen from its height and steepness.
 */
export function heightfield(
  x0: number, z0: number, x1: number, z1: number, cell: number,
  height: (x: number, z: number) => number,
  color: (x: number, z: number, y: number, steep: number) => THREE.Color,
): THREE.BufferGeometry {
  const nx = Math.ceil((x1 - x0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const at = (i: number, j: number): [number, number, number] => {
    const edge = i === 0 || j === 0 || i === nx || j === nz;
    const x = x0 + (i + (edge ? 0 : (hash(i, j) - 0.5) * 0.6)) * cell;
    const z = z0 + (j + (edge ? 0 : (hash(j + 91, i - 37) - 0.5) * 0.6)) * cell;
    return [x, height(x, z), z];
  };
  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]): void => {
    N.subVectors(C.set(...c), B.set(...b)).cross(D.subVectors(A.set(...a), B));
    const k = color((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3, (a[1] + b[1] + c[1]) / 3, 1 - Math.abs(N.y) / (N.length() || 1));
    const tone = 0.94 + hash(Math.round(a[0] * 7.1), Math.round(c[2] * 5.3)) * 0.12;
    pos.push(...a, ...b, ...c);
    for (let n = 0; n < 3; n++) col.push(k.r * tone, k.g * tone, k.b * tone);
  };
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const p00 = at(i, j);
      const p10 = at(i + 1, j);
      const p01 = at(i, j + 1);
      const p11 = at(i + 1, j + 1);
      if ((i + j) % 2 === 0) {
        tri(p00, p01, p11);
        tri(p00, p11, p10);
      } else {
        tri(p00, p01, p10);
        tri(p10, p01, p11);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
