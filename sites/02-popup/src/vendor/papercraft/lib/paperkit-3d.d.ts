// Types for the parts of paperkit-3d.js this site uses. The kit itself is unmodified.
import type * as THREE from "three";
import type { Outline, Paint } from "./paperkit-2d.js";
import type { FlapSpring, Spring } from "./paper-motion.js";

export { Spring, FlapSpring } from "./paper-motion.js";
export { rng } from "./paperkit-2d.js";

export interface PaperTextures { sheet: HTMLCanvasElement; map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; unitsPerTile: number }

export function paperTextures(renderer: THREE.WebGLRenderer, opts?: {
  color?: string; seed?: number; size?: number; unitsPerTile?: number; normalStrength?: number; fibres?: number; mottle?: number;
}): PaperTextures;

export const PAPER_LIGHT: {
  wrap: { value: number };
  leak: { value: THREE.Color };
  trans: { value: number };
  transTint: { value: THREE.Color };
};

export function paperMaterial(opts?: {
  color?: THREE.ColorRepresentation; map?: THREE.Texture | null; normalMap?: THREE.Texture | null; normalScale?: number;
  side?: THREE.Side; emissive?: THREE.ColorRepresentation | null; emissiveIntensity?: number; vertexColors?: boolean; alphaTest?: number;
}): THREE.MeshLambertMaterial;

export function cloneMaterial(m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial;

export interface CardOpts {
  paint?: Paint | null;
  paper?: PaperTextures;
  thickness?: number;
  edgeWidth?: number;
  edgeColor?: string;
  contact?: { amount: number; height: number; color?: string } | null;
  pxPerUnit?: number;
  seed?: number;
  back?: "kraft" | "mirror" | Paint | false;
  tone?: number;
  geomPts?: Outline | null;
  materials?: THREE.Material[] | null;
  folds?: ("bottom" | "top" | "left" | "right")[] | ((x0: number, y0: number, x1: number, y1: number) => boolean);
  rimLight?: [number, number];
  effects?: number;
  holes?: Outline[] | null;
}

export type CardMesh = THREE.Mesh<THREE.ExtrudeGeometry, THREE.Material[]>;

/** A cut card standing in the XY plane, facing +Z, fold line on y = 0. */
export function makeCard(pts: Outline, opts: CardOpts): CardMesh;

export interface Hinge {
  group: THREE.Group;
  pivot: THREE.Group;
  spring: FlapSpring | Spring;
  delay: number;
  open: number;
  pending: boolean;
  sway: number;
  onStart: ((h: Hinge) => void) | null;
  set(open: number, delay?: number): void;
  reset(p?: number): void;
  update(dt: number): number;
  readonly p: number;
}

export function hinge(child: THREE.Object3D, opts?: {
  at?: THREE.Vector3; yaw?: number; open?: number; size?: number; flat?: number; rest?: number; delay?: number; spring?: FlapSpring | Spring | null;
}): Hinge;

export function enableSoftShadows(light: THREE.DirectionalLight, opts?: {
  softness?: number; maxPenumbra?: number; minPenumbra?: number; sheet?: number; blockerSamples?: number; filterSamples?: number;
}): boolean;

export interface PaperLights { key: THREE.DirectionalLight; fill: THREE.DirectionalLight; sky: THREE.HemisphereLight }

export function paperLights(scene: THREE.Scene, opts?: {
  key?: string; keyIntensity?: number; keyDir?: [number, number, number]; fill?: string; fillIntensity?: number; fillDir?: [number, number, number];
  sky?: string; ground?: string; skyIntensity?: number; target?: THREE.Vector3; shadowExtent?: number; mapSize?: number; distance?: number;
}): PaperLights;

export interface LensOptions {
  focusBand: number; ramp: number; maxBlur: number; nearGain: number; farGain: number; depthWeight: number; taps: number; highlightBoost: number;
  falloff: number; falloffTint: number;
  edgeLine: number; edgeLineColor: string; edgeLinePx: number;
  ao: number; aoRadius: number; aoBias: number; aoTint: string;
  exposure: number; tint: [number, number, number]; saturation: number; contrast: number; greenDesat: number; shadowTint: string; shadowLift: number;
  haze: string; hazeStart: number; hazeEnd: number; hazeAmount: number;
  vignette: number; vignetteColor: string; grain: number; grainSize: number; chroma: number; sharpen: number;
}

export const LENS_DEFAULTS: LensOptions;

export class PaperPost {
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, opts?: Partial<LensOptions>);
  o: LensOptions;
  focus: THREE.Vector3;
  rtScene: THREE.WebGLRenderTarget;
  bandScale?: number;
  magnify?: number;
  view: number;
  apply(): void;
  setSize(w: number, h: number): void;
  render(time?: number): void;
  dispose(): void;
}
