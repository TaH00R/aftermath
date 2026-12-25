// Boot order: the page is readable HTML first, then the three instruments, then the figure engine.
// Nothing the page says depends on the engine: it draws what the instruments have already put in words.
import "./styles/site.css";
import { need } from "./dom.js";
import { signField } from "./effects/field.js";
import { createWindow } from "./figure/window.js";
import { diagnosisInstrument } from "./instruments/diagnosis.js";
import { harvestInstrument } from "./instruments/harvest.js";
import { masteryInstrument } from "./instruments/mastery.js";
import { builtScene, cityScene, waysScene } from "./scenes.js";
import { SIGN_FACE, SIGNS } from "./signs.js";

const root = document.documentElement;

// One polite live region for the whole page. It is cleared first, so the same sentence is read twice when it happens twice.
const live = need<HTMLElement>("#live");
function say(text: string): void {
  live.textContent = "";
  requestAnimationFrame(() => (live.textContent = text));
}

// ------------------------------------------------ the figure window and its two switches

const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-action="view"]')];
const motionButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-action="motion"]')];
let view: "scene" | "text" = "scene";

function setView(next: "scene" | "text"): void {
  view = next;
  figures.setView(next);
  for (const button of viewButtons) button.textContent = next === "scene" ? "Show as text" : "Show the scene";
}

/** No WebGL2, a refused shader or a lost context: the written view takes over and the page says why. */
function figuresUnavailable(): void {
  setView("text");
  for (const button of viewButtons) button.disabled = true;
  need<HTMLElement>("[data-nofigure]").hidden = false;
}

const figures = createWindow(figuresUnavailable);

for (const button of viewButtons)
  button.addEventListener("click", () => {
    setView(view === "scene" ? "text" : "scene");
    say(view === "text" ? "Every figure is now shown as text." : "The figures are shown as a scene.");
  });

const system = window.matchMedia("(prefers-reduced-motion: reduce)");
let asked = false;
function applyMotion(): void {
  const reduced = asked || system.matches;
  root.dataset.motion = reduced ? "reduced" : "full";
  figures.hold(reduced);
  for (const button of motionButtons) {
    button.setAttribute("aria-pressed", String(reduced));
    // The system setting wins: the engine honours it whatever this page says, so the switch says so and locks.
    button.disabled = system.matches;
    button.textContent = system.matches ? "Reduce motion, set by your system" : "Reduce motion";
  }
}
for (const button of motionButtons)
  button.addEventListener("click", () => {
    asked = !asked;
    applyMotion();
    say(asked ? "Motion is reduced. The figures hold still." : "Motion is on.");
  });
system.addEventListener("change", applyMotion);
applyMotion();

// ------------------------------------------------ what each chapter's figure shows

const city = cityScene();
figures.publish("top", city);
figures.publish("city", city);
figures.publish("ways", waysScene());
figures.publish("built", builtScene());

const diagnosis = diagnosisInstrument(need("#diagnosis"), need("#next-step"), { scene: (scene) => figures.publish("why", scene), say });
harvestInstrument(need("#harvest-instrument"), { scene: (scene) => figures.publish("harvest", scene), say, observed: diagnosis.offer });
masteryInstrument(need("#mastery"), { scene: (scene) => figures.publish("shown", scene), say });

signField(need<HTMLCanvasElement>("[data-field]"));

// ------------------------------------------------ the engine, last

// The figure's signs are typeset in the instrument face, so that face has to be ready before the first frame.
const face = document.fonts.load(`600 92px ${SIGN_FACE}`, SIGNS.join("")).catch(() => []);
Promise.all([import("./figure/stage.js"), face])
  .then(([stage]) => figures.attach(stage.createStage))
  .catch((err: unknown) => {
    console.warn("[signal] the figure engine did not load:", err);
    figuresUnavailable();
  });
