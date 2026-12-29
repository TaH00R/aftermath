// Everything on the terrace site that moves with the state: water, soil, crops, compost, the plan markers.
// `update` takes a flat list of numbers and redraws all of it, so easing between two states is just easing the list.
import * as THREE from "three";
import { mulberry32 } from "@aftermath/simulation";
import { APRON_END, ROWS, slotsFor, type HarvestView } from "./crisisModel.js";
import { part, UNIT_BLOB, UNIT_BOX } from "./geo.js";
import { MAT } from "./materials.js";
import type { UnitModel } from "./models.js";
import { mix, TONE } from "./palette.js";
import { CHANNEL_X, CRATE, dockAt, FIELD_DEPTH, FURROWS, LEVEL_DEPTH, RIDGES, STEP, type Site } from "./site.js";

const HOLD = new THREE.Object3D();
const INK = new THREE.Color();
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Instances of one shape, written afresh on every update: put() what the state needs, then end(). */
export class Batch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;

  constructor(shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], private readonly max: number, castShadow = true) {
    this.mesh = new THREE.InstancedMesh(shape, material, max);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false; // instances move on every update and the scene is small: always draw
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = true;
  }

  begin(): void {
    this.n = 0;
  }

  /** One instance with its base point at (x, y, z). Nothing is drawn for a size of zero. */
  put(x: number, y: number, z: number, sx: number, sy: number, sz: number, color?: THREE.Color, turn = 0, dim = 1): void {
    if (this.n >= this.max || sx <= 1e-4 || sy <= 1e-4 || sz <= 1e-4) return;
    HOLD.position.set(x, y, z);
    HOLD.rotation.set(0, turn, 0);
    HOLD.scale.set(sx, sy, sz);
    HOLD.updateMatrix();
    this.mesh.setMatrixAt(this.n, HOLD.matrix);
    if (color) this.mesh.setColorAt(this.n, INK.copy(color).multiplyScalar(dim));
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

type Shape = "bush" | "stalk" | "tuft";
const shapeOf = (crop: string): Shape => (/maize|corn|sorghum|cane/i.test(crop) ? "stalk" : /rice|wheat|barley|millet|grass/i.test(crop) ? "tuft" : "bush");
let shapes: Record<Shape, THREE.BufferGeometry> | undefined;
/** Three crop silhouettes: a staked bush, a tall stalk, a low tuft. */
const cropShapes = (): Record<Shape, THREE.BufferGeometry> =>
  (shapes ??= {
    bush: part((g) => {
      g.box(0.03, 0.5, 0.03, 0, 0, 0, TONE.timber);
      g.blob(0.17, 0.11, 0.17, 0.02, 0.13, 0, TONE.leaf);
      g.blob(0.14, 0.1, 0.14, -0.03, 0.27, 0.02, TONE.leaf);
      g.blob(0.1, 0.09, 0.1, 0.01, 0.4, -0.01, TONE.sprout);
    }),
    stalk: part((g) => {
      g.box(0.045, 0.72, 0.045, 0, 0, 0, TONE.leaf);
      for (const [h, a, tilt] of [[0.16, 0, 0.55], [0.3, 2.1, -0.5], [0.44, 4.2, 0.45], [0.56, 1, -0.4]] as const) g.box(0.4, 0.02, 0.1, 0, h, 0, TONE.leaf, { rot: [0, a, tilt] });
      g.blob(0.05, 0.1, 0.05, 0, 0.76, 0, TONE.straw);
    }),
    tuft: part((g) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.box(0.035, 0.36, 0.07, Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06, i % 2 ? TONE.sprout : TONE.leaf, { rot: [Math.sin(a) * 0.42, a, -Math.cos(a) * 0.42] });
      }
      g.blob(0.05, 0.05, 0.05, 0, 0.34, 0, TONE.straw);
    }),
  });

/** Numbers per field in the list `update` takes: plan x, wet x, spill, base share, fertile share, plants, flow, spill clipped, vigour. */
const PER_FIELD = 9;
/** Numbers before the fields: reservoir level, level once all is given, crates on the dock. */
const HEAD = 3;
/** What turns the leaf colour into dry straw, as a tint. */
const DRY = new THREE.Color(TONE.straw.r / TONE.leaf.r, TONE.straw.g / TONE.leaf.g, TONE.straw.b / TONE.leaf.b);
const GREEN = new THREE.Color(1, 1, 1);
const LEAF = new THREE.Color();
const FOAM = mix(TONE.water, TONE.mark, 0.6);
const BED = 0.72; // furrow floors are this much darker than the ridges

export interface HarvestRig {
  group: THREE.Group;
  /** A view as the list of numbers `update` takes. */
  pack(view: HarvestView): number[];
  /** Redraw everything for these numbers. `dim` darkens it all, for a dormant district. */
  update(values: ArrayLike<number>, dim?: number): void;
  /** Move the ripples that show water running in the channel. */
  ripple(seconds: number): void;
  dispose(): void;
}

/**
 * `crops` names each field's crop. `mounds` is how many compost heaps exist in all, `crates` how many fit on the dock. `marks` draws the plan
 * markers (the crisis shows them; the city's Fields district does not).
 */
export function createHarvestRig(site: Site, crops: readonly string[], mounds: number, crates: number, marks: boolean, food: readonly UnitModel[] | null = null): HarvestRig {
  const rand = mulberry32(41);
  const fields = site.levels.map((L, i) => {
    const slots = slotsFor(L.length);
    const mesh = new THREE.InstancedMesh(cropShapes()[shapeOf(crops[i] ?? "")], MAT.leaf, slots);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const plants = Array.from({ length: slots }, (_, n) => {
      const tone = 0.86 + rand() * 0.26;
      mesh.setColorAt(n, INK.setScalar(tone));
      return {
        tone,
        x: ((Math.floor(n / ROWS) + 0.5) * L.length * ROWS) / slots + (rand() - 0.5) * 0.07,
        z: L.fz0 + RIDGES[n % ROWS]! + (rand() - 0.5) * 0.08,
        turn: rand() * 6.28,
        size: 0.88 + rand() * 0.26,
      };
    });
    const onRidge = (): number => RIDGES[Math.floor(rand() * ROWS)]! + (rand() - 0.5) * 0.24;
    return {
      mesh,
      plants,
      cracks: Array.from({ length: Math.round(L.length * 10) }, () => ({ x: rand() * L.length, z: onRidge(), turn: (rand() - 0.5) * 1.5, len: 0.2 + rand() * 0.3 })),
      stones: Array.from({ length: Math.round(L.length * 8) }, () => ({ x: rand() * L.length, z: onRidge(), turn: rand() * 3, size: 0.045 + rand() * 0.055 })),
    };
  });
  const sum = (pick: (f: (typeof fields)[number]) => number): number => fields.reduce((a, f) => a + pick(f), 0);
  const n = fields.length;
  const blocks = new Batch(UNIT_BOX, MAT.tint, n * 26 + crates + sum((f) => f.cracks.length));
  const water = new Batch(UNIT_BOX, MAT.water, n * 12 + 4, false);
  const lines = new Batch(UNIT_BOX, MAT.mark, n * 7 + 1, false);
  const lumps = new Batch(UNIT_BLOB, MAT.tint, mounds + sum((f) => f.stones.length));
  // Crates of the harvest itself, once the models are there; plain boxes until then.
  const boxes = (food ?? []).map((m) => new Batch(m.shape, m.material, crates));
  const foam = new Batch(UNIT_BOX, MAT.tint, 80, false);
  const group = new THREE.Group();
  group.add(blocks.mesh, water.mesh, lines.mesh, lumps.mesh, foam.mesh, ...boxes.map((x) => x.mesh), ...fields.map((f) => f.mesh));

  /** Stretches of channel that carry water right now: [x0, z0, x1, z1, y]. */
  const wet: [number, number, number, number, number][] = [];
  let shade = 1;
  const ripple = (seconds: number): void => {
    foam.begin();
    for (const [x0, z0, x1, z1, y] of wet) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const alongX = x0 !== x1;
      for (let s = (seconds * 0.8) % 0.6; s < len - 0.1; s += 0.6) {
        const t = s / len;
        foam.put(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, alongX ? 0.2 : 0.05, 0.012, alongX ? 0.05 : 0.2, FOAM, 0, shade);
      }
    }
    foam.end();
  };

  const b = site.basin;
  const q = site.gauge;

  return {
    group,
    ripple,

    pack(view) {
      const out = [view.reservoir.level, view.reservoir.unassigned, view.dock.crates];
      for (const f of view.fields) out.push(marks ? f.planX : -1, f.wetX, f.spill, f.base, f.fertile, f.plants, f.flow, f.spillClipped ? 1 : 0, f.vigour ?? 1);
      // one heap per compost unit: on its terrace, where it covers pale soil if any is left, or in the store
      let placed = 0;
      view.fields.forEach((f, i) => {
        const L = site.levels[i]!;
        for (let u = 0; u < f.compost && placed < mounds; u++, placed++) {
          const spare = u - f.compostUsed;
          if (spare < 0) out.push(L.length * (f.base + ((u + 0.5) / f.compostUsed) * (f.fertile - f.base)), L.y + 0.2, L.fz0 + RIDGES[1 + (u % 2)]!);
          else out.push(0.2 + ((spare * 0.31) % Math.max(0.3, L.length - 0.4)), L.y + 0.2, L.fz0 + RIDGES[spare % 2 === 0 ? 0 : 3]!);
        }
      });
      const s = site.store;
      for (let j = 0; placed < mounds; j++, placed++) out.push(s.x0 + 0.5 + (j % 5) * 0.6, s.y + 0.12 + Math.floor(j / 15) * 0.16, s.z0 + 0.62 + (Math.floor(j / 5) % 3) * 0.68);
      return out;
    },

    update(v, dim = 1) {
      shade = dim;
      const value = (i: number, j: number): number => v[HEAD + i * PER_FIELD + j]!;
      for (const batch of [blocks, water, lines, lumps, ...boxes]) batch.begin();
      wet.length = 0;
      const run = (x0: number, z0: number, x1: number, z1: number, y: number, flow: number): void => {
        const w = 0.1 + 0.3 * Math.min(1, flow);
        const alongX = x0 !== x1;
        water.put((x0 + x1) / 2, y + 0.07, (z0 + z1) / 2, alongX ? Math.abs(x1 - x0) : w, 0.06, alongX ? w : Math.abs(z1 - z0));
        wet.push([x0, z0, x1, z1, y + 0.135]);
      };

      // Reservoir: the water stands at volume / capacity of the basin's depth, and the same on the sight gauge.
      water.put((b.x0 + b.x1) / 2, b.y, (b.z0 + b.z1) / 2, b.x1 - b.x0, v[0]! * b.depth, b.z1 - b.z0);
      water.put(q.x, q.y, q.z + 0.07, 0.2, v[0]! * q.h, 0.04);
      // A bracket on the gauge: where the water will stand once everything assigned has gone.
      if (marks) lines.put(q.x, q.y + v[1]! * q.h - 0.03, q.z + 0.1, 0.46, 0.06, 0.05);

      // The harvest so far on the dock: whole crates, and the last one as full as its share.
      for (let c = 0; c < Math.min(crates, Math.ceil(v[2]! - 1e-6)); c++) {
        const at = dockAt(site, c + 0.5);
        const box = boxes[c % boxes.length];
        if (box) box.put(at.x, at.y, at.z, CRATE.size, CRATE.size * clamp01(v[2]! - c), CRATE.size);
        else blocks.put(at.x, at.y, at.z, CRATE.size, CRATE.size * clamp01(v[2]! - c), CRATE.size, c % 2 ? TONE.timber : TONE.straw, 0, dim);
      }

      // Water still on its way to each terrace and everything below it.
      const carry = fields.map((_, i) => fields.slice(i).reduce((a, _f, j) => a + value(i + j, 6), 0));
      if (carry[0]! > 1e-3) run(CHANNEL_X, b.z1 + 0.6, CHANNEL_X, 0.5, site.topY, carry[0]!);

      site.levels.forEach((L, i) => {
        const f = fields[i]!;
        const planX = value(i, 0);
        const wetX = value(i, 1);
        const spill = value(i, 2);
        const baseX = value(i, 3) * L.length;
        const fertileX = value(i, 4) * L.length;
        const plants = value(i, 5);
        const top = L.y + 0.05; // top of the paving

        // Soil along the bed: fertile, then the part compost covers, then pale where nutrients are still missing.
        for (const [x0, x1, tone] of [[0, baseX, TONE.soil], [baseX, fertileX, TONE.compost], [fertileX, L.length, TONE.soilPale]] as const) {
          // Damp, and so darker, as far as the water has been used.
          const edge = Math.min(x1, Math.max(x0, wetX));
          for (const [a, z, damp] of [[x0, edge, 0.62], [edge, x1, 1]] as const) {
            blocks.put((a + z) / 2, top, L.zc, z - a, 0.04, FIELD_DEPTH, tone, 0, dim * BED * damp);
            for (const r of RIDGES) blocks.put((a + z) / 2, top + 0.04, L.fz0 + r, z - a, 0.07, 0.375, tone, 0, dim * damp);
          }
        }
        // Water in the furrows as far as it has been used, and past the end of the bed what has run off.
        for (const z of FURROWS) water.put(wetX / 2, top + 0.04, L.fz0 + z, wetX, 0.035, 0.14);
        water.put(L.length + 0.12 + spill / 2, top + 0.02, L.zc, spill, 0.05, 0.5);
        if (value(i, 7) > 0.5) water.put(APRON_END + 0.4, top, L.zc, 0.9, 0.02, 1.3); // more ran off than the apron shows

        // The plan: a rope along the front kerb as long as the water assigned, and a flagged line where it ends.
        if (planX >= 0) {
          lines.put(planX / 2, L.y + 0.17, L.fz1 + 0.06, planX, 0.05, 0.08);
          for (const z of [L.fz0 - 0.06, L.zc, L.fz1 + 0.06]) lines.put(planX, top, z, 0.05, 0.68, 0.05);
          for (const h of [0.34, 0.6]) lines.put(planX, top + h, L.zc, 0.035, 0.045, FIELD_DEPTH + 0.12);
          lines.put(planX + 0.21, top + 0.42, L.fz1 + 0.06, 0.38, 0.26, 0.03);
        }
        // The sluice lifts once the terrace is given any water.
        blocks.put(-0.3, L.y + 0.08 + 0.3 * clamp01(Math.max(planX, wetX) / 0.4), L.zc, 0.05, 0.34, 0.58, TONE.rust, 0, dim);

        // The feed: down the wall behind, along the shelf, on to the next terrace, and the branch into this one.
        if (carry[i]! > 1e-3) {
          water.put(CHANNEL_X, L.y + 0.07, L.z0 + 0.66, 0.1 + 0.3 * Math.min(1, carry[i]!), STEP + 0.02, 0.05);
          run(CHANNEL_X, L.z0 + 0.66, CHANNEL_X, L.zc, L.y, carry[i]!);
        }
        if ((carry[i + 1] ?? 0) > 1e-3) run(CHANNEL_X, L.zc, CHANNEL_X, L.z0 + LEVEL_DEPTH + 0.5, L.y, carry[i + 1]!);
        if (value(i, 6) > 1e-3) run(CHANNEL_X, L.zc, -0.1, L.zc, L.y, value(i, 6));

        // Dry soil is cracked beyond the water; soil short of nutrients is stony.
        for (const c of f.cracks) blocks.put(c.x, top + 0.11, L.fz0 + c.z, c.len * clamp01((c.x - wetX) / 0.2), 0.012, 0.05, TONE.crack, c.turn, dim);
        for (const s of f.stones) {
          const k = s.size * clamp01((s.x - fertileX) / 0.15);
          lumps.put(s.x, top + 0.11, L.fz0 + s.z, k, k * 0.7, k, TONE.stone, s.turn, dim);
        }
        // Crops: plant n stands once `plants` passes n, so the planted length is progress / potential of the bed.
        // A crop that will fall short of its full harvest is shorter and drier by that share.
        const vigour = clamp01(value(i, 8));
        LEAF.copy(DRY).lerp(GREEN, vigour * vigour);
        const count = Math.min(f.plants.length, Math.ceil(plants - 1e-6));
        for (let p = 0; p < count; p++) {
          const plant = f.plants[p]!;
          HOLD.position.set(plant.x, top + 0.11, plant.z);
          HOLD.rotation.set(0, plant.turn, 0);
          HOLD.scale.setScalar(plant.size * (0.55 + 0.45 * vigour) * Math.sqrt(clamp01(plants - p)));
          HOLD.updateMatrix();
          f.mesh.setMatrixAt(p, HOLD.matrix);
          f.mesh.setColorAt(p, INK.copy(LEAF).multiplyScalar(plant.tone * dim));
        }
        f.mesh.count = count;
        f.mesh.instanceMatrix.needsUpdate = true;
        if (f.mesh.instanceColor) f.mesh.instanceColor.needsUpdate = true;
      });

      for (let m = 0, at = HEAD + n * PER_FIELD; m < mounds; m++, at += 3) lumps.put(v[at]!, v[at + 1]!, v[at + 2]!, 0.17, 0.1, 0.17, TONE.compost, m * 1.7, dim * 0.9);
      for (const batch of [blocks, water, lines, lumps, ...boxes]) batch.end();
      ripple(0);
    },

    dispose() {
      for (const m of [blocks.mesh, water.mesh, lines.mesh, lumps.mesh, foam.mesh, ...boxes.map((x) => x.mesh), ...fields.map((f) => f.mesh)]) m.dispose();
    },
  };
}
