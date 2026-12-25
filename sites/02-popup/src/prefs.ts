// How the page shows itself: as a scene or as text, moving or still, silent or not, full or lighter.
// Every control with a data-pref attribute stays in step with the others of its kind.
export type Pref = "text" | "motion" | "sound" | "light";
export type Prefs = Record<Pref, boolean>;

const KEY = "aftermath-popup:";
const SAVED: Pref[] = ["text", "motion", "light"];

function stored(pref: Pref): boolean | null {
  try {
    const v = localStorage.getItem(KEY + pref);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}

export interface PrefsHandle {
  get(): Prefs;
  /** `keep` false changes it for this visit only (the page's own decision, not the visitor's). */
  set(pref: Pref, on: boolean, keep?: boolean): void;
}

export function initPrefs(onChange: (prefs: Prefs, changed: Pref) => void): PrefsHandle {
  const params = new URLSearchParams(location.search);
  const system = window.matchMedia("(prefers-reduced-motion: reduce)");
  const detail = params.get("detail");
  const prefs: Prefs = {
    text: params.get("view") === "text" || (params.get("view") !== "scene" && stored("text") === true),
    motion: params.get("motion") === "reduce" || (stored("motion") ?? system.matches),
    sound: false,
    light: detail === "light" || (detail !== "full" && stored("light") === true),
  };
  const html = document.documentElement;
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("button[data-pref]")];

  const apply = () => {
    html.classList.toggle("text-view", prefs.text);
    html.classList.toggle("reduced-motion", prefs.motion);
    for (const b of buttons) {
      const pref = b.dataset.pref as Pref;
      if (pref === "text") b.textContent = prefs.text ? "Show the scene" : "Show as text";
      else b.setAttribute("aria-pressed", String(prefs[pref]));
    }
  };

  const set = (pref: Pref, on: boolean, keep = true) => {
    if (prefs[pref] === on) return;
    prefs[pref] = on;
    if (keep && SAVED.includes(pref)) {
      try {
        localStorage.setItem(KEY + pref, on ? "1" : "0");
      } catch {
        // Private windows may refuse storage. The choice still holds for this visit.
      }
    }
    apply();
    onChange({ ...prefs }, pref);
  };

  for (const b of buttons) b.addEventListener("click", () => set(b.dataset.pref as Pref, !prefs[b.dataset.pref as Pref]));
  // Follow the system setting until the visitor chooses for themselves.
  system.addEventListener("change", () => {
    if (stored("motion") === null) set("motion", system.matches, false);
  });

  apply();
  for (const id of ["site-controls", "own-controls"]) document.getElementById(id)?.removeAttribute("hidden");
  return { get: () => ({ ...prefs }), set };
}
