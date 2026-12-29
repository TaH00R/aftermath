// The few materials both scenes share. Surfaces are physically based and take their texture from their colour
// (surfaces.ts); water is smooth, so it is the surface that mirrors the sky.
import * as THREE from "three";
import { TONE } from "./palette.js";
import { surfaced, terrainMaterial, waterMaterial } from "./surfaces.js";

export const MAT = {
  /** Merged, vertex-coloured structures. */
  matte: surfaced({ vertexColors: true, roughness: 0.9, metalness: 0 }),
  /** Instanced boxes and lumps, coloured per instance. */
  tint: surfaced({ roughness: 0.86, metalness: 0 }),
  /** Crops: leaf texture whatever their colour, which shows how well they grow. */
  leaf: surfaced({ vertexColors: true, roughness: 0.8, metalness: 0 }, "foliage", 0.3, 0.25),
  /** Trees, shrubs and rocks from the Blender kit, by part: bark, leaf, rock (kit.ts). */
  kit: [
    surfaced({ vertexColors: true, roughness: 0.95, metalness: 0 }, "bark", 0.5),
    surfaced({ vertexColors: true, roughness: 0.85, metalness: 0 }, "foliage", 0.45, 0.4),
    surfaced({ vertexColors: true, roughness: 0.9, metalness: 0 }, "rock", 0.5),
  ],
  /** The ground around a site: grass, dirt, gravel and rock, blended by the land colour. */
  land: terrainMaterial(),
  water: waterMaterial(),
  /** Grass, ferns and flowers: thin, seen from both sides, and lit like the ground they grow from. */
  cover: (() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    // The back of a blade keeps the upward normal; flipped, it would be lit from below and turn black.
    m.onBeforeCompile = (s) => void (s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n\tnormal = normalize(vNormal);"));
    return m;
  })(),
  /** Survey marks and selection brackets: lit, but never lost in shadow. */
  mark: new THREE.MeshLambertMaterial({ color: TONE.mark, emissive: TONE.mark, emissiveIntensity: 0.35 }),
  /** Lamps: unlit and brighter than white, so they glow through the bloom without costing a light. */
  glow: new THREE.MeshBasicMaterial({ color: TONE.lamp.clone().multiplyScalar(2) }),
  /** Mist over a dormant district: faint, and never written to the depth buffer. */
  mist: new THREE.MeshBasicMaterial({ color: TONE.mist, transparent: true, opacity: 0.34, depthWrite: false }),
};
