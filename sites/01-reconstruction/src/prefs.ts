import type { SiteBus, SitePrefs } from "./contracts.js";

// Visitor choices. Stored locally only, and mirrored as attributes on <html> so the CSS can respond:
//   data-view="scene|text"   data-motion="full|reduced"
const KEY = "aftermath.site01.prefs";
let current: SitePrefs = { view: "scene", motion: "system" };
let bus: SiteBus | null = null;

function read(): SitePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SitePrefs>;
    return { view: raw.view === "text" ? "text" : "scene", motion: raw.motion === "reduced" ? "reduced" : "system" };
  } catch {
    return { view: "scene", motion: "system" }; // storage blocked or corrupt
  }
}

export const systemReducedMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True when motion must be minimised: the visitor's choice here or the system setting. */
export const reducedMotion = (): boolean => current.motion === "reduced" || systemReducedMotion();

function apply(): void {
  const root = document.documentElement;
  root.dataset.view = current.view;
  root.dataset.motion = reducedMotion() ? "reduced" : "full";
}

export function initPrefs(siteBus: SiteBus): void {
  bus = siteBus;
  current = read();
  apply();
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => {
    apply();
    bus?.emit("prefs-changed", { ...current });
  });
}

export const getPrefs = (): SitePrefs => ({ ...current });

export function setPrefs(patch: Partial<SitePrefs>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage unavailable: the choice still applies for this visit.
  }
  apply();
  bus?.emit("prefs-changed", { ...current });
}
