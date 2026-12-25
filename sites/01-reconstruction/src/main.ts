// Integration point. Content is in index.html and readable without any of this;
// each slice is loaded separately so a failure in one never blanks the page.
import "./styles/tokens.css";
import { createBus } from "./bus.js";
import { CHAPTERS, initialWorldState, type MotionHandle, type World, type WorldState } from "./contracts.js";
import { getPrefs, initPrefs, reducedMotion } from "./prefs.js";

const SEED = 1729; // same seed as the Harvest scenario: one world
const root = document.documentElement;
const bus = createBus();
initPrefs(bus);
root.classList.add("js");
root.dataset.world = "pending";

let world: World | null = null;
let motion: MotionHandle | null = null;
let describeScene: ((state: WorldState) => string) | null = null;
/** Scene state kept even without WebGL, so the text view always has something true to describe. */
const fallbackState = initialWorldState();
const sceneState = (): WorldState => world?.state ?? fallbackState;

bus.on("chapter-changed", ({ index }) => {
  fallbackState.chapter = index;
  fallbackState.recovery = CHAPTERS[index]?.recovery ?? fallbackState.recovery;
});
bus.on("harvest-result", (result) => {
  fallbackState.harvest = result;
});

async function attempt<T>(label: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.error(`[site] ${label} failed to load; continuing without it`, err);
    return null;
  }
}

async function startWorld(): Promise<void> {
  if (world || getPrefs().view === "text") return;
  const canvas = document.querySelector<HTMLCanvasElement>("#world-canvas");
  if (!canvas) return;
  const mod = await attempt("world", () => import("./world/index.js"));
  if (!mod || world || getPrefs().view === "text") return;
  world = mod.createWorld({
    canvas,
    annotations: document.querySelector<HTMLElement>("#world-annotations"),
    reducedMotion: reducedMotion(),
    seed: SEED,
    bus,
  });
  if (!world) {
    root.dataset.world = "unavailable";
    return;
  }
  Object.assign(world.state, { chapter: fallbackState.chapter, recovery: fallbackState.recovery, harvest: fallbackState.harvest });
  root.dataset.world = "ready";
  if (!document.hidden) world.start();
}

async function startMotion(): Promise<void> {
  motion?.destroy();
  motion = null;
  const mod = await attempt("motion", () => import("./motion/index.js"));
  motion = mod?.initMotion({ world, bus, reducedMotion: reducedMotion() }) ?? null;
}

function stopWorld(): void {
  world?.stop();
  world?.dispose();
  world = null;
  root.dataset.world = "pending";
}

async function boot(): Promise<void> {
  const describe = await attempt("scene description", () => import("./world/describe.js"));
  describeScene = describe?.describeScene ?? null;

  const ui = await attempt("ui", () => import("./ui/index.js"));
  ui?.initUi({ bus, describe: () => describeScene?.(sceneState()) ?? "" });

  const instruments = await attempt("instruments", () => import("./instruments/index.js"));
  instruments?.mountInstruments(document, { bus });

  // The 3D world is an enhancement: load it after the content is interactive.
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 200));
  idle(() => void startWorld().then(startMotion));

  let last = getPrefs();
  let lastReduced = reducedMotion();
  bus.on("prefs-changed", (prefs) => {
    const viewChanged = prefs.view !== last.view;
    const motionChanged = reducedMotion() !== lastReduced;
    const scaleChanged = prefs.textScale !== last.textScale;
    last = prefs;
    lastReduced = reducedMotion();
    if (viewChanged || motionChanged) {
      // Rebuild rather than patch: both the world and the motion layer take reducedMotion at creation.
      stopWorld();
      void startWorld().then(startMotion);
    } else if (scaleChanged) requestAnimationFrame(() => motion?.refresh());
  });
  bus.on("layout-changed", () => requestAnimationFrame(() => motion?.refresh()));

  document.addEventListener("visibilitychange", () => (document.hidden ? world?.stop() : world?.start()));
  let resizeQueued = false;
  window.addEventListener("resize", () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      world?.resize();
      motion?.refresh();
    });
  });
  void document.fonts?.ready.then(() => motion?.refresh());
}

void boot();
