import type { SiteBus, SitePrefs } from "./contracts.js";

// Visitor preferences. Stored locally only; reflected as attributes on <html> so CSS can respond:
//   data-view="world|text"  data-contrast="standard|high"  data-motion="full|reduced"  style="--text-scale: 1.25"
const KEY = "aftermath.site.prefs.v1";
export const DEFAULT_PREFS: SitePrefs = { view: "world", contrast: "standard", motion: "system", textScale: 1 };

let current: SitePrefs = { ...DEFAULT_PREFS };
let bus: SiteBus | null = null;

function read(): SitePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SitePrefs>;
    return {
      view: raw.view === "text" ? "text" : "world",
      contrast: raw.contrast === "high" ? "high" : "standard",
      motion: raw.motion === "reduced" ? "reduced" : "system",
      textScale: raw.textScale === 1.25 || raw.textScale === 1.5 ? raw.textScale : 1,
    };
  } catch {
    return { ...DEFAULT_PREFS }; // storage blocked or corrupt: fall back to defaults
  }
}

const systemReducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True when motion must be minimised: the visitor's setting or the system preference. */
export const reducedMotion = (): boolean => current.motion === "reduced" || systemReducedMotion();

function apply(): void {
  const root = document.documentElement;
  root.dataset.view = current.view;
  root.dataset.contrast = current.contrast;
  root.dataset.motion = reducedMotion() ? "reduced" : "full";
  root.style.setProperty("--text-scale", String(current.textScale));
}

export function initPrefs(siteBus: SiteBus): SitePrefs {
  bus = siteBus;
  current = read();
  apply();
  if (typeof matchMedia === "function") {
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => {
      apply();
      bus?.emit("prefs-changed", { ...current });
    });
  }
  return { ...current };
}

export const getPrefs = (): SitePrefs => ({ ...current });

export function setPrefs(patch: Partial<SitePrefs>): SitePrefs {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage unavailable: the setting still applies for this visit.
  }
  apply();
  bus?.emit("prefs-changed", { ...current });
  return { ...current };
}

export function resetPrefs(): SitePrefs {
  return setPrefs({ ...DEFAULT_PREFS });
}
