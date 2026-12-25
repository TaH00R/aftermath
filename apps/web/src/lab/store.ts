// What the design lab is set to. Kept apart from the game's session: a design choice is not progress,
// is never evidence, and "erase everything" in the game leaves it alone.
//
// The address can set it for one visit and later ones:
//   ?design=notebook        the design shown
//   &vs=blueprint           compare with a second design (turns the split on)
//   &split=50               how much of the width shows the first design, in percent
//   &density=110&round=200&hue=40
//   &lab=open | min | off   the bar itself
import { create } from "zustand";
import { DEFAULT_DESIGN, isDesign } from "../designs/index.js";

const KEY = "aftermath.lab.v1";

export interface LabState {
  /** The design the game is drawn in. */
  a: string;
  /** The design it is compared with. */
  b: string;
  compare: boolean;
  /** Percent of the width, from the left, that shows design A. */
  split: number;
  /** Percent. Scales the space scale, never the size of a target. */
  density: number;
  /** Percent. 100 leaves each design's corners as drawn. */
  round: number;
  /** Degrees added to the hue of the accent colour. */
  hue: number;
  bar: "open" | "min" | "off";
  tune: boolean;
}

export const TUNE_DEFAULTS = { density: 100, round: 100, hue: 0 } as const;
export const RANGES = {
  split: { min: 0, max: 100, step: 1 },
  density: { min: 80, max: 125, step: 5 },
  round: { min: 0, max: 300, step: 25 },
  hue: { min: -180, max: 180, step: 5 },
} as const;

const defaults = (): LabState => ({
  a: DEFAULT_DESIGN,
  b: "notebook",
  compare: false,
  split: 50,
  ...TUNE_DEFAULTS,
  // A phone has no room for a bar of sliders: it starts as a button.
  bar: typeof matchMedia === "function" && matchMedia("(min-width: 900px)").matches ? "open" : "min",
  tune: false,
});

const within = (value: unknown, key: keyof typeof RANGES, fallback: number): number => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : NaN;
  const { min, max } = RANGES[key];
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

/** Stored state and the address, both untrusted: every field is checked and anything odd falls back to the default. */
export function readLab(stored: unknown, query: URLSearchParams): LabState {
  const d = defaults();
  const s = (typeof stored === "object" && stored !== null ? stored : {}) as Record<string, unknown>;
  const pick = (name: string, key: string): unknown => query.get(name) ?? s[key];
  const bar = pick("lab", "bar");
  const vs = query.get("vs");
  return {
    a: isDesign(pick("design", "a")) ? (pick("design", "a") as string) : d.a,
    b: isDesign(vs) ? vs : isDesign(s.b) ? s.b : d.b,
    compare: isDesign(vs) || (vs === null && s.compare === true),
    split: within(pick("split", "split"), "split", d.split),
    density: within(pick("density", "density"), "density", d.density),
    round: within(pick("round", "round"), "round", d.round),
    hue: within(pick("hue", "hue"), "hue", d.hue),
    bar: bar === "open" || bar === "min" || bar === "off" ? bar : d.bar,
    tune: s.tune === true,
  };
}

function load(): LabState {
  let stored: unknown = null;
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    /* blocked or unreadable storage: defaults */
  }
  return readLab(stored, new URLSearchParams(typeof location === "undefined" ? "" : location.search));
}

export const useLab = create<LabState & { set(patch: Partial<LabState>): void }>((set) => ({
  ...load(),
  set: (patch) => set(patch),
}));

useLab.subscribe(({ a, b, compare, split, density, round, hue, bar, tune }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ a, b, compare, split, density, round, hue, bar, tune } satisfies LabState));
  } catch {
    /* the lab still works for this visit */
  }
});
