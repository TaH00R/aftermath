// The stage: one pocket field guide lying open on a dark cutting mat, under one lamp.
//
// Paper spec
//   Subject   a field guide with stiff card pages, 12.5 x 21 cm each, open on a workbench
//   Scale     1 unit = 1 cm. Standing pieces are 2 to 6 cm tall. Card is 0.08 cm thick.
//   Stock     cream page stock, kraft board covers, prints in the project's eight inks
//   Light     one warm key from the upper left, a weak fill, soft shadows that leak umber, never black
//   Lens      26 degree lens looking 40 to 46 degrees down; the spread is sharp, the mat falls away to dark
//   Motion    standing pieces fold on a hinge; quantities slide in slits; a page turns stiffly on the gutter
//   Sound     off until asked for; one soft flap per gesture
//
// Nothing here runs unless something changed: there is no idle loop.
import * as THREE from "three";
import type { DiagnosisDemo, MasteryDemo } from "@aftermath/showcase";
import { PAPER_LIGHT, PaperPost, enableSoftShadows, paperLights, paperMaterial, paperTextures } from "../vendor/papercraft/lib/paperkit-3d.js";
import type { PaperSound } from "../vendor/papercraft/lib/paper-sound.js";
import type { HarvestView } from "../views";
import { HEAD, INK, MONO, PAGE_D, PAGE_W, STOCK, type Spread, type World } from "./kit";
import { buildBuilt } from "./spreads/built";
import { buildCity } from "./spreads/city";
import { buildOpening } from "./spreads/opening";
import { buildShown } from "./spreads/shown";
import { buildValley } from "./spreads/valley";
import { buildWays } from "./spreads/ways";
import { buildWhy } from "./spreads/why";

export interface Stage {
  /** True when the browser draws WebGL in software. */
  readonly software: boolean;
  setSpread(index: number): void;
  setHarvest(view: HarvestView): void;
  setDiagnosis(view: DiagnosisDemo): void;
  setMastery(view: MasteryDemo): void;
  setReduced(on: boolean): void;
  setLight(on: boolean): void;
  setSound(on: boolean): void;
}

export interface StageOptions {
  canvas: HTMLCanvasElement;
  reduced: boolean;
  light: boolean;
  /** The scene stopped drawing (the browser dropped the WebGL context). */
  onLost(): void;
  /** Frames are coming slowly on the full look: the page may want the lighter one. */
  onSlow(): void;
}

interface View {
  /** Where the lens looks on the page, and how much of it must fit. */
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  pitch: number;
  yaw: number;
}

const WHOLE: View = { x: 0.4, y: -1.2, w: 27, d: 22, h: 6, pitch: 43, yaw: -4 };
const VIEWS: View[] = [
  { ...WHOLE, pitch: 39, h: 8, yaw: -6 },
  { ...WHOLE, pitch: 44, yaw: -4 },
  { ...WHOLE, pitch: 41, h: 7, yaw: -3 },
  { ...WHOLE, pitch: 41, h: 7, yaw: 3 },
  { ...WHOLE, pitch: 42, yaw: 4 },
  { ...WHOLE, pitch: 45, yaw: -4 },
  { ...WHOLE, pitch: 43, yaw: 3 },
];

const FOV = 26;
const BLOCK_H = 0.7;
const COVER_H = 0.22;
const TURN_SECONDS = 0.95;

/** Shadows use the same sample counts in both tiers, so switching needs no new shaders. */
const TIERS = {
  full: { dpr: Math.min(window.devicePixelRatio || 1, 2), shadow: 2048, taps: 32, ao: 1.1, sharpen: 0.3, maxBlur: 11 },
  light: { dpr: 1, shadow: 1024, taps: 10, ao: 0, sharpen: 0, maxBlur: 7 },
};

const rad = THREE.MathUtils.degToRad;
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** A box whose top and bottom faces carry a spread's print: the top as it lies, the bottom as a turned leaf shows it. */
function slab(x0: number, x1: number, y0: number, y1: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, PAGE_D);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const v = (PAGE_D / 2 - pos.getZ(i)) / PAGE_D;
    if (nor.getY(i) > 0.5) uv.setXY(i, (pos.getX(i) + PAGE_W) / (2 * PAGE_W), v);
    else if (nor.getY(i) < -0.5) uv.setXY(i, (PAGE_W - pos.getX(i)) / (2 * PAGE_W), v);
  }
  return g;
}

function matTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1f2c29";
  g.fillRect(0, 0, 1024, 1024);
  // A cutting mat: a line every centimetre, a heavier one every five. One tile is 20 cm.
  for (let i = 0; i <= 20; i++) {
    const p = (i * 1024) / 20;
    g.fillStyle = i % 5 === 0 ? "rgba(96,124,107,0.55)" : "rgba(96,124,107,0.22)";
    const t = i % 5 === 0 ? 2.4 : 1.2;
    g.fillRect(p - t / 2, 0, t, 1024);
    g.fillRect(0, p - t / 2, 1024, t);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

function edgeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 16;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e4d9c0";
  g.fillRect(0, 0, 4, 16);
  g.fillStyle = "#b9a988";
  g.fillRect(0, 0, 4, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 7);
  return t;
}

export async function createStage(o: StageOptions): Promise<Stage> {
  const canvas = o.canvas;
  const holder = canvas.parentElement!;
  // Throws when the browser has no WebGL: the caller shows the text view and says why.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(INK.obsidian);

  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const software = /swiftshader|llvmpipe|software|basic render/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "");

  // The prints set type, so the faces must be there before the first print.
  await Promise.all([`600 40px ${HEAD}`, `700 40px ${HEAD}`, `500 24px ${MONO}`].map((f) => document.fonts.load(f).catch(() => [])));

  let reduced = o.reduced;
  let tier = o.light ? TIERS.light : TIERS.full;
  renderer.setPixelRatio(tier.dpr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 5, 400);
  const paper = paperTextures(renderer, { color: STOCK.paper, seed: 4, unitsPerTile: 5, fibres: 1.5, mottle: 0.08, normalStrength: 3 });

  // ---------------------------------------------------------------- sound (off until asked)
  let sfx: PaperSound | null = null;
  let soundOn = false;
  let hash: (key: string) => number = () => 1;
  const world: World = {
    paper,
    instant: reduced,
    flap: (size, up, key) => {
      if (soundOn && sfx) sfx.flap({ size, up, key, seed: hash(key) });
    },
  };

  // ---------------------------------------------------------------- light and lens
  PAPER_LIGHT.leak.value.set("#8a5a34");
  const lights = paperLights(scene, {
    key: "#fff0dc",
    keyDir: [-0.8, 0.95, 0.55],
    keyIntensity: 3,
    fill: "#eef0e8",
    fillIntensity: 0.8,
    sky: "#fff7ec",
    skyIntensity: 0.42,
    ground: "#989481",
    shadowExtent: 21,
    distance: 70,
    mapSize: tier.shadow,
  });
  enableSoftShadows(lights.key, { softness: 0.24, maxPenumbra: 1.3, blockerSamples: 12, filterSamples: 16 });

  const post = new PaperPost(renderer, scene, camera, {
    focusBand: 0.46,
    ramp: 0.3,
    maxBlur: tier.maxBlur,
    taps: tier.taps,
    ao: tier.ao,
    aoRadius: 1.4,
    aoBias: 0.07,
    aoTint: "#4a3420",
    sharpen: tier.sharpen,
    exposure: 0.9,
    contrast: 1.12,
    saturation: 0.92,
    tint: [1.0, 1.0, 0.99],
    greenDesat: 0.08,
    shadowTint: "#1a1410",
    shadowLift: 0.02,
    // The mat falls away to the page's own background colour, so the picture has no edge.
    haze: INK.obsidian,
    hazeStart: 15,
    hazeEnd: 38,
    hazeAmount: 1,
    vignette: 0.5,
    vignetteColor: INK.obsidian,
  });

  // ---------------------------------------------------------------- the mat and the book
  const matMap = matTexture(paper.map.anisotropy);
  matMap.repeat.set(12, 12);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), paperMaterial({ map: matMap }));
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = -BLOCK_H - COVER_H;
  mat.receiveShadow = true;
  scene.add(mat);

  const board = paperMaterial({ color: STOCK.kraft, map: paper.map, normalMap: paper.normalMap, normalScale: 0.6 });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(2 * PAGE_W + 0.9, COVER_H, PAGE_D + 0.9), board);
  cover.position.y = -BLOCK_H - COVER_H / 2;
  cover.castShadow = cover.receiveShadow = true;
  scene.add(cover);

  const pageNormal = paper.normalMap.clone();
  pageNormal.repeat.set((2 * PAGE_W) / paper.unitsPerTile, PAGE_D / paper.unitsPerTile);
  pageNormal.needsUpdate = true;
  const pageMat = () => paperMaterial({ normalMap: pageNormal, normalScale: 0.9 });
  const edges = paperMaterial({ map: edgeTexture() });
  const leafEdge = paperMaterial({ color: "#d9ccb0" });
  const leftMat = pageMat();
  const rightMat = pageMat();
  const leafTop = pageMat();
  const leafBottom = pageMat();
  const hidden = paperMaterial({ color: STOCK.shade });

  const block = (x0: number, x1: number, top: THREE.Material) => {
    const m = new THREE.Mesh(slab(x0, x1, -BLOCK_H, 0), [edges, edges, top, hidden, edges, edges]);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };
  block(-PAGE_W, 0, leftMat);
  block(0, PAGE_W, rightMat);

  // The leaf turns about the gutter. Its slab is symmetric about the pivot, so it lies 0.1 mm proud of either page.
  const leaf = new THREE.Group();
  leaf.position.y = -0.035;
  const leafMesh = new THREE.Mesh(slab(0, PAGE_W, -0.045, 0.045), [leafEdge, leafEdge, leafTop, leafBottom, leafEdge, leafEdge]);
  leafMesh.castShadow = leafMesh.receiveShadow = true;
  leaf.add(leafMesh);
  leaf.visible = false;
  scene.add(leaf);
  const setLeaf = (angle: number) => {
    leaf.rotation.z = angle;
    leaf.updateMatrixWorld(true);
  };

  // ---------------------------------------------------------------- spreads, built when first needed
  let harvest: HarvestView | null = null;
  let diagnosis: DiagnosisDemo | null = null;
  let mastery: MasteryDemo | null = null;

  const valley = { made: null as ReturnType<typeof buildValley> | null };
  const why = { made: null as ReturnType<typeof buildWhy> | null };
  const shownSpread = { made: null as ReturnType<typeof buildShown> | null };
  const builders: (() => Spread)[] = [
    () => buildOpening(world),
    () => {
      const v = (valley.made = buildValley(world));
      if (harvest) v.show(harvest);
      return v;
    },
    () => {
      const v = (why.made = buildWhy(world));
      if (diagnosis) v.show(diagnosis);
      return v;
    },
    () => {
      const v = (shownSpread.made = buildShown(world));
      if (mastery) v.show(mastery);
      return v;
    },
    () => buildWays(world),
    () => buildCity(world),
    () => buildBuilt(world),
  ];
  const spreads: (Spread | undefined)[] = [];
  const spread = (i: number): Spread => (spreads[i] ??= builders[i]!());
  const setMap = (m: THREE.MeshLambertMaterial, i: number) => {
    m.map = spread(i).page;
    m.needsUpdate = true;
  };
  const place = (i: number) => {
    for (const g of [spread(i).rig.left, spread(i).rig.right]) {
      scene.add(g);
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
      g.updateMatrixWorld(true);
    }
  };
  const lift = (i: number) => {
    for (const g of [spread(i).rig.left, spread(i).rig.right]) {
      g.removeFromParent();
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
    }
  };

  // ---------------------------------------------------------------- lens position
  const target = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const wantTarget = new THREE.Vector3();
  const wantEye = new THREE.Vector3();
  let width = 1;
  let height = 1;
  const aim = (i: number) => {
    const v = VIEWS[i] ?? WHOLE;
    const t = Math.tan(rad(FOV / 2));
    const pitch = rad(v.pitch);
    const yaw = rad(v.yaw);
    const aspect = width / height;
    // A turned book is wider across the frame: its corners swing out.
    const half = (v.w / 2) * Math.cos(yaw) + (v.d / 2) * Math.abs(Math.sin(yaw));
    const fitW = half / (t * aspect) + (v.d / 2) * Math.cos(pitch);
    const fitH = ((v.d * Math.sin(pitch) + v.h * Math.cos(pitch)) * 1.06) / 2 / t;
    const dist = Math.max(fitW, fitH);
    wantTarget.set(v.x, v.h * 0.22, -v.y);
    wantEye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(wantTarget);
  };
  const moveLens = (dt: number): boolean => {
    const k = reduced || dt <= 0 ? 1 : 1 - Math.exp(-dt * 4.5);
    const far = eye.distanceTo(wantEye) + target.distanceTo(wantTarget);
    if (far < 0.01 || k >= 1) {
      eye.copy(wantEye);
      target.copy(wantTarget);
    } else {
      eye.lerp(wantEye, k);
      target.lerp(wantTarget, k);
    }
    camera.position.copy(eye);
    camera.lookAt(target);
    post.focus.copy(target);
    return far >= 0.01 && k < 1;
  };

  // ---------------------------------------------------------------- turning pages
  let phase: "idle" | "closing" | "turning" | "opening" = "idle";
  let shown = 0;
  let want = 0;
  let to = 0;
  let clock = 0;

  const startTurn = () => {
    to = want;
    const from = shown;
    const forward = to > from;
    setMap(leafTop, forward ? from : to);
    setMap(leafBottom, forward ? to : from);
    setMap(forward ? rightMat : leftMat, to);
    // Flat pieces ride the leaf: the page that lifts, and the page on its other side.
    setLeaf(0);
    leaf.attach(spread(forward ? from : to).rig.right);
    setLeaf(Math.PI);
    leaf.attach(spread(forward ? to : from).rig.left);
    scene.add(forward ? spread(to).rig.right : spread(to).rig.left);
    setLeaf(forward ? 0 : Math.PI);
    leaf.visible = true;
    aim(to);
    world.flap(0.95, true, `turn${from}-${to}`);
    phase = "turning";
    clock = 0;
  };
  const endTurn = () => {
    leaf.visible = false;
    lift(shown);
    shown = to;
    setMap(leftMat, shown);
    setMap(rightMat, shown);
    place(shown);
    if (want !== shown) return beginClose();
    spread(shown).rig.open();
    phase = "opening";
  };
  const beginClose = () => {
    spread(shown).rig.close();
    phase = "closing";
    clock = 0;
  };
  /** With reduced motion a spread is simply open: no fold, no turn, no drift. */
  const jump = () => {
    if (phase === "turning") leaf.visible = false;
    spread(shown).rig.close();
    lift(shown);
    if (phase === "turning") lift(to);
    shown = want;
    setMap(leftMat, shown);
    setMap(rightMat, shown);
    place(shown);
    spread(shown).rig.open();
    aim(shown);
    phase = "idle";
  };

  let slowFrames = 0;
  let frames = 0;
  const step = (dt: number): boolean => {
    const lens = moveLens(dt);
    const rig = spread(shown).rig;
    const moving = rig.update(dt);
    if (phase === "closing") {
      clock += dt;
      if (want === shown) {
        rig.open();
        phase = "opening";
      } else if (!moving || clock > 1.3) startTurn();
      return true;
    }
    if (phase === "turning") {
      clock += dt;
      const t = smooth(Math.min(1, clock / TURN_SECONDS));
      setLeaf((to > shown ? t : 1 - t) * Math.PI);
      if (clock >= TURN_SECONDS) endTurn();
      return true;
    }
    if (phase === "opening") {
      if (want !== shown) beginClose();
      else if (!moving) phase = "idle";
      return true;
    }
    return lens || moving;
  };

  // ---------------------------------------------------------------- drawing, only when something changed
  let raf = 0;
  let last = 0;
  let onScreen = true;
  let pending = false;
  const tick = (now: number) => {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 1) : 0;
    if (dt > 0.09 && tier === TIERS.full && ++slowFrames > 4 && frames < 40) {
      slowFrames = -1e9;
      o.onSlow();
    }
    frames++;
    last = now;
    pending = false;
    const moving = step(dt);
    post.render(now / 1000);
    if (moving) request();
    else last = 0;
  };
  const request = () => {
    pending = true;
    if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    last = 0;
    if (pending) request();
  };
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting);
    wake();
  }).observe(holder);

  const resize = () => {
    width = Math.max(2, holder.clientWidth);
    height = Math.max(2, holder.clientHeight);
    renderer.setSize(width, height, false);
    post.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    aim(phase === "turning" ? to : shown);
    eye.copy(wantEye);
    target.copy(wantTarget);
    request();
  };
  new ResizeObserver(resize).observe(holder);

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    o.onLost();
  });

  // ---------------------------------------------------------------- first spread
  setMap(leftMat, 0);
  setMap(rightMat, 0);
  place(0);
  resize();
  spread(0).rig.open();
  phase = reduced ? "idle" : "opening";
  request();

  // The other spreads print in the gaps, so a page turn does not have to wait for them.
  const idle = (f: () => void) => ("requestIdleCallback" in window ? window.requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 120));
  const printNext = () => {
    const i = builders.findIndex((_, k) => !spreads[k]);
    if (i < 0) return;
    spread(i);
    idle(printNext);
  };
  idle(printNext);

  return {
    software,
    setSpread(index) {
      want = Math.max(0, Math.min(builders.length - 1, index));
      if (want === shown && phase !== "turning") return;
      if (reduced) jump();
      else if (phase === "idle" || phase === "opening") beginClose();
      request();
    },
    setHarvest(view) {
      harvest = view;
      valley.made?.show(view);
      if (shown === 1) request();
    },
    setDiagnosis(view) {
      diagnosis = view;
      why.made?.show(view);
      if (shown === 2) request();
    },
    setMastery(view) {
      mastery = view;
      shownSpread.made?.show(view);
      if (shown === 3) request();
    },
    setReduced(on) {
      reduced = world.instant = on;
      if (on) jump();
      request();
    },
    setLight(on) {
      tier = on ? TIERS.light : TIERS.full;
      renderer.setPixelRatio(tier.dpr);
      lights.key.shadow.mapSize.set(tier.shadow, tier.shadow);
      lights.key.shadow.map?.dispose();
      lights.key.shadow.map = null;
      Object.assign(post.o, { taps: tier.taps, ao: tier.ao, sharpen: tier.sharpen, maxBlur: tier.maxBlur });
      post.apply();
      resize();
    },
    setSound(on) {
      soundOn = on;
      if (!on) return void sfx?.setMuted(true);
      if (sfx) {
        sfx.unlock();
        return void sfx.setMuted(false);
      }
      void import("../vendor/papercraft/lib/paper-sound.js").then((m) => {
        sfx = new m.PaperSound();
        hash = (key) => m.hashSeed(key);
        // The click that asked for sound may be over by the time the code arrives, so the next touch also unlocks.
        const unlock = () => sfx?.unlock();
        unlock();
        window.addEventListener("pointerdown", unlock);
        window.addEventListener("keydown", unlock);
        sfx.setMuted(!soundOn);
      });
    },
  };
}
