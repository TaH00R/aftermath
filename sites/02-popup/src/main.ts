// The page works as text first. The three instruments mount at once; the paper scene loads after first paint
// and follows whichever section you are reading.
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/site.css";
import { harvestScenario, type DiagnosisDemo, type MasteryDemo } from "@aftermath/showcase";
import { describeBuilt, describeCity, describeOpening, describeShown, describeValley, describeWays, describeWhy } from "./describe";
import { byId, say } from "./dom";
import { mountDiagnosis } from "./instruments/diagnosis";
import { mountHarvest } from "./instruments/harvest";
import { mountMastery } from "./instruments/mastery";
import { initPrefs } from "./prefs";
import type { Stage } from "./scene/stage";
import { KG_PER_CARD, type HarvestView } from "./views";

const html = document.documentElement;
html.classList.add("js");
const params = new URLSearchParams(location.search);

/** How to read the paper on each spread. Shown beside the notes while there is a scene to read. */
const failBelow = harvestScenario.objectives.find((o) => o.metric === "minFieldPct")?.value;
const KEYS: Record<number, string> = {
  1: `In the scene, a bed is as wide as the water its field needs. The blue strip is the water you send and the brown strip is nutrients. Each crop card is ${KG_PER_CARD} kg when fully grown${failBelow ? `, and the broken red line marks ${failBelow}%` : ""}.`,
  2: "In the scene, each tab stands as tall as the probability of one explanation. The numbers on the page match the list below.",
  3: "In the scene, each slip stands as tall as the estimate stood after one answer.",
  5: "In the scene, what is built stands, what is in progress is partly cut out, and what is only designed is a printed line that has not been cut.",
  6: "In the scene, a plate that stands is built and tested, a plate that is partly cut out is in progress, and a plate that is only a printed line is planned.",
};
for (const [spread, text] of Object.entries(KEYS)) {
  const key = document.querySelector(`[data-key="${spread}"]`);
  if (key) key.textContent = text;
}

const note = byId("stage-note");
const setNote = (text: string) => {
  if (note) note.textContent = text;
};
const put = (spread: number, nodes: Node[]) => document.querySelector(`[data-scene-text="${spread}"]`)?.replaceChildren(...nodes);

let stage: Stage | null = null;
let scene: "none" | "loading" | "ready" | "failed" = "none";
let current = 0;
let harvest: HarvestView | null = null;
let diagnosis: DiagnosisDemo | null = null;
let mastery: MasteryDemo | null = null;

// ------------------------------------------------------------------ the instruments
const diag = mountDiagnosis(byId("diagnosis-instrument")!, byId("director-instrument")!, (d) => {
  diagnosis = d;
  stage?.setDiagnosis(d);
  put(2, describeWhy(d));
});
mountHarvest(byId("harvest-instrument")!, (view) => {
  harvest = view;
  stage?.setHarvest(view);
  put(1, describeValley(view));
  diag.setRun(view.result);
});
mountMastery(byId("mastery-instrument")!, (m) => {
  mastery = m;
  stage?.setMastery(m);
  put(3, describeShown(m));
});
put(0, describeOpening());
put(4, describeWays());
put(5, describeCity());
put(6, describeBuilt());

// ------------------------------------------------------------------ how the page shows itself
const prefs = initPrefs((p, changed) => {
  if (changed === "motion") stage?.setReduced(p.motion);
  if (changed === "light") stage?.setLight(p.light);
  if (changed === "sound") {
    stage?.setSound(p.sound);
    say(p.sound ? "Sound on." : "Sound off.");
  }
  if (changed === "text") {
    say(p.text ? "Showing the scenes as text." : "Showing the scenes.");
    if (!p.text) void startScene();
    follow();
  }
});

/** Without a scene the page is the text view, and it says why. */
function noScene(why: string): void {
  scene = "failed";
  stage = null;
  html.classList.add("no-scene");
  html.classList.remove("scene-ready");
  const box = byId("scene-why");
  if (box) {
    box.textContent = why;
    box.hidden = false;
  }
}

function canDraw(): boolean {
  if (params.get("webgl") === "off") return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

async function startScene(): Promise<void> {
  if (scene !== "none" || prefs.get().text) return;
  const canvas = byId<HTMLCanvasElement>("scene");
  if (!canvas) return;
  if (!canDraw()) {
    return noScene(
      params.get("webgl") === "off"
        ? "The 3D scene is switched off in this address, so each scene is described in words instead."
        : "This browser cannot draw the 3D scene, so each scene is described in words instead.",
    );
  }
  scene = "loading";
  setNote("Setting out the paper.");
  try {
    const { createStage } = await import("./scene/stage");
    const made = await createStage({
      canvas,
      reduced: prefs.get().motion,
      light: prefs.get().light,
      onLost: () => noScene("The browser stopped the 3D scene, so each scene is described in words instead."),
      onSlow: () => prefs.set("light", true, false),
    });
    stage = made;
    scene = "ready";
    // Software drawing is slow: start on the lighter look unless the address asks for the full one.
    if (made.software && params.get("detail") !== "full") prefs.set("light", true, false);
    if (harvest) made.setHarvest(harvest);
    if (diagnosis) made.setDiagnosis(diagnosis);
    if (mastery) made.setMastery(mastery);
    made.setSpread(current);
    if (prefs.get().sound) made.setSound(true);
    html.classList.add("scene-ready");
    setNote("");
  } catch (error) {
    console.error(error);
    noScene("The 3D scene could not start in this browser, so each scene is described in words instead.");
  }
}

// ------------------------------------------------------------------ the scene follows the reading
const sections = [...document.querySelectorAll<HTMLElement>("[data-spread]")];
const stageBox = byId("stage");

function reading(): number {
  // A section takes the scene once its top has passed a line a little below the top of the free reading area.
  const bottom = stageBox && getComputedStyle(stageBox).position === "sticky" && window.innerWidth < 900 ? stageBox.getBoundingClientRect().bottom : 0;
  const line = bottom + (window.innerHeight - bottom) * (bottom ? 0.35 : 0.45);
  let spread = 0;
  for (const s of sections) if (s.getBoundingClientRect().top <= line) spread = Number(s.dataset.spread);
  return spread;
}

let queued = 0;
function follow(): void {
  queued = 0;
  const spread = reading();
  if (spread === current) return;
  current = spread;
  stage?.setSpread(spread);
}
const onScroll = () => {
  if (!queued) queued = requestAnimationFrame(follow);
};
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", onScroll);
current = reading();

// First paint is text. The scene comes after it.
requestAnimationFrame(() => window.setTimeout(() => void startScene(), 0));
