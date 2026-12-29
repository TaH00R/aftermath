// How the game is played on this device: key shortcuts, how much the game says unasked, and sound. Kept apart from the
// session and from the learner model, which never sees any of it.
import { create } from "zustand";

/** guided: the coach says what comes next. independent: help only when asked. open: goals and controls, nothing else unasked. */
export type Support = "guided" | "independent" | "open";
interface Kept {
  shortcuts: boolean;
  support: Support;
  sound: boolean;
  /** Percent, each on its own. */
  effects: number;
  ambience: number;
}
const KEY = "aftermath.controls.v1";
const DEFAULTS: Kept = { shortcuts: true, support: "guided", sound: false, effects: 60, ambience: 35 };

/** What was kept, with anything unreadable put back to its default. */
export function readControls(raw: string | null): Kept {
  let v: Partial<Record<keyof Kept, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed === "object" && parsed !== null) v = parsed;
  } catch {
    /* unreadable: the defaults */
  }
  const share = (x: unknown, fallback: number): number => (typeof x === "number" && x >= 0 && x <= 100 ? Math.round(x) : fallback);
  return {
    shortcuts: typeof v.shortcuts === "boolean" ? v.shortcuts : DEFAULTS.shortcuts,
    support: v.support === "guided" || v.support === "independent" || v.support === "open" ? v.support : DEFAULTS.support,
    sound: typeof v.sound === "boolean" ? v.sound : DEFAULTS.sound,
    effects: share(v.effects, DEFAULTS.effects),
    ambience: share(v.ambience, DEFAULTS.ambience),
  };
}
const stored = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export const useControls = create<Kept & { set(patch: Partial<Kept>): void }>((set, get) => ({
  ...readControls(stored()),
  set: (patch) => {
    set(patch);
    const { shortcuts, support, sound, effects, ambience } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ shortcuts, support, sound, effects, ambience } satisfies Kept));
    } catch {
      /* it still holds for this visit */
    }
  },
}));

/**
 * The game key an event stands for, or null when it belongs to something else: a field being typed in, a browser
 * shortcut, an open dialog, or a player who turned shortcuts off. Space and Enter stay with the button in focus.
 */
export function gameKey(e: KeyboardEvent): string | null {
  if (!useControls.getState().shortcuts || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null;
  if (document.querySelector("dialog[open]")) return null;
  const at = e.target instanceof Element ? e.target : null;
  if (at?.closest("select, textarea, [contenteditable=true]") || (at instanceof HTMLInputElement && !["checkbox", "button"].includes(at.type))) return null;
  if (e.key === " " && at?.closest("button, a, summary, input")) return null;
  return e.key === " " ? "space" : e.key.toLowerCase();
}

/** What each key does, for the list in Settings and in the mission. */
export const KEYS: readonly { keys: string[]; does: string }[] = [
  { keys: ["1", "2", "3"], does: "Open a tool from the bar" },
  { keys: ["Space"], does: "Run or pause" },
  { keys: ["N"], does: "Select the next thing in the scene" },
  { keys: ["W", "A", "S", "D"], does: "Move the view" },
  { keys: ["Q", "E"], does: "Turn the view" },
  { keys: ["-", "+"], does: "Move the view farther or closer" },
  { keys: ["R"], does: "Reset the view" },
  { keys: ["Esc"], does: "Close what is open" },
];
