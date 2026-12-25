// Everything in the valley that changes: water, crops, compost, plants, moss, lights, sky and light.
// Crops, plants and rubble are instanced, so each kind is one draw call however many there are.
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  SphereGeometry,
  type Scene,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { FieldShown } from "../contracts.js";
import { clamp01, smooth } from "../math.js";
import { LAMP_ON_AT } from "../scene-model.js";
import { BEANS, CHANNELS, CITY, FIELDS, floorY, halfWidth, MAIZE, nearestWater, RICE, rng, samplePath, SPILLS, STEPS, STREAM, TANK, WIDTH_PER_LITRE, type P3, type PathPoint } from "./layout.js";
import type { Sites } from "./static.js";

/** Direction to the sun: low, from below the valley and to its left, so wall faces catch it and the city view is against the light. */
export const SUN: P3 = [-0.5, 0.48, 0.72];

const hex = (h: number): Color => new Color(h);
/** Ruined and restored ends of everything the recovery level tints. Overcast and cold first, low warm sun last. */
const PALETTE = {
  zenith: [hex(0x1f2a2f), hex(0x2c5264)],
  horizon: [hex(0x586463), hex(0xa7bdac)],
  glow: [hex(0x77756a), hex(0xffd596)],
  skyLight: [hex(0xb4c0c2), hex(0xcfe2dc)],
  groundLight: [hex(0x5a5347), hex(0x5d6e50)],
  sun: [hex(0xdfe3e0), hex(0xffe2b0)],
  water: [hex(0x567a92), hex(0x8fc3e3)],
  lamp: [hex(0x2b3230), hex(0xffd48a)],
} as const;
const STRAW = hex(0x97875a);
const scratch = new Color();
const blend = (pair: readonly [Color, Color], t: number): Color => scratch.lerpColors(pair[0], pair[1], t);

/** A water ribbon along a path: its width and how far it has come can change every frame. */
class Ribbon {
  readonly points: PathPoint[];
  readonly length: number;
  constructor(path: readonly P3[], readonly lift: number, readonly first: number) {
    this.points = samplePath(path, 0.7);
    this.length = this.points.at(-1)?.s ?? 1;
  }
  get vertices(): number {
    return this.points.length * 2;
  }
  indices(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.first + i * 2;
      out.push(a, a + 2, a + 3, a, a + 3, a + 1); // left, next left, next right; left, next right, right
    }
    return out;
  }
  /** Write the ribbon for a width and a reach (0..1). Past the front every point sits on the front, so nothing is drawn. */
  write(pos: Float32Array, width: number, reach: number): void {
    const front = reach * this.length;
    let fx = 0, fy = 0, fz = 0, set = false;
    this.points.forEach((p, i) => {
      let { x, y, z } = p;
      let w = width;
      if (p.s > front) {
        if (!set) {
          const q = this.points[Math.max(0, i - 1)]!;
          const t = p.s === q.s ? 0 : (front - q.s) / (p.s - q.s);
          fx = q.x + (p.x - q.x) * t;
          fy = q.y + (p.y - q.y) * t;
          fz = q.z + (p.z - q.z) * t;
          set = true;
        }
        [x, y, z, w] = [fx, fy, fz, 0];
      } else if (reach < 1) w *= clamp01((front - p.s) / 1.6 + 0.12); // a pointed front while the water is still coming
      const o = (this.first + i * 2) * 3;
      pos[o] = x - (p.nx * w) / 2;
      pos[o + 1] = y + this.lift;
      pos[o + 2] = z - (p.nz * w) / 2;
      pos[o + 3] = x + (p.nx * w) / 2;
      pos[o + 4] = y + this.lift;
      pos[o + 5] = z + (p.nz * w) / 2;
    });
  }
}

function glowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (g) {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.3, "rgba(255,255,255,0.3)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

export interface Living {
  sun: DirectionalLight;
  fog: Fog;
  setRecovery(recovery: number): void;
  setFields(fields: readonly FieldShown[], reservoir: number): void;
  /** Keep the sky centred on the camera. */
  follow(x: number, y: number, z: number): void;
}

export function buildLiving(scene: Scene, sites: Sites, needs: readonly number[], seed: number): Living {
  const rand = rng(seed + 1);
  const dummy = new Object3D();
  const place = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, turn: number, sx: number, sy: number, sz: number): void => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  const lit = (color: number): MeshLambertMaterial => new MeshLambertMaterial({ color, flatShading: true });

  // ---------------------------------------------------------------- light, sky, fog
  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1);
  const sun = new DirectionalLight(0xffffff, 1);
  sun.position.set(SUN[0] * 150, SUN[1] * 150 + 8, SUN[2] * 150 - 10);
  sun.target.position.set(0, 8, -10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 20, far: 330 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.08;
  const fog = new Fog(0x242f31, 60, 400);
  scene.fog = fog;
  scene.add(hemi, sun, sun.target);

  const skyGeometry = new SphereGeometry(900, 24, 12);
  const skyAt = skyGeometry.getAttribute("position");
  const skyColor = new BufferAttribute(new Float32Array(skyAt.count * 3), 3);
  skyGeometry.setAttribute("color", skyColor);
  const sky = new Mesh(skyGeometry, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);
  const sunFlat = Math.hypot(SUN[0], SUN[2]);
  const skyTint = new Color();
  function paintSky(recovery: number): void {
    const zenith = PALETTE.zenith[0].clone().lerp(PALETTE.zenith[1], recovery);
    const horizon = PALETTE.horizon[0].clone().lerp(PALETTE.horizon[1], recovery);
    const glow = PALETTE.glow[0].clone().lerp(PALETTE.glow[1], recovery);
    for (let i = 0; i < skyAt.count; i++) {
      const up = clamp01(skyAt.getY(i) / 900);
      const flat = Math.hypot(skyAt.getX(i), skyAt.getZ(i)) || 1;
      const toSun = Math.max(0, (skyAt.getX(i) * SUN[0] + skyAt.getZ(i) * SUN[2]) / (flat * sunFlat));
      skyTint.copy(horizon).lerp(zenith, Math.pow(up, 0.55)).lerp(glow, Math.pow(toSun, 5) * Math.pow(1 - up, 4) * 0.85);
      skyColor.setXYZ(i, skyTint.r, skyTint.g, skyTint.b);
    }
    skyColor.needsUpdate = true;
    fog.color.copy(horizon);
  }

  // ---------------------------------------------------------------- water
  /** One flat mesh: `sheets` level rectangles first (four vertices each), then a ribbon along each path. */
  const waterMesh = (sheets: number, paths: readonly (readonly P3[])[], lift: number, color: number) => {
    let first = sheets * 4;
    const ribbons = paths.map((path) => {
      const r = new Ribbon(path, lift, first);
      first += r.vertices;
      return r;
    });
    const pos = new Float32Array(first * 3);
    const attr = new BufferAttribute(pos, 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", attr);
    const quads = Array.from({ length: sheets }, (_, s) => [0, 1, 2, 0, 2, 3].map((v) => s * 4 + v)).flat();
    geometry.setIndex([...quads, ...ribbons.flatMap((r) => r.indices())]);
    const material = new MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { ribbons, pos, attr, material };
  };
  // Water still of use: the tank's surface, the paddy's sheet, the three channels and the stream.
  const flow = waterMesh(2, [...CHANNELS, STREAM], 0.2, 0x739fbd);
  const channels = flow.ribbons.slice(0, CHANNELS.length);
  const stream = flow.ribbons[CHANNELS.length]!;
  // Runoff is drawn paler, so water a field could not use does not read as another channel.
  const lost = waterMesh(0, SPILLS, 0.16, 0xd6e6ea);
  const spills = lost.ribbons;
  /** A level rectangle of water, corners anticlockwise seen from above. Zero depth draws nothing. */
  const sheet = (at: number, x0: number, x1: number, z0: number, z1: number, y: number): void => {
    flow.pos.set([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], at * 3);
  };

  // ---------------------------------------------------------------- soil and crops
  const soilDry = hex(0x66563f);
  const soilWet = hex(0x3a3026);
  const soils = FIELDS.map((f) => {
    const plot = new Mesh(new PlaneGeometry(f.w, f.d).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: soilDry }));
    plot.position.set(f.cx, f.y + 0.08, f.cz);
    plot.receiveShadow = true;
    scene.add(plot);
    return plot.material;
  });

  const maize = mergeGeometries([
    new CylinderGeometry(0.05, 0.1, 3.2, 4).translate(0, 1.6, 0),
    ...[0.9, 1.4, 1.9, 2.4].map((y, k) => new ConeGeometry(0.2, 1.4, 3).rotateZ(-1.05).translate(0.55, y + 0.3, 0).rotateY(k * 1.9)),
    new ConeGeometry(0.11, 0.6, 3).translate(0, 3.4, 0),
  ])!;
  const rice = mergeGeometries([-0.3, -0.15, 0, 0.15, 0.3].map((lean, k) => new ConeGeometry(0.07, 1.25, 3).translate(0, 0.62, 0).rotateZ(lean).rotateY(k * 1.3)))!;
  const crops = [
    { mesh: new InstancedMesh(new ConeGeometry(0.66, 2.35, 5).translate(0, 1.18, 0), lit(0xffffff), BEANS.length), spots: BEANS, green: hex(0x5e9a62), stubble: 0.001, shown: -1 },
    { mesh: new InstancedMesh(maize, lit(0xffffff), MAIZE.length), spots: MAIZE, green: hex(0xa2c563), stubble: 0.07, shown: -1 },
    { mesh: new InstancedMesh(rice, lit(0xffffff), RICE.length), spots: RICE, green: hex(0xb5dc8c), stubble: 0.1, shown: -1 },
  ];
  const jitter = crops.map((c) => c.spots.map(() => [rand(), rand()] as const));
  for (const c of crops) {
    c.mesh.castShadow = true;
    c.mesh.frustumCulled = false;
    scene.add(c.mesh);
  }
  const cropTint = new Color();
  function growCrop(k: number, growth: number): void {
    const c = crops[k]!;
    if (Math.abs(growth - c.shown) < 0.002) return;
    c.shown = growth;
    c.spots.forEach(([x, z], i) => {
      const [turn, vary] = jitter[k]![i]!;
      const g = Math.max(c.stubble, growth * (0.9 + vary * 0.2));
      const girth = 0.55 + 0.45 * growth;
      place(c.mesh, i, x, FIELDS[k]!.y + 0.08, z, turn * 6.28, girth, g, girth);
      c.mesh.setColorAt(i, cropTint.lerpColors(STRAW, c.green, clamp01(growth * 1.15)).multiplyScalar(0.88 + vary * 0.24));
    });
    c.mesh.instanceMatrix.needsUpdate = true;
    if (c.mesh.instanceColor) c.mesh.instanceColor.needsUpdate = true;
  }

  // Compost: up to fifteen mounds along the lower edge of each field, one per unit.
  const PER_FIELD = 15;
  const compost = new InstancedMesh(new ConeGeometry(0.34, 0.42, 5).translate(0, 0.21, 0), lit(0x2f271f), FIELDS.length * PER_FIELD);
  compost.frustumCulled = false;
  scene.add(compost);
  const compostShown = FIELDS.map(() => -1);
  function heapCompost(k: number, units: number): void {
    if (Math.abs(units - compostShown[k]!) < 0.01) return;
    compostShown[k] = units;
    const f = FIELDS[k]!;
    for (let j = 0; j < PER_FIELD; j++) {
      const size = clamp01(units - j);
      place(compost, k * PER_FIELD + j, f.cx - f.w / 2 + 0.6 + ((f.w - 1.2) * j) / (PER_FIELD - 1), f.y + 0.08, f.cz + f.d / 2 - 0.4, j, size, size, size);
    }
    compost.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- plants that come back on their own
  // Grass on the level ground, nearest the water first: x, y, z, size, recovery level at which it sprouts.
  const grassSpots: [number, number, number, number, number][] = [];
  for (let tries = 0; grassSpots.length < 900 && tries < 6000; tries++) {
    const z = -39 + rand() * 120;
    const x = (rand() - 0.5) * 2 * (Math.min(halfWidth(z), 60) - 0.6);
    const near = nearestWater(x, z);
    if (near < 0.9 || STEPS.some((s) => Math.abs(z - s.z) < 0.9)) continue;
    grassSpots.push([x, floorY(z), z, 0.6 + rand() * 0.9, 0.16 + 0.5 * clamp01(near / 12) + rand() * 0.2]);
  }
  const tuft = mergeGeometries([-0.35, 0, 0.35].map((lean, k) => new ConeGeometry(0.1, 0.8, 3).translate(0, 0.4, 0).rotateZ(lean).rotateY(k * 2.1)))!;
  const grass = new InstancedMesh(tuft, lit(0xffffff), grassSpots.length);
  const crowns = new InstancedMesh(new IcosahedronGeometry(1, 0), lit(0xffffff), sites.trees.length);
  const moss = new InstancedMesh(new IcosahedronGeometry(1, 0), lit(0xffffff), sites.moss.length);
  crowns.castShadow = true;
  const greens = [hex(0x5c8c5c), hex(0x76a56c), hex(0x8fbf86), hex(0x4f7a55)];
  grassSpots.forEach((_, i) => grass.setColorAt(i, greens[i % greens.length]!));
  sites.trees.forEach((_, i) => crowns.setColorAt(i, greens[(i * 3) % greens.length]!));
  sites.moss.forEach((_, i) => moss.setColorAt(i, i % 3 ? hex(0x607c6b) : hex(0x7ea888)));
  for (const mesh of [grass, crowns, moss]) {
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  function regrow(recovery: number): void {
    grassSpots.forEach(([x, y, z, size, at], i) => {
      const k = smooth(at, at + 0.18, recovery) * size;
      place(grass, i, x, y, z, i, k, k, k);
    });
    sites.trees.forEach(([x, y, z, size, at], i) => {
      const k = smooth(at, at + 0.25, recovery) * size;
      place(crowns, i, x, y, z, i, k, k * 0.9, k);
    });
    sites.moss.forEach(([x, y, z, size, at], i) => {
      const k = smooth(at, at + 0.2, recovery) * size;
      place(moss, i, x, y, z, i, k, k * 0.45, k);
    });
    grass.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = moss.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- rubble and the city, which do not change
  const rubble = new InstancedMesh(new DodecahedronGeometry(1, 0), lit(0xffffff), sites.rubble.length);
  sites.rubble.forEach(([x, y, z, size], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(i, i * 2.3, i * 0.7);
    dummy.scale.set(size, size * (0.5 + rand() * 0.4), size * (0.7 + rand() * 0.5));
    dummy.updateMatrix();
    rubble.setMatrixAt(i, dummy.matrix);
    rubble.setColorAt(i, scratch.setHex(0x6a716c).multiplyScalar(0.7 + rand() * 0.5));
  });
  rubble.castShadow = rubble.receiveShadow = true;
  rubble.frustumCulled = false;
  scene.add(rubble);

  // The rest of the city is designed and not built, so it is drawn as unlit blocks on the horizon.
  const blocks: [number, number, number, number, number][] = [];
  const [foundry, exchange, nexus] = CITY;
  // Foundry: three chimneys over a long hall. Exchange: a stepped block. Nexus: a spire.
  for (let k = 0; k < 3; k++) blocks.push([foundry.x - 9 + k * 9, foundry.z, 3.2, foundry.top - k * 5, 3.2]);
  blocks.push([foundry.x, foundry.z + 6, 34, 13, 14]);
  [[38, 11], [25, 17], [13, exchange.top]].forEach(([w, top]) => blocks.push([exchange.x, exchange.z, w!, top!, 18]));
  [[13, 22], [9, 38], [5, 52], [1.2, nexus.top]].forEach(([w, top]) => blocks.push([nexus.x, nexus.z, w!, top!, w!]));
  // The rest stands behind the three and stays lower than them.
  for (let k = 0; k < 70; k++) blocks.push([(rand() - 0.5) * 340, 204 + rand() * 75, 6 + rand() * 12, 5 + rand() * rand() * 15, 6 + rand() * 12]);
  const city = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lit(0x2a3634), blocks.length);
  blocks.forEach(([x, z, w, top, d], i) => place(city, i, x, 0, z, 0, w, top, d));
  city.frustumCulled = false;
  scene.add(city);

  // ---------------------------------------------------------------- instrument lights
  if (sites.lamps.length !== LAMP_ON_AT.length) console.error("[scene] lamp count does not match LAMP_ON_AT", sites.lamps.length);
  const lamps = new InstancedMesh(new BoxGeometry(0.34, 0.34, 0.34), new MeshBasicMaterial(), sites.lamps.length);
  sites.lamps.forEach(([x, y, z], i) => place(lamps, i, x, y, z, 0, 1, 1, 1));
  lamps.frustumCulled = false;
  const glowColor = new BufferAttribute(new Float32Array(sites.lamps.length * 3), 3);
  const glowGeometry = new BufferGeometry();
  glowGeometry.setAttribute("position", new BufferAttribute(new Float32Array(sites.lamps.flat()), 3));
  glowGeometry.setAttribute("color", glowColor);
  const glow = new Points(glowGeometry, new PointsMaterial({ map: glowTexture(), size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true, fog: false }));
  glow.frustumCulled = false;
  scene.add(lamps, glow);
  function light(recovery: number): void {
    sites.lamps.forEach((_, i) => {
      const on = smooth(LAMP_ON_AT[i] ?? 1, (LAMP_ON_AT[i] ?? 1) + 0.03, recovery);
      lamps.setColorAt(i, blend(PALETTE.lamp, on));
      glowColor.setXYZ(i, 0.9 * on, 0.62 * on, 0.3 * on);
    });
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
    glowColor.needsUpdate = true;
  }

  return {
    sun,
    fog,
    setRecovery(recovery) {
      paintSky(recovery);
      hemi.color.copy(blend(PALETTE.skyLight, recovery));
      hemi.groundColor.copy(blend(PALETTE.groundLight, recovery));
      hemi.intensity = 1.4 + 0.3 * recovery;
      sun.color.copy(blend(PALETTE.sun, recovery));
      sun.intensity = 3 + 1.2 * recovery;
      flow.material.color.copy(blend(PALETTE.water, recovery));
      regrow(recovery);
      light(recovery);
      stream.write(flow.pos, 2.4, smooth(0.5, 0.95, recovery)); // the stream runs again late in the recovery
      flow.attr.needsUpdate = true;
    },
    setFields(fields, reservoir) {
      fields.forEach((f, k) => {
        const plot = FIELDS[k];
        if (!plot) return;
        // The soil darkens and the paddy floods only once the water has come all the way down the channel.
        const wet = clamp01(f.water / (needs[k] || 1)) * smooth(0.9, 1, f.reach);
        channels[k]!.write(flow.pos, f.water * WIDTH_PER_LITRE, f.reach);
        spills[k]!.write(lost.pos, f.runoff * WIDTH_PER_LITRE, f.runoff > 0 ? 1 : 0);
        soils[k]!.color.lerpColors(soilDry, soilWet, wet);
        growCrop(k, f.growth);
        heapCompost(k, f.compost);
        // The paddy floods from its inlet as far as the water it got goes.
        if (k === 2) sheet(4, plot.cx - plot.w / 2 + 0.2, plot.cx + plot.w / 2 - 0.2, plot.cz - plot.d / 2 + 0.2, plot.cz - plot.d / 2 + 0.2 + (plot.d - 0.4) * wet, plot.y + 0.2);
      });
      const inset = TANK.wall;
      const level = TANK.base + 0.25 + 2.6 * reservoir;
      const open = reservoir > 0.004 ? 1 : 0; // an empty tank shows its floor
      sheet(0, TANK.x0 + inset, TANK.x0 + inset + (TANK.x1 - TANK.x0 - 2 * inset) * open, TANK.z0 + inset, TANK.z1 - inset, level);
      flow.attr.needsUpdate = lost.attr.needsUpdate = true;
    },
    follow(x, y, z) {
      sky.position.set(x, y, z);
    },
  };
}
