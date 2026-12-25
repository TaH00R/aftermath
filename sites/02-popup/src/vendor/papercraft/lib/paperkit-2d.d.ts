// Types for the parts of paperkit-2d.js this site uses. The kit itself is unmodified.
export type Pt = [number, number];
export type Outline = Pt[];
export type Rand = () => number;

export interface Box { x0: number; y0: number; x1: number; y1: number; w: number; h: number }

export interface LayerOpts {
  shadow?: number; lip?: number; shade?: number; rim?: number; felt?: number; depth?: number; alpha?: number;
  light?: [number, number]; shadowColor?: string; lipColor?: string; shadeColor?: string; rimColor?: string;
}

export type MarkKind = "leaf" | "dab" | "dot" | "tick" | "scallop" | "scale" | "wave" | "hatch" | "brick" | "panel" | "rivet" | "stripe" | "window";

export interface MarkOpts {
  color?: string; alpha?: number; size?: number; units?: boolean; density?: number; angle?: number;
  region?: { x0: number; y0: number; x1: number; y1: number }; width?: number; light?: string; lit?: number; dark?: string | null;
}

export interface TextOpts extends LayerOpts {
  size?: number; font?: string; weight?: number | string; italic?: boolean; color?: string;
  align?: CanvasTextAlign; baseline?: CanvasTextBaseline; dir?: "auto" | "ltr" | "rtl"; maxWidth?: number | null; layer?: boolean;
}

/** The painter a print function receives. Shape units, y up, fold line on y = 0. */
export interface Painter {
  g: CanvasRenderingContext2D;
  r: Rand;
  box: Box;
  px: number;
  ppu: number;
  pts: Outline;
  U: number;
  clip(): void;
  unclip(): void;
  fill(color: string): void;
  gradient(c0: string, c1: string, angle?: number): void;
  innerShade(color: string, opts?: { dx?: number; dy?: number; blurPx?: number; alpha?: number }): void;
  marks(kind: MarkKind, opts?: MarkOpts): void;
  draw(fn: (g: CanvasRenderingContext2D, P: Painter) => void): void;
  text(value: string | number, x: number, y: number, opts?: TextOpts): void;
  layer(shape: Path2D | Outline | ((g: CanvasRenderingContext2D, P: Painter) => void), color?: string, opts?: LayerOpts): void;
  parts(fn: (g: CanvasRenderingContext2D, ink: (color: string, how?: "print") => string) => void, opts?: LayerOpts): void;
  felt(amount?: number): void;
  rim(opts?: { width?: number; color?: string; dark?: string; light?: [number, number]; alpha?: number; skip?: ((x0: number, y0: number, x1: number, y1: number) => boolean) | null }): void;
  outline(color: string): void;
}

export type Paint = (P: Painter) => void;

export interface Print { canvas: HTMLCanvasElement; box: Box; pxPerUnit: number; mean: string; glow: HTMLCanvasElement | null }

export function rng(seed?: number): Rand;
export function toRGB(hex: string): [number, number, number];
export function mix(a: string, b: string, t: number): string;
export function shade(c: string, k: number): string;
export function rgba(c: string, a: number): string;
export function bbox(pts: Outline): Box;
export function roughen(pts: Outline, r: Rand, opts?: { amp?: number | null; step?: number | null; period?: number; tear?: number; keepBase?: boolean }): Outline;
export function tracePath(g: CanvasRenderingContext2D, pts: Outline): void;
export function paperSheet(opts?: { size?: number; color?: string; seed?: number; fibres?: number; mottle?: number; grain?: number; tooth?: number }): HTMLCanvasElement;
export function printCard(pts: Outline, opts?: {
  pxPerUnit?: number; scale?: number; sheet?: HTMLCanvasElement | null; seed?: number; paint?: Paint | null; maxPx?: number;
  bleed?: string | null; tooth?: number; effects?: number; holes?: Outline[] | null;
}): Print;
export function drawnPiece(
  draw: (g: CanvasRenderingContext2D, ink: (color: string, how?: "print") => string) => void,
  opts?: { w?: number; h?: number; res?: number; simplify?: number; finish?: boolean; layered?: boolean; layer?: LayerOpts; name?: string },
): [Outline, Paint];
export function fillLeaf(g: CanvasRenderingContext2D, x: number, y: number, L: number, a: number, wf?: number): void;
export function fillLimb(g: CanvasRenderingContext2D, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number, n?: number): void;

export const shape: {
  rect(w: number, h: number): Outline;
  roundedRect(w: number, h: number, r?: number, segs?: number): Outline;
  mound(r: Rand, opts?: { w?: number; h?: number; lobes?: number; depth?: number; n?: number }): Outline;
  radial(r: Rand, opts?: { cx?: number; cy?: number; rx?: number; ry?: number; lobes?: number; depth?: number; spiky?: boolean; wobble?: number; n?: number; stalk?: { w: number; base: number } | null }): Outline;
  hill(r: Rand, opts?: { w?: number; h?: number; bumps?: number; n?: number }): Outline;
  waves(r: Rand, opts?: { w?: number; h?: number; crests?: number; n?: number }): Outline;
  ngon(n?: number, r?: number, opts?: { phase?: number }): Outline;
};
