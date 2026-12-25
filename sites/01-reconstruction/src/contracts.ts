// Shared types for the site's parts: the scene (world), the scroll link (motion), the page (ui) and the instruments.
import type { HarvestDemoResult } from "@aftermath/showcase";

/**
 * Chapters in document order, one per <section class="chapter"> and one camera view each.
 * `recovery` is how restored the valley is drawn while that chapter is in view (0 ruined, 1 restored).
 */
export const CHAPTERS = [
  { id: "opening", recovery: 0 },
  { id: "harvest", recovery: 0.12 },
  { id: "why", recovery: 0.3 },
  { id: "shown", recovery: 0.45 },
  { id: "ways", recovery: 0.6 },
  { id: "city", recovery: 0.85 },
  { id: "built", recovery: 1 },
] as const;

/** What one field shows in the scene. Litres, kg and units are the engine's; `reach` and `growth` are 0..1. */
export interface FieldShown {
  /** How far down its channel the water has come. */
  reach: number;
  /** Litres in the channel. */
  water: number;
  /** Crop height as a share of full height: the engine's harvest over potential. */
  growth: number;
  /** Litres spilling past the field. */
  runoff: number;
  /** Compost units on the field. */
  compost: number;
}

/**
 * Everything the scene draws from. A plain mutable object: the motion layer writes it, the world reads it
 * when asked to render. Nothing else drives the scene.
 */
export interface SceneState {
  /** Fractional chapter position: 0 is the first view, 1 the second, and so on. */
  chapter: number;
  recovery: number;
  /** Where the subject sits across the viewport, as a fraction from the centre (-0.5 left edge, 0.5 right edge). */
  ox: number;
  /** Terrace A, Terrace B, Lowland C. */
  fields: FieldShown[];
  /** Reservoir fill, 0..1. */
  reservoir: number;
  /** The visitor's last run, or null while the fields follow the page. */
  result: HarvestDemoResult | null;
}

export interface World {
  readonly state: SceneState;
  /** Ask for one render after the state changed. Cheap, safe to call every frame. */
  invalidate(): void;
  start(): void;
  stop(): void;
}

export interface SitePrefs {
  /** "text" replaces the 3D scene with written descriptions. */
  view: "scene" | "text";
  /** "system" follows prefers-reduced-motion. */
  motion: "system" | "reduced";
}

export interface SiteEvents {
  "harvest-result": HarvestDemoResult;
  "harvest-reset": null;
  "prefs-changed": SitePrefs;
}

export interface SiteBus {
  on<K extends keyof SiteEvents>(type: K, fn: (detail: SiteEvents[K]) => void): () => void;
  emit<K extends keyof SiteEvents>(type: K, detail: SiteEvents[K]): void;
}
