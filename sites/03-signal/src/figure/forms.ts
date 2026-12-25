// The forms the figure takes, one per chapter. Each is GLSL text for the engine's shape library,
// built only from its documented helpers (sdBox, sdSphere). Everything is made of a few large boxes:
// at fifty signs across, small parts and thin lines do not survive.
// One rule runs through all of them: bright, dense signs are what is there now, and faint signs are
// what is not there yet.
import type { Form } from "./stage.js";

type V3 = readonly [number, number, number];
const g = (n: number): string => n.toFixed(3); // GLSL float literal
const v3 = (v: V3): string => `vec3(${v.map(g).join(", ")})`;

/** Surface brightness. The engine turns brightness into signs, so these three are the whole vocabulary. */
const SOLID = 1; // there now
const GHOST = 0.22; // not there yet
const GROUND = 0.08; // what things stand on

/**
 * Collects boxes into one distance function. Forms are written with y = 0 at their base;
 * `lift` is the height that should sit at the middle of the window.
 */
function build(lift: number): { box(centre: V3, half: V3): void; raw(glsl: string, centre: V3, half: V3): void; sd(): string; bound(): number; albedo(body: string): string } {
  const lines: string[] = [];
  let reach = 0;
  const note = (c: V3, h: V3): void => {
    reach = Math.max(reach, Math.hypot(Math.abs(c[0]) + h[0], Math.abs(c[1] - lift) + h[1], Math.abs(c[2]) + h[2]));
  };
  return {
    box(centre, half) {
      note(centre, half);
      lines.push(`d = min(d, sdBox(p - ${v3(centre)}, ${v3(half)}));`);
    },
    /** GLSL that lowers `d` itself, with the box it stays inside. */
    raw(glsl, centre, half) {
      note(centre, half);
      lines.push(glsl);
    },
    sd: () => [`p.y += ${g(lift)};`, "float d = 1e9;", ...lines, "return d;"].join("\n"),
    bound: () => reach + 0.06,
    albedo: (body) => `p.y += ${g(lift)};\n${body}`,
  };
}

/** A box given by its base centre and its height, which is how the forms below think. */
const onBase = (x: number, z: number, base: number, height: number, halfX: number, halfZ: number): [V3, V3] => [
  [x, base + height / 2, z],
  [halfX, height / 2, halfZ],
];

// ------------------------------------------------------------------ the city

/**
 * Four districts on one slab, seen from a corner. `built[i]` sets district i in bright, dense signs;
 * the others are faint. Order: Fields at the front, Foundry on the right, Exchange on the left, Nexus at the back.
 */
export function cityForm(built: readonly [boolean, boolean, boolean, boolean]): Form {
  const b = build(0.78);
  b.box([0, -0.06, 0], [1.5, 0.06, 1.5]);
  // Fields, nearest the eye: three terraces stepping up toward the middle of the slab.
  for (let k = 0; k < 3; k++) b.box(...onBase(0.78, 1.2 - 0.4 * k, 0, 0.18 * (k + 1), 0.6, 0.2));
  // Foundry, on the right: a hall and a stack.
  b.box(...onBase(0.92, -0.62, 0, 0.55, 0.42, 0.48));
  b.box(...onBase(0.52, -1.22, 0, 1.3, 0.15, 0.15));
  // Exchange, on the left: a long, low market hall.
  b.box(...onBase(-0.82, 0.72, 0, 0.34, 0.5, 0.6));
  // Nexus, at the back: the tall one.
  b.box(...onBase(-0.8, -0.8, 0, 2.0, 0.36, 0.36));
  // From this corner the faces turned to the eye catch less light, so "not there yet" is set a little
  // brighter here than in the other forms. It still comes out as the faintest signs on the figure.
  const tone = (i: number): string => g(built[i] ? SOLID : 0.3);
  return {
    sd: b.sd(),
    albedo: b.albedo(`if (p.y < 0.004) return ${g(GROUND)};
if (p.x > 0.0) return p.z > 0.0 ? ${tone(0)} : ${tone(1)};
return p.z > 0.0 ? ${tone(2)} : ${tone(3)};`),
    bound: b.bound(),
    extent: [2.15, 1.58],
    view: [38, 22],
  };
}

// ------------------------------------------------------------------ Harvest: three terraces

export interface TerraceInput {
  /** kg the field can yield. Sets the width of its column. */
  potential: number;
  /** Harvest as a share of potential, 0 to 1, or null before any season has run. */
  growth: number | null;
  /** Litres that ran off. Sets how many loose signs fall away. */
  runoff: number;
}

/**
 * A column per field on terraces that step down from left to right. A column is as wide as the
 * field's potential and as tall as a full harvest. It is filled from the bottom with bright signs as far
 * as the field grew, and the signs are denser the more it grew. The rest of the column stays faint.
 * Water a field could not use leaves its terrace as loose signs that fall from the front edge.
 */
export function terracesForm(fields: readonly TerraceInput[]): Form {
  const width = 3.0, gap = 0.12, full = 1.35, step = 0.14, floor = -0.5, sink = -0.95, depth = 0.5;
  const view: [number, number] = [12, 16];
  // Loose signs fall well in front of the terraces. Seen from the starting angle that would put them
  // to the left of their own column, so they are set this far to the right and line up under it.
  const lean = 0.9 * Math.tan((view[0] * Math.PI) / 180);
  const total = fields.reduce((a, f) => a + f.potential, 0);
  const b = build(0.32);
  const tones: string[] = [];
  let x = -(width + gap * (fields.length - 1)) / 2;
  fields.forEach((f, i) => {
    const w = (width * f.potential) / total;
    const cx = x + w / 2;
    const base = step * (fields.length - 1 - i);
    const grown = (f.growth ?? 0) * full;
    b.box(...onBase(cx, 0, floor, base - floor, w / 2, depth)); // the terrace it stands on
    b.box(...onBase(cx, 0, base, full, w / 2, depth)); // the column: one box, toned in two parts below
    const drops = Math.min(8, Math.ceil(f.runoff / 20));
    if (drops > 0)
      b.raw(
        // Far enough in front that the engine's contact shading leaves the terrace face alone.
        `for (int i = 0; i < ${drops}; i++) {
  float k = float(i);
  float fall = fract(uTime * 0.2 + k * 0.618 + ${g(0.37 * i)});
  vec3 c = vec3(${g(cx + lean)} + (fract(k * 0.754 + 0.27) - 0.5) * ${g(Math.max(0.12, w - 0.3))}, ${g(base + 0.2)} - fall * ${g(base + 0.2 - sink)}, ${g(depth + 0.85)} + fall * 0.1);
  d = min(d, sdSphere(p - c, 0.095 - 0.03 * fall));
}`,
        [cx + lean, (base + 0.2 + sink) / 2, depth + 0.9],
        [w / 2, (base + 0.2 - sink) / 2 + 0.1, 0.15],
      );
    // Calibrated against the engine's light for this view: a full field is set in "#", three quarters
    // is where "#" gives way to "x", and so on down to "-" for a field that grew almost nothing.
    const tone = 0.12 + 0.88 * (f.growth ?? 0);
    const edge = i < fields.length - 1 ? `if (p.x < ${g(x + w + gap / 2)}) ` : "";
    tones.push(`${edge}return p.y < ${g(base + 0.004)} ? ${g(GROUND)} : (p.y < ${g(base + grown + 0.004)} ? ${g(tone)} : ${g(GHOST)});`);
    x += w + gap;
  });
  return {
    sd: b.sd(),
    // Loose signs are the only thing in front of the columns, so depth alone picks them out. They are set brightest of all.
    albedo: b.albedo([`if (p.z > ${g(depth + 0.2)}) return 1.6;`, ...tones].join("\n")),
    bound: b.bound(),
    extent: [1.8, 1.48],
    view,
    flows: fields.some((f) => f.runoff > 0),
  };
}

// ------------------------------------------------------------------ diagnosis: seven standing stones

/** One stone per explanation, as tall as its probability. `lead` is the one the model names, or null when it holds back. */
export function stonesForm(shares: readonly number[], lead: number | null): Form {
  const step = 0.5;
  const height = (share: number): number => 0.1 + 2.4 * share;
  const x0 = (-step * (shares.length - 1)) / 2;
  const b = build(Math.max(...shares.map(height)) / 2);
  b.box([0, -0.05, 0], [(step * shares.length) / 2 + 0.05, 0.05, 0.42]);
  shares.forEach((share, i) => b.box(...onBase(x0 + step * i, 0, 0, height(share), 0.19, 0.3)));
  // When the model holds back, no stone is lit more than the others.
  const tones = shares.map((_, i) => g(lead === null ? 0.58 : i === lead ? SOLID : 0.3));
  return {
    sd: b.sd(),
    albedo: b.albedo(`if (p.y < 0.004) return ${g(GROUND)};
float i = floor((p.x - ${g(x0 - step / 2)}) / ${g(step)});
${tones.map((t, i) => `if (i < ${g(i + 0.5)}) return ${t};`).join("\n")}
return ${g(GROUND)};`),
    bound: b.bound(),
    extent: [1.9, 1.3],
    view: [12, 15],
  };
}

// ------------------------------------------------------------------ mastery: a stair of estimates

/**
 * One step per estimate, left to right: the starting value, then the value after each answer.
 * The stair has `slots` places from the start, so it does not shuffle sideways as answers arrive.
 * A place with no answer yet is a flat, faint stub.
 */
export function stairsForm(levels: readonly number[], tones: readonly number[], slots: number): Form {
  const height = (level: number): number => 0.08 + 2.2 * level;
  const w = 3.4 / slots;
  const x0 = -1.7;
  const b = build(Math.max(...levels.map(height)) / 2);
  b.box([0, -0.05, 0], [1.78, 0.05, 0.55]);
  for (let i = 0; i < slots; i++) {
    const level = levels[i];
    b.box(...onBase(x0 + w * (i + 0.5), 0, 0, level === undefined ? 0.06 : height(level), w / 2 - 0.012, 0.45));
  }
  return {
    sd: b.sd(),
    albedo: b.albedo(`if (p.y < 0.004) return ${g(GROUND)};
float i = floor((p.x - ${g(x0)}) / ${g(w)});
${tones.map((t, i) => `if (i < ${g(i + 0.5)}) return ${g(t)};`).join("\n")}
return ${g(GHOST)};`),
    bound: b.bound(),
    extent: [1.9, 1.3],
    view: [12, 16],
  };
}

// ------------------------------------------------------------------ two ways in

/** The same block twice on one base: once whole (the 3D scene), once cut into lines of unequal length (structured text). */
export function twinsForm(): Form {
  const side = 1.26, line = 0.18, lead = (side - 4 * line) / 3;
  const b = build(side / 2);
  b.box([0, -0.05, 0], [1.66, 0.05, 0.75]);
  b.box(...onBase(-0.86, 0, 0, side, side / 2, side / 2));
  [1, 0.66, 1, 0.42].forEach((share, i) => b.box(...onBase(0.24 + (side * share) / 2, 0, side - line - i * (line + lead), line, (side * share) / 2, side / 2)));
  return {
    sd: b.sd(),
    // Both ways in are in progress, so neither block is set as dense as a finished thing.
    albedo: b.albedo(`return p.y < 0.004 ? ${g(GROUND)} : 0.66;`),
    bound: b.bound(),
    extent: [1.9, 1.08],
    view: [16, 18],
  };
}

// ------------------------------------------------------------------ what is built: a stepped tower

export type FloorState = "built" | "in-progress" | "planned";

/** One tier per status item, first item at the bottom: dense when built, half dense when in progress, faint when planned. */
export function towerForm(floors: readonly FloorState[]): Form {
  const rise = 2.0 / floors.length;
  const b = build(1.0);
  floors.forEach((_, i) => b.box(...onBase(0, 0, rise * i, rise, 1.4 - (1.0 * i) / Math.max(1, floors.length - 1), 0.45)));
  const tone = (s: FloorState): string => (s === "built" ? g(SOLID) : s === "planned" ? g(GHOST) : `(p.x < 0.0 ? ${g(SOLID)} : ${g(GHOST)})`);
  return {
    sd: b.sd(),
    // A tier's own top is a hair below the next tier's base, so it takes its own tone.
    albedo: b.albedo(`float i = floor((p.y - 0.004) / ${g(rise)});
${floors.map((s, i) => `if (i < ${g(i + 0.5)}) return ${tone(s)};`).join("\n")}
return ${g(GHOST)};`),
    bound: b.bound(),
    extent: [1.6, 1.2],
    view: [14, 18],
  };
}
