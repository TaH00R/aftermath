// The few materials both scenes share. Everything is matte except water, so water is the one surface that catches light.
import * as THREE from "three";
import { TONE } from "./palette.js";

export const MAT = {
  /** Merged, vertex-coloured structures and terrain. */
  matte: new THREE.MeshLambertMaterial({ vertexColors: true }),
  /** Instanced boxes and lumps, coloured per instance. */
  tint: new THREE.MeshLambertMaterial(),
  water: new THREE.MeshStandardMaterial({ color: TONE.water, roughness: 0.32, metalness: 0, emissive: TONE.waterDeep, emissiveIntensity: 0.4 }),
  /** Survey marks and selection brackets: lit, but never lost in shadow. */
  mark: new THREE.MeshLambertMaterial({ color: TONE.mark, emissive: TONE.mark, emissiveIntensity: 0.35 }),
  /** Lamps: unlit, so they read as light sources without costing a light. */
  glow: new THREE.MeshBasicMaterial({ color: TONE.lamp }),
  /** Mist over a dormant district: faint, and never written to the depth buffer. */
  mist: new THREE.MeshBasicMaterial({ color: TONE.mist, transparent: true, opacity: 0.34, depthWrite: false }),
};
