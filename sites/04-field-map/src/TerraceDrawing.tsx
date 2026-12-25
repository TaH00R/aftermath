// The one drawing in three.js: a block diagram of the three terraces, showing the last result.
// This module is loaded only when a result is first drawn (see Harvest.tsx), so three.js never
// holds up the text or the controls. It draws when the result changes and is otherwise still.
import { useEffect, useRef, useState } from "react";
import {
  BoxGeometry, EdgesGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial,
  OrthographicCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer,
} from "three";
import type { HarvestDemoResult } from "@aftermath/showcase";
import { reduce } from "@/lib/fabricui/reduce";
import { fmt } from "./ui";

// the palette (index.css), as numbers
const INK = { rock: 0x141c1d, rockTop: 0x1a2422, soil: 0x25322f, line: 0x4c605a, frame: 0x98aaa3, crop: 0xa8d5ba, water: 0x739fbd, warn: 0xd8a65d };
// the block: three steps of a hillside, each two units deep; a plot's width follows the water it needs
const X0 = -2.5, WIDE = 5, DEEP = 2, BASE = -0.5, STEP = 0.8, TALL = 0.9, EDGE = 0.15;

type Tier = { top: number; z0: number; w: number; floor: Mesh; spill: Mesh; crop: InstancedMesh; spots: [number, number][]; label: HTMLElement; kg: HTMLElement };

class TerraceScene {
  renderer: WebGLRenderer;
  scene = new Scene();
  camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  tiers: Tier[] = [];
  tank: Mesh;
  tankLabel: HTMLElement;
  /** The drawing's outline as the camera sees it, in its own units: the stage is fitted to this. */
  seen = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  result: HarvestDemoResult;
  raf = 0;
  ro: ResizeObserver;

  constructor(readonly host: HTMLElement, result: HarvestDemoResult) {
    this.result = result;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });   // throws where WebGL is missing
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.camera.position.set(6.4, 5.4, 8.6);
    this.camera.lookAt(0, 0.5, 0);
    this.camera.updateMatrixWorld();
    // a corner of something drawn: the outline grows to take it in
    const corner = (x: number, y: number, z: number) => {
      const v = new Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse), b = this.seen;
      Object.assign(b, { x0: Math.min(b.x0, v.x), x1: Math.max(b.x1, v.x), y0: Math.min(b.y0, v.y), y1: Math.max(b.y1, v.y) });
    };

    const line = new LineBasicMaterial({ color: INK.line });
    const faces = [INK.rock, INK.rock, INK.rockTop, INK.rock, 0x10181a, INK.rock].map(color => new MeshBasicMaterial({ color }));
    const flat = (w: number, d: number) => new PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const label = (cls: string) => { const e = document.createElement("div"); e.className = cls; e.setAttribute("aria-hidden", "true"); host.append(e); return e; };
    const most = Math.max(...result.fields.map(f => f.waterDemand));

    result.fields.forEach((f, k) => {
      const top = STEP * (result.fields.length - 1 - k), z0 = -3 + k * DEEP, w = (WIDE * f.waterDemand) / most;
      const cx = X0 + w / 2, cz = z0 + DEEP / 2, pw = w - EDGE * 2, pd = DEEP - EDGE * 2;
      // the step of the hillside
      const box = new BoxGeometry(WIDE, top - BASE, DEEP);
      const step = new Mesh(box, faces);
      step.position.set(0, (top + BASE) / 2, cz);
      const stepEdges = new LineSegments(new EdgesGeometry(box), line);
      stepEdges.position.copy(step.position);
      // the plot: soil with the terrace's edge in the crop's ink, as on the map
      const soil = new Mesh(flat(pw, pd), new MeshBasicMaterial({ color: INK.soil }));
      soil.position.set(cx, top + 0.004, cz);
      const edge = new LineSegments(new EdgesGeometry(flat(pw, pd)), new LineBasicMaterial({ color: INK.crop }));
      edge.position.set(cx, top + 0.01, cz);
      // a frame as tall as the crop at its full potential, and the line three quarters up that a crop must reach
      const frame = new LineSegments(new EdgesGeometry(new BoxGeometry(pw, TALL, pd)), new LineBasicMaterial({ color: INK.frame, transparent: true, opacity: 0.45 }));
      frame.position.set(cx, top + TALL / 2, cz);
      const need = new LineSegments(new EdgesGeometry(flat(pw, pd)), new LineBasicMaterial({ color: INK.warn }));
      need.position.set(cx, top + TALL * 0.75, cz);
      // what changes with the result: the watered floor, the spill over the front edge, the crop
      const water = () => new MeshBasicMaterial({ color: INK.water, transparent: true, opacity: 0.62, depthWrite: false });
      const floor = new Mesh(flat(1, pd), water());
      floor.position.set(cx, top + 0.014, cz);
      const spill = new Mesh(new PlaneGeometry(1, 1), water());
      const stalk = new BoxGeometry(0.06, 1, 0.06).translate(0, 0.5, 0);
      const nx = Math.max(2, Math.round((pw - 0.3) / 0.24) + 1), nz = 6, spots: [number, number][] = [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
        spots.push([cx - (pw - 0.3) / 2 + ((pw - 0.3) * i) / (nx - 1), cz - (pd - 0.3) / 2 + ((pd - 0.3) * j) / (nz - 1)]);
      const crop = new InstancedMesh(stalk, new MeshBasicMaterial({ color: INK.crop }), spots.length);
      this.scene.add(step, stepEdges, soil, edge, frame, need, floor, spill, crop);
      for (const x of [X0, X0 + WIDE]) for (const y of [BASE, top + TALL]) for (const z of [z0, z0 + DEEP]) corner(x, y, z);
      this.tiers.push({ top, z0, w, floor, spill, crop, spots, label: label("drawing__label"), kg: document.createElement("span") });
    });

    // the reservoir: a glass tank behind the top terrace, holding what is left
    const tankBox = new BoxGeometry(2, 0.8, 0.9);
    const tankEdges = new LineSegments(new EdgesGeometry(tankBox), new LineBasicMaterial({ color: INK.frame, transparent: true, opacity: 0.6 }));
    const tankTop = STEP * (result.fields.length - 1);
    tankEdges.position.set(X0 + 1, tankTop + 0.4, -3.55);
    this.tank = new Mesh(new BoxGeometry(1.96, 1, 0.86).translate(0, 0.5, 0), new MeshBasicMaterial({ color: INK.water, transparent: true, opacity: 0.62, depthWrite: false }));
    this.tank.position.set(X0 + 1, tankTop, -3.55);
    this.scene.add(tankEdges, this.tank);
    for (const x of [X0, X0 + 2]) for (const z of [-4, -3.1]) corner(x, tankTop + 0.8, z);
    this.tankLabel = label("drawing__label drawing__label--tank");

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  /** Fit the drawing to the stage, and put the labels where their terraces are. */
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    // room round the drawing, in px: a terrace's name stands off its right corner, the reservoir's above it
    const pad = { left: 12, right: 64, top: 28, bottom: 12 };
    const b = this.seen, inW = w - pad.left - pad.right, inH = h - pad.top - pad.bottom;
    const px = Math.min(inW / (b.x1 - b.x0), inH / (b.y1 - b.y0));   // px for one unit
    const left = (b.x0 + b.x1) / 2 - (pad.left + inW / 2) / px, top = (b.y0 + b.y1) / 2 + (pad.top + inH / 2) / px;
    Object.assign(this.camera, { left, right: left + w / px, top, bottom: top - h / px });
    this.camera.updateProjectionMatrix();
    const at = (el: HTMLElement, x: number, y: number, z: number) => {
      const p = new Vector3(x, y, z).project(this.camera);
      el.style.left = `${((p.x + 1) / 2) * 100}%`;
      el.style.top = `${((1 - p.y) / 2) * 100}%`;
    };
    for (const t of this.tiers) at(t.label, X0 + WIDE, t.top, t.z0 + DEEP);
    at(this.tankLabel, X0, STEP * (this.tiers.length - 1) + 0.8, -4);
    this.draw(1);
  }

  /** Show a result. With motion, the water runs in and the crop grows over most of a second. */
  show(result: HarvestDemoResult, move: boolean) {
    this.result = result;
    result.fields.forEach((f, k) => {
      const t = this.tiers[k];
      if (!t) return;
      t.kg.className = "num";
      t.kg.textContent = `${fmt(f.harvest)} kg`;
      t.label.replaceChildren(f.name, document.createElement("br"), t.kg);
    });
    this.tankLabel.textContent = `Reservoir, ${fmt(result.reservoirLeft)} litres left`;
    cancelAnimationFrame(this.raf);
    if (!move) { this.draw(1); return; }
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 900);
      this.draw(1 - (1 - k) ** 3);
      if (k < 1) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** One frame, a fraction k of the way from bare ground to the result. */
  draw(k: number) {
    const r = this.result, m = new Matrix4();
    r.fields.forEach((f, i) => {
      const t = this.tiers[i];
      if (!t) return;
      const pw = t.w - EDGE * 2, left = X0 + EDGE;
      // the share of its water the field got, across the plot from the channel side
      const wet = Math.min(1, f.waterAllocated / f.waterDemand) * pw * k;
      t.floor.visible = wet > 0.001;
      t.floor.scale.x = Math.max(wet, 0.001);
      t.floor.position.x = left + wet / 2;
      // water above the need, down the front of the step: as wide as its share of the need
      const over = Math.min(1, f.runoff / f.waterDemand) * pw, drop = (t.top - (this.tiers[i + 1]?.top ?? BASE)) * k;
      t.spill.visible = over > 0.001 && drop > 0.001;
      t.spill.scale.set(Math.max(over, 0.001), Math.max(drop, 0.001), 1);
      t.spill.position.set(left + over / 2, t.top - drop / 2, t.z0 + DEEP + 0.012);
      // the crop: as tall as the share of its potential the field reached
      const tall = Math.max(0.001, f.growth * TALL * k);
      t.spots.forEach(([x, z], n) => t.crop.setMatrixAt(n, m.makeScale(1, tall, 1).setPosition(x, t.top, z)));
      t.crop.instanceMatrix.needsUpdate = true;
    });
    this.tank.scale.y = Math.max(0.001, (r.reservoirLeft / r.reservoirStart) * 0.8);
    this.tank.visible = r.reservoirLeft > 0;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.scene.traverse(o => {
      const mesh = o as Mesh;
      mesh.geometry?.dispose();
      for (const mat of [mesh.material].flat()) mat?.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.host.replaceChildren();
  }
}

export default function TerraceDrawing({ result, label }: { result: HarvestDemoResult; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<TerraceScene | null>(null);
  const first = useRef(result);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    try { scene.current = new TerraceScene(host.current!, first.current); } catch { setFailed(true); return; }
    return () => { scene.current?.dispose(); scene.current = null; };
  }, []);
  useEffect(() => { scene.current?.show(result, !reduce.matches); }, [result]);

  // (no WebGL after all: the sentences stand in for the drawing)
  if (failed) return <p className="p-4 text-[0.9375rem] text-mid">{label}</p>;
  return <div ref={host} role="img" aria-label={label} className="absolute inset-0" />;
}
