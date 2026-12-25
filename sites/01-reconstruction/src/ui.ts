// Page chrome: the two display switches, the written scene descriptions, and the notes that explain a fallback.
import type { SiteBus } from "./contracts.js";
import { h } from "./dom.js";
import { getPrefs, reducedMotion, setPrefs, systemReducedMotion } from "./prefs.js";

export function initUi(bus: SiteBus, describe: (chapter: number) => string): { sync(): void } {
  const root = document.documentElement;
  const all = <T extends HTMLElement>(selector: string): T[] => [...document.querySelectorAll<T>(selector)];
  const viewButtons = all<HTMLButtonElement>('[data-action="view"]');
  const motionButtons = all<HTMLButtonElement>('[data-action="motion"]');
  const webglNote = document.querySelector<HTMLElement>("#webgl-note");
  const systemNote = document.querySelector<HTMLElement>("#motion-system-note");

  function notes(): void {
    for (const note of all(".scene-note")) note.replaceChildren(h("strong", {}, "The scene here. "), describe(Number(note.dataset.scene)));
  }

  function sync(): void {
    const unavailable = root.dataset.world === "unavailable";
    const text = unavailable || getPrefs().view === "text";
    for (const button of viewButtons) {
      button.textContent = text ? "Show the scene" : "Show as text";
      button.disabled = unavailable;
      if (unavailable) button.setAttribute("aria-describedby", "webgl-note");
    }
    for (const button of motionButtons) {
      button.setAttribute("aria-pressed", String(reducedMotion()));
      button.disabled = systemReducedMotion();
    }
    if (webglNote) webglNote.hidden = !unavailable;
    if (systemNote) systemNote.hidden = !systemReducedMotion();
  }

  for (const button of viewButtons) button.addEventListener("click", () => setPrefs({ view: getPrefs().view === "text" ? "scene" : "text" }));
  for (const button of motionButtons) button.addEventListener("click", () => setPrefs({ motion: getPrefs().motion === "reduced" ? "system" : "reduced" }));
  bus.on("prefs-changed", sync);
  bus.on("harvest-result", notes);
  bus.on("harvest-reset", notes);
  notes();
  sync();
  return { sync };
}
