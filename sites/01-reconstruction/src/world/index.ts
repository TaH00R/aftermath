// The scene: one canvas, one camera, rendered only when its state changed. Also places the DOM labels over it.
import { harvestLimits, type HarvestDemoResult } from "@aftermath/showcase";
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import type { SceneState, World } from "../contracts.js";
import { LIMIT_WORDS } from "../describe.js";
import { h, icon, n } from "../dom.js";
import { clamp01, lerp } from "../math.js";
import { CHANNELS, CITY, FIELDS, TANK, VIEWS, type P3, type View } from "./layout.js";
import { buildLiving } from "./living.js";
import { buildStatic } from "./static.js";

const SEED = 1729; // the Harvest scenario's own seed
const DEG = Math.PI / 180;

interface Tag {
  el: HTMLElement;
  anchor: P3;
  kind: View["labels"];
  width: number;
  /** Hang the label under its anchor instead of standing it on top. */
  below: boolean;
}

/** Returns null when WebGL will not start. The page then shows the scene as text and says why. */
export function createWorld(canvas: HTMLCanvasElement, layer: HTMLElement, state: SceneState): World | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;

  const L = harvestLimits;
  const needs = L.fields.map((f) => f.waterDemand);
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 1, 1800);
  const fixed = buildStatic(SEED, needs);
  scene.add(fixed.mesh);
  const living = buildLiving(scene, fixed.sites, needs, SEED);
  if (Math.min(innerWidth, innerHeight) < 700) living.sun.shadow.mapSize.set(1024, 1024);

  // ---------------------------------------------------------------- labels (hidden from assistive technology: the page text has it all)
  const tag = (kind: Tag["kind"], anchor: P3 = [0, 0, 0]): Tag => {
    const el = h("div", { class: `tag ${kind}` });
    layer.append(el);
    return { el, anchor, kind, width: 0, below: false };
  };
  const tankTag = tag("fields", [0, TANK.top + 0.4, (TANK.z0 + TANK.z1) / 2]);
  const fieldTags = FIELDS.map(() => tag("fields"));
  const cityTags = CITY.map((c) => {
    const t = tag("city", [c.x, c.top + 5, c.z]);
    t.el.append(h("b", {}, c.name), h("span", {}, "Designed, not built"));
    return t;
  });
  const tags = [tankTag, ...fieldTags, ...cityTags];
  const caption = h("p", { class: "caption" });
  layer.append(caption);
  let writtenFor: HarvestDemoResult | null | undefined;

  /** Fill the labels from the last run, or from the scenario's own numbers when there is none. */
  function write(): void {
    const run = state.result;
    writtenFor = run;
    tankTag.el.replaceChildren(h("b", {}, "Reservoir"), h("span", {}, run ? `${n(run.reservoirLeft)} of ${n(run.reservoirStart)} L left` : `${n(L.reservoir)} L`));
    FIELDS.forEach((plot, i) => {
      const t = fieldTags[i]!;
      const field = L.fields[i];
      const got = run?.fields[i];
      if (!field) return;
      const name = h("b", {}, field.name, h("i", {}, ` ${field.crop}`));
      // A nutrient marker hangs from the compost edge, so it does not cover the stunted crop it is about.
      t.below = got?.limiting === "nutrients";
      t.el.classList.toggle("below", t.below);
      if (!got) {
        t.el.replaceChildren(name, h("span", {}, `needs ${n(field.waterDemand)} L`));
        t.anchor = [plot.cx, plot.y + 1.2, plot.cz];
        return;
      }
      t.el.replaceChildren(
        name,
        h("span", { class: "limit", "data-limit": got.limiting }, icon(got.limiting), LIMIT_WORDS[got.limiting]),
        h("span", {}, `${n(got.harvest)} of ${n(got.potential)} kg`),
        ...(got.runoff > 0 ? [h("span", {}, `${n(got.runoff)} L runs off`)] : []),
      );
      // The marker sits on whatever limits the field: its inlet for water, its compost edge for nutrients.
      const inlet = CHANNELS[i]!.at(-1)!;
      t.anchor =
        got.limiting === "water"
          ? [inlet[0], inlet[1] + 0.5, inlet[2]]
          : got.limiting === "nutrients"
            ? [plot.cx, plot.y + 0.7, plot.cz + plot.d / 2 - 0.4]
            : [plot.cx, plot.y + 2.2, plot.cz];
    });
    caption.textContent = run ? `The fields show your last run: ${n(run.totalYield)} kg of the ${n(run.target)} kg needed.` : "";
    measure();
  }
  function measure(): void {
    for (const t of tags) t.width = t.el.offsetWidth;
  }

  const projected = new Vector3();
  function placeTags(width: number, height: number): void {
    const centre = (0.5 + state.ox) * width;
    const clear = (0.5 - Math.abs(state.ox)) * width;
    for (const t of tags) {
      const weight = Math.max(0, ...VIEWS.map((v, i) => (v.labels === t.kind ? 1 - Math.abs(state.chapter - i) / 0.4 : 0)));
      projected.set(t.anchor[0], t.anchor[1], t.anchor[2]).project(camera);
      if (weight <= 0 || Math.abs(projected.z) > 1) {
        t.el.style.visibility = "hidden";
        continue;
      }
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      // Keep the label inside the part of the viewport the reading column leaves clear; the stem still points at the anchor.
      const half = t.width / 2 + 8;
      const at = Math.min(centre + clear - half, Math.max(centre - clear + half, x));
      t.el.style.visibility = "visible";
      t.el.style.opacity = String(clamp01(weight * 2));
      t.el.style.transform = t.below
        ? `translate(${Math.round(at - t.width / 2)}px, ${Math.round(y + 18)}px)`
        : `translate(${Math.round(at - t.width / 2)}px, ${Math.round(y - 18)}px) translateY(-100%)`;
      t.el.style.setProperty("--stem", `${Math.round(Math.max(-t.width / 2 + 6, Math.min(t.width / 2 - 6, x - at)))}px`);
    }
    // The caption shows where the fields can be seen: not on the station close-up, not on the city view.
    const fieldsInView = Math.abs(state.chapter - 3) > 0.6 && Math.abs(state.chapter - 5) > 0.6;
    caption.style.visibility = state.result && fieldsInView ? "visible" : "hidden";
    // Stacked, the caption gives way to the field labels, which carry the same run (site.css).
    caption.classList.toggle("labelled", fieldTags[0]!.el.style.visibility === "visible");
    caption.style.transform = `translateX(${Math.round(centre)}px) translateX(-50%)`;
  }

  // ---------------------------------------------------------------- camera
  const bar = document.querySelector<HTMLElement>(".bar");
  function aim(width: number, height: number): void {
    const aspect = width / height;
    const narrow = clamp01((1.25 - aspect) / 0.6);
    const chapter = Math.min(VIEWS.length - 1, Math.max(0, state.chapter));
    const i = Math.min(VIEWS.length - 2, Math.floor(chapter));
    const t = chapter - i;
    const a = VIEWS[i]!;
    const b = VIEWS[i + 1]!;
    const tx = lerp(a.target[0], b.target[0], t);
    const ty = lerp(a.target[1], b.target[1], t);
    const tz = lerp(a.target[2], b.target[2], t);
    const az = lerp(a.az, b.az, t) * DEG;
    const el = (lerp(a.el, b.el, t) + Math.sin(Math.PI * t) * b.arc) * DEG;
    const fov = lerp(a.fov, b.fov, t) + 14 * narrow;
    const tan = Math.tan((fov * DEG) / 2);
    // Far enough back that the view's span fits the part of the viewport the reading column leaves clear.
    const clear = Math.max(0.3, 1 - 2 * Math.abs(state.ox));
    const across = lerp(lerp(a.spanWide, a.spanNarrow, narrow), lerp(b.spanWide, b.spanNarrow, narrow), t) / (2 * tan * aspect * clear);
    const upDown = lerp(a.spanV, b.spanV, t) / (2 * tan * lerp(0.82, 0.56, narrow));
    const distance = Math.max(across, upDown);
    camera.fov = fov;
    camera.aspect = aspect;
    camera.near = Math.max(1, distance * 0.04);
    camera.position.set(tx + distance * Math.sin(az) * Math.cos(el), ty + distance * Math.sin(el), tz + distance * Math.cos(az) * Math.cos(el));
    camera.lookAt(tx, ty, tz);
    // Shift the picture, not the camera: the subject moves aside for the column and keeps its perspective.
    // The top bar covers a strip of the canvas, so the picture is centred in what is left below it.
    const rise = lerp(a.riseNarrow, b.riseNarrow, t) * narrow * height - (bar?.offsetHeight ?? 0) / 2;
    camera.setViewOffset(width, height, -state.ox * width, rise, width, height);
    camera.updateMatrixWorld();
    living.fog.near = distance * 0.55;
    living.fog.far = distance * lerp(a.haze, b.haze, t);
    living.follow(camera.position.x, camera.position.y, camera.position.z);
  }

  // ---------------------------------------------------------------- render on demand
  let raf = 0;
  let running = false;
  let onScreen = true;
  let shownRecovery = -1;
  let lastWidth = 0;
  let lastHeight = 0;

  function frame(): void {
    raf = 0;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!running || !onScreen || !width || !height) return;
    if (width !== lastWidth || height !== lastHeight) {
      renderer.setSize(width, height, false);
      lastWidth = width;
      lastHeight = height;
      measure();
    }
    if (Math.abs(state.recovery - shownRecovery) > 0.0015) {
      shownRecovery = state.recovery;
      fixed.recolor(shownRecovery);
      living.setRecovery(shownRecovery);
    }
    living.setFields(state.fields, state.reservoir);
    if (state.result !== writtenFor) write();
    aim(width, height);
    renderer.render(scene, camera);
    placeTags(width, height);
  }
  const invalidate = (): void => {
    if (running && onScreen && !raf) raf = requestAnimationFrame(frame);
  };

  new ResizeObserver(invalidate).observe(canvas);
  // Nothing is drawn while the canvas is hidden or scrolled out of view.
  new IntersectionObserver(([entry]) => {
    onScreen = entry?.isIntersecting ?? true;
    invalidate();
  }).observe(canvas);
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    shownRecovery = -1;
    invalidate();
  });
  void document.fonts.ready.then(() => {
    measure();
    invalidate();
  });

  return {
    state,
    invalidate,
    start() {
      running = true;
      invalidate();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
