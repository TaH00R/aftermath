import type { AccessibilityPrefs } from "@aftermath/contracts";

/**
 * Puts the learner's accommodations on the root element, where src/styles/modes.css reads them.
 * Every attribute is written every time, so the element always shows the whole state:
 *
 *   data-contrast      high | normal
 *   data-focus         enhanced | normal
 *   data-motion        reduced | full        (the system's reduced-motion setting is honoured as well)
 *   data-patient       on | off
 *   data-text-scale    1 | 1.25 | 1.5 | 2
 *   data-line-spacing  normal | relaxed | loose
 *   data-font          default | readable | mono
 *
 * `renderer`, `captions` and `readAloud` are not visual modes of the kit and are left to the screens.
 */
export function applyPrefs(prefs: AccessibilityPrefs, root: HTMLElement = document.documentElement): void {
  const data = root.dataset;
  data.contrast = prefs.highContrast ? "high" : "normal";
  data.focus = prefs.enhancedFocus ? "enhanced" : "normal";
  data.motion = prefs.reducedMotion ? "reduced" : "full";
  data.patient = prefs.patient ? "on" : "off";
  data.textScale = String(prefs.textScale);
  data.lineSpacing = prefs.lineSpacing;
  data.font = prefs.font;
}
