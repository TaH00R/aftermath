// Types for the vendored glyph3d engine. Written for this site: the engine itself is plain
// JavaScript and is kept exactly as it was copied. Only the parts this site uses are declared.

/** A shape in the engine's library: a signed distance function in GLSL plus its framing. */
export interface ShapeDef {
  words: string[];
  /** GLSL body of `float SD(vec3 p)`. */
  sd: string;
  /** GLSL body returning 0..1 surface brightness at `p`. */
  albedo?: string;
  /** Radius of the sphere that holds the whole shape. */
  bound: number;
  /** Half width and half height the camera frames. */
  extent?: [number, number];
  /** Azimuth and elevation in degrees. */
  view: [number, number];
  tilt?: number;
  motion?: "spin" | "sway" | "still";
  swing?: number;
}

/** Draws one sign, white, into a unit box (0..1, y down). */
export type SignDraw = (c: CanvasRenderingContext2D) => void;

/** A named set of signs, ordered faint to dense. Without `cycle` or `random` the engine picks a sign by brightness alone. */
export interface GlyphSet {
  glyphs: SignDraw[];
  random?: boolean;
  turn?: boolean;
  cycle?: number[];
}

export interface GlyphOptions {
  shape: string;
  formula: string;
  /** A key of GLYPH_SETS, or "shuffle" (a recipe) or "letters". */
  signs: string;
  letters: string;
  recipe: string;
  grid: "hex" | "square" | "brick" | "diamond" | "triangle" | "radial" | "scatter";
  cell: number;
  palette: string;
  colors: string;
  ground: string;
  glow: number;
  spin: number;
  bright: number;
  levels: number;
  variation: number;
  zoom: number;
  hover: boolean;
  intro: boolean;
  seed: number;
}

export interface GlyphFigure {
  /** Returns false when a new shape did not compile; the old one stays. */
  set(patch: Partial<GlyphOptions>): boolean;
  replay(): void;
  /** Draw one frame now. */
  render(): void;
  destroy(): void;
  onError: ((err: unknown) => void) | null;
}

export const SHAPES: Record<string, ShapeDef>;
export const GLYPH_SETS: Record<string, GlyphSet | null>;
export const PALETTES: Record<string, { bg: string; stops: string[]; ink?: boolean; byGlyph?: string[] }>;
/** Throws when WebGL2 is not available. */
export function mount(canvas: HTMLCanvasElement, options?: Partial<GlyphOptions>): GlyphFigure;
