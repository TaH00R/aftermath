/*
 * Contrast arithmetic (WCAG 2.x relative luminance) and the list of colour pairings the kit relies
 * on. One source for three readers: contrast.test.ts holds the default and high-contrast tokens to
 * the thresholds, README.md prints the same numbers, and the gallery measures the same pairings
 * live under whatever design and modes are on.
 */

export type Rgb = readonly [red: number, green: number, blue: number];

/** "#101719" or "rgb(16, 23, 25)" as three 0 to 255 channels. null for anything else, such as a system colour or a translucent one. */
export function parseColor(text: string): Rgb | null {
  const value = text.trim().toLowerCase();
  const hex = /^#([0-9a-f]{6})$/.exec(value)?.[1];
  if (hex) {
    const n = Number.parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = /^rgb\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*\)$/.exec(value);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

const linear = (channel: number): number => {
  const s = channel / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export const luminance = ([r, g, b]: Rgb): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** The contrast ratio of two colours, from 1 (the same) to 21 (black on white). */
export function contrast(a: Rgb, b: Rgb): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** A ratio as it is written in the README and the gallery: two decimals, rounded down so it never overstates. */
export const ratioText = (ratio: number): string => `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;

export interface Pairing {
  /** Role tokens without the --k- prefix: this colour drawn on, or next to, that one. */
  fg: string;
  bg: string;
  /** text: letters and numbers. part: the edge, fill or mark of a control or a graphic, which has to be told from what is next to it. */
  kind: "text" | "part";
  /** Where the kit draws this pairing. */
  use: string;
  /** Present when the pairing is reported but not held to a threshold: says why. */
  exempt?: string;
}

/** The least ratio each kind is held to: WCAG 2.2 AA numbers by default, and the kit's own stricter ones in high contrast. */
export const THRESHOLDS = {
  normal: { text: 4.5, part: 3 },
  high: { text: 7, part: 4.5 },
} as const;

const on = (fg: string, bgs: string[], kind: Pairing["kind"], use: string, exempt?: string): Pairing[] => bgs.map((bg) => ({ fg, bg, kind, use, ...(exempt ? { exempt } : {}) }));

const PAGE = ["surface-ground", "surface-plate"];
const SURFACES = ["surface-ground", "surface-plate", "surface-raised"];

/** Every pairing of two role colours that a kit component puts together. */
export const PAIRINGS: readonly Pairing[] = [
  ...on("text", ["surface-well", ...SURFACES, "surface-hover"], "text", "Body text, labels, typed text, readings, button labels"),
  ...on("text-muted", ["surface-well", ...SURFACES], "text", "Hints, descriptions, units, the numbers at the ends of a scale"),
  ...on("link", PAGE, "text", "A link in running text"),
  ...on("danger-text", SURFACES, "text", "A field's problem in words; the label of a danger button"),
  ...on("status-warning", PAGE, "text", "The word Caution on a callout"),
  ...on("model-text", PAGE, "text", "The words Model note on a callout"),
  ...on("status-ok", PAGE, "text", "The words Met exactly on a target meter"),
  ...on("accent-ink", ["accent", "accent-hover"], "text", "The label of a primary button; the number in the current step; the check, dot or slide in a chosen mark"),
  ...on("danger-ink", ["danger"], "text", "The label of a danger button under the pointer"),
  ...on("text-disabled", PAGE, "text", "The label of a control that is not in service", "A control that is not in service is outside the contrast rule; its dashed edge says so as well"),

  ...on("edge", ["surface-well", ...SURFACES], "part", "The edge of a field, a button, a mark or a track; the ticks of a scale; the slide of a switch that is off"),
  ...on("accent", SURFACES, "part", "A chosen mark, the frame of a chosen row, the bar under the open tab, a primary button"),
  ...on("danger", SURFACES, "part", "The edge of a danger button"),
  ...on("danger-text", ["surface-well"], "part", "The doubled edge of a field with a problem"),
  ...on("fill", ["surface-well"], "part", "The filled part of a meter or a slider, against its track"),
  ...on("fill-met", ["surface-well"], "part", "The filled part of a meter that meets its target"),
  ...on("model", ["surface-well", ...PAGE], "part", "The filled part of a probability bar; the outline of a model note"),
  ...on("status-ok", SURFACES, "part", "The circle of an OK status; a finished step's tick"),
  ...on("status-warning", SURFACES, "part", "The diamond of a warning status; the outline of a caution"),
  ...on("status-critical", SURFACES, "part", "The triangle of a critical status; the outline of an error state"),
  ...on("status-inactive", SURFACES, "part", "The dashed circle of an inactive status"),
  ...on("focus", ["surface-well", ...SURFACES, "surface-hover"], "part", "The focus ring against what is around it"),
  ...on("surface-ground", ["fill", "fill-met"], "part", "The hairline in the ground colour around the target marker and the slider's block, against a filled track"),
  ...on("focus", ["accent"], "part", "The focus ring around a primary button", "A band of the ground colour separates the ring from the button, so it does not depend on this pairing"),
  ...on("line", PAGE, "part", "A rule between rows, sections and panels", "A rule only groups. Nothing is found or understood by it alone"),
];

export interface Measured extends Pairing {
  /** null when one of the two colours could not be read as an opaque colour. */
  ratio: number | null;
  /** The least ratio this pairing is held to, or null when it is exempt. */
  needs: number | null;
  ok: boolean;
}

/** Measures every pairing with the colours `read` returns for each role token. */
export function measure(read: (token: string) => Rgb | null, mode: keyof typeof THRESHOLDS = "normal"): Measured[] {
  return PAIRINGS.map((pairing) => {
    const [fg, bg] = [read(pairing.fg), read(pairing.bg)];
    const ratio = fg && bg ? contrast(fg, bg) : null;
    const needs = pairing.exempt ? null : THRESHOLDS[mode][pairing.kind];
    return { ...pairing, ratio, needs, ok: needs === null || (ratio !== null && ratio >= needs) };
  });
}
