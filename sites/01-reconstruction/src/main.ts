// Boot order: the page is readable HTML first, then the instruments, then (when the browser is idle) the 3D scene.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles/tokens.css";
import "./styles/site.css";
import "./styles/instruments.css";
import { createBus } from "./bus.js";
import type { SceneState, World } from "./contracts.js";
import { describeScene } from "./describe.js";
import { mountDiagnosis } from "./instruments/diagnosis.js";
import { mountHarvest } from "./instruments/harvest.js";
import { mountMastery } from "./instruments/mastery.js";
import { getPrefs, initPrefs, reducedMotion } from "./prefs.js";
import { ambient } from "./scene-model.js";
import { initUi } from "./ui.js";

const root = document.documentElement;
const query = new URLSearchParams(location.search);
const bus = createBus();
initPrefs(bus);
root.classList.add("js");

// The scene's whole input. It lives here, not in the world, so a run is remembered while the scene is off.
const state: SceneState = { chapter: 0, recovery: 0, ox: 0, ...ambient(0), result: null };
bus.on("harvest-result", (result) => (state.result = result));
bus.on("harvest-reset", () => (state.result = null));

const ui = initUi(bus, (chapter) => describeScene(chapter, state.result));

const slot = (name: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-instrument="${name}"]`);
function mount(name: string, fn: () => void): void {
  try {
    fn();
  } catch (err) {
    console.error(`[site] the ${name} instrument failed to start`, err); // the page still reads without it
  }
}
mount("harvest", () => mountHarvest(slot("harvest-controls")!, slot("harvest-result")!, bus));
mount("diagnosis", () => mountDiagnosis(slot("diagnosis")!, slot("next-step")!));
mount("mastery", () => mountMastery(slot("mastery")!));

let world: World | null = null;
let stopMotion: (() => void) | null = null;
let busy = false;
let again = false;

/** Bring the scene in line with the visitor's choices. Loads three.js and GSAP the first time it is wanted. */
async function syncScene(): Promise<void> {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  stopMotion?.();
  stopMotion = null;
  if (getPrefs().view === "text" || root.dataset.world === "unavailable") world?.stop();
  else {
    try {
      if (!world) {
        // ?webgl=off is how the no-WebGL path is checked: see README.
        if (query.get("webgl") === "off") throw new Error("switched off by ?webgl=off");
        const canvas = document.querySelector<HTMLCanvasElement>("#scene");
        const labels = document.querySelector<HTMLElement>("#labels");
        if (!canvas || !labels) throw new Error("no canvas in the page");
        world = (await import("./world/index.js")).createWorld(canvas, labels, state);
        if (!world) throw new Error("WebGL did not start");
        root.dataset.world = "ready";
      }
      stopMotion = (await import("./motion.js")).initMotion(world, bus, reducedMotion());
      if (!document.hidden) world.start();
    } catch (err) {
      console.warn("[site] showing the scene as text:", err);
      root.dataset.world = "unavailable";
    }
  }
  ui.sync();
  busy = false;
  if (again) {
    again = false;
    void syncScene();
  }
}

bus.on("prefs-changed", () => void syncScene());
// Stacked, the plan and the valley are not on screen together, so a run brings the valley's window into view.
const stacked = matchMedia("(max-width: 60rem)");
bus.on("harvest-result", () => {
  if (!stacked.matches || root.dataset.world !== "ready" || getPrefs().view !== "scene") return;
  // A moment later, once the page has settled round the new result: re-measuring the scroll link would cut the scroll short.
  setTimeout(() => document.querySelector(".window")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" }), 160);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) world?.stop();
  else if (getPrefs().view === "scene") world?.start();
});
if ("requestIdleCallback" in window) requestIdleCallback(() => void syncScene(), { timeout: 1500 });
else setTimeout(() => void syncScene(), 200);

if (query.has("selfcheck")) void import("./selfcheck.js").then((m) => m.selfcheck());
