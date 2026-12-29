import { Color } from "three";

/** The DESIGN.md palette. Every colour in the scenes is one of these or a mix of two of them. */
export const HEX = {
  obsidian: "#101719",
  ruins: "#25322F",
  moss: "#607C6B",
  recovery: "#A8D5BA",
  warning: "#D8A65D",
  critical: "#CB6262",
  scientific: "#739FBD",
  text: "#E0ECE7",
  grass: "#6B9A45",
  /* The name plates wear the interface's colours (tokens.css). */
  gold: "#FFC84A",
  night: "#10212D",
  nightEdge: "#5F8092",
} as const;

export const mix = (a: Color, b: Color, t: number): Color => a.clone().lerp(b, t);

export const P = {
  obsidian: new Color(HEX.obsidian),
  ruins: new Color(HEX.ruins),
  moss: new Color(HEX.moss),
  recovery: new Color(HEX.recovery),
  warning: new Color(HEX.warning),
  critical: new Color(HEX.critical),
  scientific: new Color(HEX.scientific),
  text: new Color(HEX.text),
  grass: new Color(HEX.grass),
};

const soil = mix(P.ruins, P.warning, 0.4);
const ground = mix(mix(mix(P.ruins, P.warning, 0.22), P.moss, 0.35), P.grass, 0.6);

/** Material tones, each a named mix of two palette colours. */
export const TONE = {
  concrete: mix(P.ruins, P.text, 0.52),
  concreteLight: mix(P.ruins, P.text, 0.72),
  concreteDark: mix(P.ruins, P.text, 0.28),
  /** Recesses: gauge slots, drains, the inside of dark things. */
  pit: mix(P.obsidian, P.ruins, 0.5),
  rock: mix(P.ruins, P.text, 0.26),
  /** Open land: grass over olive earth. Moss and dry patches are mixes of it, so the land never breaks into two colours. */
  ground,
  groundDry: mix(ground, P.warning, 0.2),
  mossy: mix(ground, P.moss, 0.62),
  earthDark: mix(P.obsidian, P.warning, 0.14),
  gravel: mix(soil, P.text, 0.3),
  soil,
  soilPale: mix(soil, P.text, 0.6),
  soilDamp: mix(soil, P.obsidian, 0.45),
  compost: mix(P.obsidian, P.warning, 0.2),
  crack: mix(soil, P.obsidian, 0.7),
  stone: mix(P.ruins, P.text, 0.8),
  rust: mix(P.critical, P.ruins, 0.5),
  timber: mix(P.warning, P.ruins, 0.55),
  bark: mix(mix(P.warning, P.ruins, 0.55), P.obsidian, 0.45),
  /** Fired clay roof tiles: more orange than rust, so they wear the tile texture. */
  tile: mix(mix(P.critical, P.warning, 0.35), P.ruins, 0.3),
  straw: mix(P.warning, P.moss, 0.45),
  moss: P.moss,
  leaf: mix(mix(P.moss, P.recovery, 0.6), P.grass, 0.45),
  leafLight: mix(P.recovery, P.grass, 0.35),
  sprout: mix(P.recovery, P.warning, 0.3),
  water: P.scientific,
  waterDeep: mix(P.scientific, P.obsidian, 0.5),
  panel: mix(P.scientific, P.obsidian, 0.55),
  mark: P.text,
  lamp: mix(P.warning, P.text, 0.25),
  fog: mix(P.obsidian, P.scientific, 0.3),
  /** Daylight haze far off: pale sky with a little dust in it. */
  haze: mix(mix(P.scientific, P.text, 0.5), P.warning, 0.14),
  /** The cool light of a night sky. */
  moon: mix(P.scientific, P.text, 0.5),
  mist: mix(P.obsidian, P.text, 0.3),
  sky: mix(P.scientific, P.text, 0.35),
  /** Light that comes back up from the ground, onto faces turned away from the sky. */
  bounce: mix(P.ruins, P.moss, 0.5),
  sun: mix(P.warning, P.text, 0.55),
};
