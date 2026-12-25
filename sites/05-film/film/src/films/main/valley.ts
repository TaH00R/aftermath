// The valley as a model on a plinth: a reservoir, three gates, three terraces and a store. Procedural geometry
// only. Sizes that mean something come from the scenario: a terrace's width is its share of the total demand,
// a stream's width is its share of the reservoir, the store's mark is the harvest target.
import * as THREE from 'three';
import { glPoint, glRoundedBox, orbitCamera, softStudio } from '../../../vendor/cinetic/kit/gl';
import { approach, clamp, ease, mix, rand, settle } from '../../../vendor/cinetic/kit/motion';
import { equal, limits, T } from '../../story';
import { H, W } from '../../theme';
import { ROWS, sim } from './sim';

// ---------------------------------------------------------------- layout (world units)

type Vec = [number, number, number];

const SPAN = 9;
const GAP = 0.3;
const DEPTH = 2.5;
const BACK = -0.35;
const FRONT = BACK + DEPTH;
const TOPS = [1.0, 0.72, 0.44];
const RIM = 0.1;

const demand = limits.fields.reduce((sum, field) => sum + field.waterDemand, 0);
const potential = limits.fields.reduce((sum, field) => sum + field.potential, 0);
const widthOf = (litres: number): number => ((SPAN - GAP * (limits.fields.length - 1)) * litres) / demand;

let edge = -SPAN / 2;
export const TERRACES = limits.fields.map((field, i) => {
  const w = widthOf(field.waterDemand);
  const terrace = { w, cx: edge + w / 2, top: TOPS[i] ?? 0.4 };
  edge += w + GAP;
  return terrace;
});

const TANK = { floor: 1.3, height: 1.05, back: -2.85, front: -1.6, half: SPAN / 2 };
const GUTTER = { back: FRONT + 0.14, front: FRONT + 0.6, height: 0.2 };
const SILO = { x: 5.6, z: 0.55, radius: 0.42, height: 2.3, base: 0.12 };
const PLINTH = { x0: -6.9, x1: 7.2, z0: -3.35, z1: GUTTER.front + 0.25, depth: 0.5 };

/** Points the labels are pinned to. */
export const ANCHOR = {
  gates: TERRACES.map((t): Vec => [t.cx, TANK.floor + TANK.height + 0.26, TANK.back]),
  reservoir: [TANK.half + 0.42, TANK.floor + TANK.height * 0.72, (TANK.back + TANK.front) / 2] as Vec,
  terraces: TERRACES.map((t): Vec => [t.cx, -PLINTH.depth, PLINTH.z1]),
  gutter: [-TANK.half - 0.55, GUTTER.height, (GUTTER.back + GUTTER.front) / 2] as Vec,
  store: [SILO.x + SILO.radius + 0.3, SILO.base + SILO.height * 0.6, SILO.z] as Vec,
};

// ---------------------------------------------------------------- camera

const FOV = 30;
type View = { yaw: number; pitch: number; dist: number };
type Pose = View & { tx: number; ty: number };

/** In the third act the valley is seen through a window on the left, and the camera looks at what the model saw. */
export const WINDOW = { x: 96, y: 236, w: 760, h: 456 };
const MID = { x: WINDOW.x + WINDOW.w / 2, y: WINDOW.y + WINDOW.h / 2 };
/** How far the picture has closed to that window, 0..1. */
export const windowed = (f: number): number => settle(f, T.why - 6, 8) - settle(f, T.byNeed - 6, 8);

/** The pose that puts one point of the model at one place in the frame, for a camera at this angle and distance. */
const aim = (subject: Vec, x: number, y: number, view: View): Pose => {
  const seen = (tx: number, ty: number) => glPoint(orbitCamera({ ...view, tx, ty }, W / H, FOV), subject, W, H);
  let tx = subject[0];
  let ty = subject[1];
  // Newton steps on the target: the projection is close to linear in it, so a few are exact
  for (let k = 0; k < 6; k++) {
    const p = seen(tx, ty);
    const px = seen(tx + 0.01, ty);
    const py = seen(tx, ty + 0.01);
    const [a, b, c, d] = [(px.x - p.x) / 0.01, (py.x - p.x) / 0.01, (px.y - p.y) / 0.01, (py.y - p.y) / 0.01];
    const det = a * d - b * c;
    tx += ((x - p.x) * d - b * (y - p.y)) / det;
    ty += (a * (y - p.y) - (x - p.x) * c) / det;
  }
  return { ...view, tx, ty };
};

const TANK_MID: Vec = [0, TANK.floor + TANK.height / 2, (TANK.back + TANK.front) / 2];
const WHOLE = aim([(PLINTH.x0 + PLINTH.x1) / 2, 0.55, -0.3], MID.x, MID.y + 26, { yaw: -9, pitch: 35, dist: 40.5 });

// Under every pose the camera keeps orbiting and closing in, so no hold is a frozen frame.
const ORBIT = 0.026; // degrees a frame
const CLOSE = 0.00013; // share of the distance a frame
const TURN = 0.05; // the model turns faster under the name, like something set down on a table
// The camera re-aims on each beat. A pose is how it stands on that frame; each change is a settle from rest, added
// to the ones before. The third number stretches that settle.
const POSES: [frame: number, pose: Pose, slow?: number][] = [
  // the reservoir first, close
  [0, aim(TANK_MID, W / 2, 520, { yaw: -15, pitch: 27, dist: 16 })],
  // back, to take in the three terraces and leave room for what each one needs
  [T.needA - 3, { yaw: -12, pitch: 31, dist: 22.6, tx: 0.2, ty: 0.42 }, 0.85],
  // round to the front, where three equal streams read side by side
  [T.equal - 8, { yaw: -4, pitch: 29, dist: 22.4, tx: 0.2, ty: 0.48 }],
  // up, to look into the beds as they flood
  [T.run1, { yaw: -8, pitch: 34, dist: 22.4, tx: 0.3, ty: 0.36 }, 1.4],
  // once the water has stopped, the camera closes on what it left: the gutter and the dry strip
  [T.run1 + T.travel + T.deliver1, { yaw: -6, pitch: 33, dist: 21.5, tx: 0.55, ty: 0.3 }, 1.9],
  // the third act: the whole valley in the window, then the two things the model saw, then the whole again
  [T.why - 6, WHOLE],
  [T.seen1 - 6, aim([0.15, TANK.floor + TANK.height * 0.7, TANK_MID[2]], MID.x, MID.y - 54, { yaw: -5, pitch: 22, dist: 26 }), 0.65],
  // the point the terrace labels hang from, set so that the three labels end inside the window
  [T.seen2 - 6, aim([-0.65, -PLINTH.depth, PLINTH.z1], MID.x, WINDOW.y + WINDOW.h - 144, { yaw: -7, pitch: 38, dist: 29 }), 0.65],
  [T.next - 3, WHOLE, 0.65],
  // the second plan, from where the first was watched
  [T.byNeed - 6, { yaw: -8, pitch: 32, dist: 22.8, tx: 0.2, ty: 0.4 }],
  [T.run2, { yaw: -6, pitch: 34, dist: 21.9, tx: 0.35, ty: 0.32 }, 1.6],
  [T.lockup - 4, { yaw: -9, pitch: 43, dist: 46, tx: 0.2, ty: -5.4 }],
];
const START: Pose = aim(TANK_MID, W / 2, 560, { yaw: -21, pitch: 23, dist: 13.6 });
/** A pose with the orbit and the closing so far taken out, so that the beat starts where the table says. */
const still = ([frame, p]: [number, Pose, number?], key: keyof Pose): number => (key === 'yaw' ? p.yaw - ORBIT * frame : key === 'dist' ? p.dist * Math.exp(CLOSE * frame) : p[key]);

export const pose = (f: number): Pose => {
  const value = (key: keyof Pose, halfLife: number): number => {
    // the film opens already moving: an exponential approach that began before frame 0
    let v = mix(approach(f, -10, 22), START[key], still(POSES[0]!, key));
    for (let i = 1; i < POSES.length; i++) v += (still(POSES[i]!, key) - still(POSES[i - 1]!, key)) * settle(f, POSES[i]![0], halfLife * (POSES[i]![2] ?? 1));
    return v;
  };
  return {
    yaw: value('yaw', 13) + ORBIT * f + TURN * Math.max(0, f - T.lockup) * settle(f, T.lockup, 12),
    pitch: value('pitch', 12) + 0.3 * Math.sin(f / 93 + 1),
    dist: value('dist', 11) * Math.exp(-CLOSE * f),
    tx: value('tx', 11),
    ty: value('ty', 11),
  };
};

export const camera = (f: number, aspect = W / H): THREE.PerspectiveCamera => orbitCamera(pose(f), aspect, FOV);

// ---------------------------------------------------------------- build

const CONCRETE = '#69746E';
const WALL = '#4F5B56';
const SOIL_DRY = '#8F8672';
const SOIL_RICH = '#5E5142';
const SOIL_WET = '#33332B';
const WATER = '#4A8BB8';

const matte = (c: string, roughness = 0.9): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: c, roughness, metalness: 0 });
const water = (opacity = 0.95): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color: WATER, roughness: 0.2, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.25, transparent: opacity < 1, opacity });

type Plant = { x: number; z: number; d: number; size: number; turn: number };

export const buildValley = (r: THREE.WebGLRenderer) => {
  const scene = new THREE.Scene();
  softStudio(r, scene, { floorY: -PLINTH.depth, intensity: 0.42, key: 0, toneMapping: 'neutral' });

  const key = new THREE.DirectionalLight('#FFF5E6', 2.7);
  key.position.set(-9, 10, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -9.5;
  key.shadow.camera.right = 9.5;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 3.5;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9FC4DE', 0.9);
  rim.position.set(8, 5, -7);
  scene.add(rim);

  const add = <M extends THREE.Object3D>(mesh: M, shadow = true): M => {
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    scene.add(mesh);
    return mesh;
  };
  /** A box from its lowest corner. Thick ones get a bevel, which catches the key light as a fine line. */
  const box = (x0: number, y0: number, z0: number, w: number, h: number, d: number, material: THREE.Material, shadow = true): THREE.Mesh => {
    const thin = Math.min(w, h, d);
    const mesh = new THREE.Mesh(thin >= 0.3 && shadow ? glRoundedBox(w, h, d, 0.035, 2) : new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
    return add(mesh, shadow);
  };
  /** A bar between two points, `w` wide and `h` thick. */
  const beam = (from: THREE.Vector3, to: THREE.Vector3, w: number, h: number, material: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1), material);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    mesh.scale.z = from.distanceTo(to);
    return add(mesh);
  };

  const concrete = matte(CONCRETE);
  const wall = matte(WALL);
  const blue = water();

  // the plinth, and the land either side of the valley as stacked contour layers
  const plinth = new THREE.Mesh(glRoundedBox(PLINTH.x1 - PLINTH.x0, PLINTH.depth, PLINTH.z1 - PLINTH.z0, 0.1), matte('#1C2826', 0.8));
  plinth.position.set((PLINTH.x0 + PLINTH.x1) / 2, -PLINTH.depth / 2, (PLINTH.z0 + PLINTH.z1) / 2);
  add(plinth);
  const low = new THREE.Color('#26342F');
  const high = new THREE.Color('#4B6554');
  const mound = (x: number, z: number, rx: number, rz: number, count: number, lean: number): void => {
    for (let k = 0; k < count; k++) {
      const shrink = 1 - 0.7 * Math.pow(k / count, 1.1);
      const layer = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.11, 56), matte(`#${low.clone().lerp(high, k / (count - 1)).getHexString()}`, 0.95));
      layer.scale.set(rx * shrink, 1, rz * shrink);
      layer.position.set(x + lean * k * 0.05, 0.055 + 0.11 * k, z - k * 0.06);
      add(layer);
    }
  };
  mound(-5.8, -1.45, 1.0, 1.8, 4, -1);
  mound(6.1, -2.0, 1.0, 1.25, 5, 1);

  // the reservoir: a concrete trough on a block, glass to the front so its level can be read
  const { floor, height, back, front, half } = TANK;
  box(-half - 0.25, 0, back - 0.22, SPAN + 0.5, floor, front - back + 0.42, concrete);
  box(-half - 0.14, floor, back - 0.14, SPAN + 0.28, height + 0.16, 0.14, wall);
  box(-half - 0.14, floor, back, 0.14, height + 0.16, front - back, wall);
  box(half, floor, back, 0.14, height + 0.16, front - back, wall);
  box(-half - 0.14, floor, front, SPAN + 0.28, 0.16, 0.12, wall);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#CFE6F0', roughness: 0.08, transparent: true, opacity: 0.13, depthWrite: false });
  box(-half, floor + 0.16, front + 0.03, SPAN, height, 0.04, glass, false);
  const tankWater = box(-half + 0.02, floor + 0.02, back + 0.02, SPAN - 0.04, 1, front - back - 0.02, water(0.96), false);
  tankWater.geometry.translate(0, 0.5, 0);
  tankWater.position.y = floor + 0.02;
  // quarter marks etched on the glass
  const etch = new THREE.MeshBasicMaterial({ color: '#E0ECE7', transparent: true, opacity: 0.6, toneMapped: false });
  for (const mark of [0.25, 0.5, 0.75, 1]) box(-half + 0.04, floor + height * mark, front + 0.08, mark === 1 ? 0.46 : 0.26, 0.016, 0.01, etch, false);

  // per terrace: a gate, a chute, the walled bed, its soil, the water on it, the sheet over its front edge, its crop
  const soils: THREE.MeshStandardMaterial[] = [];
  const gates: THREE.Mesh[] = [];
  const streams: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
  const wets: THREE.Mesh[] = [];
  const films: THREE.Mesh[] = [];
  const sheets: THREE.Mesh[] = [];
  const crops: { mesh: THREE.InstancedMesh; plants: Plant[] }[] = [];
  const cropShapes = [
    { geometry: new THREE.IcosahedronGeometry(0.13, 0).scale(1, 0.85, 1).translate(0, 0.1, 0), colour: '#8DCBA4', pitch: 0.3 },
    { geometry: new THREE.ConeGeometry(0.085, 0.52, 5).translate(0, 0.26, 0), colour: '#B9DDA4', pitch: 0.3 },
    { geometry: new THREE.ConeGeometry(0.055, 0.3, 4).translate(0, 0.15, 0), colour: '#A8D5BA', pitch: 0.225 },
  ];

  TERRACES.forEach((t, i) => {
    const x0 = t.cx - t.w / 2;
    box(x0, 0, BACK, t.w, t.top, DEPTH, wall);
    box(x0, t.top, BACK, t.w, RIM, 0.09, concrete);
    box(x0, t.top, FRONT - 0.09, t.w, RIM * 0.55, 0.09, concrete);
    box(x0, t.top, BACK, 0.09, RIM, DEPTH, concrete);
    box(x0 + t.w - 0.09, t.top, BACK, 0.09, RIM, DEPTH, concrete);
    const soil = matte(SOIL_DRY, 0.98);
    soils.push(soil);
    box(x0 + 0.09, t.top, BACK + 0.09, t.w - 0.18, 0.03, DEPTH - 0.18, soil);

    const bed = (y: number, material: THREE.Material): THREE.Mesh => {
      const mesh = box(x0 + 0.09, t.top + y, BACK + 0.09, t.w - 0.18, 0.012, 1, material, false);
      mesh.geometry.translate(0, 0, 0.5);
      mesh.position.z = BACK + 0.09;
      mesh.receiveShadow = true;
      return mesh;
    };
    wets.push(bed(0.032, matte(SOIL_WET, 0.42)));
    films.push(bed(0.046, water(0.8)));

    const sheet = box(t.cx - 0.5, 0, FRONT + 0.015, 1, 1, 0.035, blue, false);
    sheet.geometry.translate(0, -0.5, 0);
    sheet.position.y = t.top + RIM * 0.55;
    sheets.push(sheet);

    const from = new THREE.Vector3(t.cx, floor + 0.03, front + 0.1);
    const to = new THREE.Vector3(t.cx, t.top + RIM + 0.03, BACK + 0.12);
    beam(from, to, 0.86, 0.07, concrete);
    for (const side of [-1, 1]) beam(from.clone().setX(t.cx + side * 0.46).setY(from.y + 0.07), to.clone().setX(t.cx + side * 0.46).setY(to.y + 0.07), 0.07, 0.16, concrete);
    const stream = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), blue);
    scene.add(stream);
    streams.push({ mesh: stream, from: from.clone().setY(from.y + 0.06), to: to.clone().setY(to.y + 0.06) });
    gates.push(box(t.cx - 0.5, floor, front + 0.1, 1, 0.42, 0.07, matte('#2A3633', 0.6)));

    const shape = cropShapes[i] ?? cropShapes[0]!;
    const nx = Math.max(2, Math.round((t.w - 0.36) / shape.pitch));
    const nz = ROWS;
    const plants: Plant[] = [];
    for (let a = 0; a < nx; a++)
      for (let b = 0; b < nz; b++) {
        const seed = i * 1000 + a * 31 + b;
        plants.push({
          x: x0 + 0.18 + ((a + 0.5) / nx) * (t.w - 0.36) + (rand(seed) - 0.5) * 0.06,
          z: BACK + 0.18 + ((b + 0.5) / nz) * (DEPTH - 0.36) + (rand(seed + 0.5) - 0.5) * 0.05,
          d: (b + 0.5) / nz,
          size: 0.82 + 0.36 * rand(seed + 0.25),
          turn: rand(seed + 0.75) * Math.PI * 2,
        });
      }
    const mesh = new THREE.InstancedMesh(shape.geometry, new THREE.MeshStandardMaterial({ color: shape.colour, roughness: 0.75, flatShading: true }), plants.length);
    mesh.position.y = t.top + 0.04;
    mesh.frustumCulled = false;
    crops.push({ mesh: add(mesh), plants });
  });

  // the gutter along the front: what a terrace cannot use ends here
  box(-half - 0.3, 0, GUTTER.back - 0.07, SPAN + 0.6, GUTTER.height, 0.07, concrete);
  box(-half - 0.3, 0, GUTTER.front, SPAN + 0.6, GUTTER.height, 0.07, concrete);
  box(-half - 0.3, 0, GUTTER.back, 0.07, GUTTER.height, GUTTER.front - GUTTER.back, concrete);
  box(half + 0.23, 0, GUTTER.back, 0.07, GUTTER.height, GUTTER.front - GUTTER.back, concrete);
  box(-half - 0.23, 0, GUTTER.back, SPAN + 0.46, 0.015, GUTTER.front - GUTTER.back, matte('#151E1E', 0.7));
  const gutterWater = box(-0.5, 0.015, GUTTER.back, 1, 1, GUTTER.front - GUTTER.back, water(0.96), false);
  gutterWater.geometry.translate(0, 0.5, 0);
  gutterWater.position.y = 0.015;

  // the store: a glass cylinder that fills with the harvest, with a ring at the target
  const store = new THREE.Group();
  store.position.set(SILO.x, 0, SILO.z);
  scene.add(store);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(SILO.radius + 0.14, SILO.radius + 0.18, SILO.base, 48), concrete);
  disc.position.y = SILO.base / 2;
  disc.castShadow = disc.receiveShadow = true;
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(SILO.radius, SILO.radius, SILO.height, 48, 1, true),
    new THREE.MeshPhysicalMaterial({ color: '#CFE6F0', roughness: 0.08, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  );
  shell.position.y = SILO.base + SILO.height / 2;
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(SILO.radius - 0.035, SILO.radius - 0.035, 1, 48).translate(0, 0.5, 0), matte('#A8D5BA', 0.7));
  fill.position.y = SILO.base;
  fill.castShadow = true;
  const ring = (y: number, tube: number, material: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(SILO.radius + 0.01, tube, 10, 64), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = y;
    return mesh;
  };
  const mark = ring(SILO.base + (SILO.height * limits.target) / potential, 0.03, new THREE.MeshBasicMaterial({ color: '#E0ECE7', toneMapped: false }));
  store.add(disc, fill, shell, mark, ring(SILO.base + SILO.height, 0.018, concrete));

  return { scene, tankWater, soils, gates, streams, wets, films, sheets, crops, gutterWater, fill };
};

// ---------------------------------------------------------------- draw

const dry = new THREE.Color(SOIL_DRY);
const rich = new THREE.Color(SOIL_RICH);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3();
const s3 = new THREE.Vector3();
const hide = (mesh: THREE.Object3D, show: boolean): boolean => (mesh.visible = show);
/** Where the first runoff lands: under the terrace that loses the most in the equal-shares run. */
const SPILL_X = TERRACES[equal.result.fields.reduce((most, field, i, all) => (field.runoff > (all[most]?.runoff ?? 0) ? i : most), 0)]?.cx ?? 0;

export const drawValley = (w: ReturnType<typeof buildValley>, state: { f: number }, r: THREE.WebGLRenderer, pw: number, ph: number): void => {
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1;
  const { f } = state;
  const now = sim(f);

  // the last of the water thins out instead of vanishing: its surface is as wide at one litre as at a thousand
  if (hide(w.tankWater, now.level > 0.5)) {
    w.tankWater.scale.y = (TANK.height * now.level) / limits.reservoir;
    (w.tankWater.material as THREE.MeshPhysicalMaterial).opacity = 0.96 * clamp(now.level / 60);
  }
  // the compost goes on Terrace B, the field the scenario makes short of nutrients
  w.soils.forEach((soil, i) => soil.color.copy(dry).lerp(rich, (limits.fields[i]?.nutrientBase ?? 0) < (limits.fields[i]?.nutrientNeed ?? 0) ? now.compost : 0));

  now.fields.forEach((field, i) => {
    const t = TERRACES[i]!;
    w.gates[i]!.position.y = TANK.floor + 0.21 + 0.22 * now.gate;

    const { mesh, from, to } = w.streams[i]!;
    const width = ((1.2 * field.share) / limits.reservoir) * now.stream.on;
    if (hide(mesh, now.stream.head - now.stream.tail > 0.004 && width > 0.004)) {
      const a = v.copy(from).lerp(to, now.stream.tail).clone();
      const b = v.copy(from).lerp(to, now.stream.head).clone();
      mesh.position.copy(a).lerp(b, 0.5);
      mesh.lookAt(b);
      mesh.scale.set(width, 1, a.distanceTo(b));
    }

    const reach = field.wet * (DEPTH - 0.18);
    if (hide(w.wets[i]!, reach > 0.004)) w.wets[i]!.scale.z = reach;
    // the water lies on the bed while it arrives or spills, then sinks in
    const lying = Math.max(now.water, field.spillFlow);
    if (hide(w.films[i]!, reach > 0.004 && lying > 0.01)) {
      w.films[i]!.scale.z = reach;
      (w.films[i]!.material as THREE.MeshPhysicalMaterial).opacity = 0.82 * Math.min(1, lying * 2.5);
    }

    const sheet = w.sheets[i]!;
    if (hide(sheet, field.spillFlow > 0.01)) sheet.scale.set((t.w - 0.5) * Math.min(field.spillFlow, 0.25 + 0.75 * field.spillDrop), (t.top + RIM * 0.55 - 0.03) * field.spillDrop, 1);

    const { mesh: crop, plants } = w.crops[i]!;
    plants.forEach((plant, k) => {
      const size = plant.size * field.grown(plant.d);
      q.setFromAxisAngle(up, plant.turn);
      crop.setMatrixAt(k, m4.compose(v.set(plant.x, 0, plant.z), q, s3.set(size, size, size)));
    });
    crop.instanceMatrix.needsUpdate = true;
  });

  // runoff spreads along the gutter from under the terrace that spilled first, then rises
  if (hide(w.gutterWater, now.runoff > 0.2)) {
    const spread = ease.soft(clamp(now.runoff / 36));
    const left = mix(spread, SPILL_X - 0.4, -TANK.half - 0.23);
    const right = mix(spread, SPILL_X + 0.4, TANK.half + 0.23);
    w.gutterWater.position.x = (left + right) / 2;
    w.gutterWater.scale.set(right - left, 0.015 + (0.15 * now.runoff) / equal.result.runoff, 1);
    (w.gutterWater.material as THREE.MeshPhysicalMaterial).opacity = 0.96 * clamp(now.runoff / 5);
  }
  if (hide(w.fill, now.harvest > 1)) w.fill.scale.y = (SILO.height * now.harvest) / potential;

  r.render(w.scene, camera(f, pw / ph));
};
