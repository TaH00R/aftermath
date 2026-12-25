// The glyph figure: one canvas, drawn by the vendored glyph3d engine, that re-forms when it is
// handed a new form. The engine files are unchanged; this module only uses what they export.
import { GLYPH_SETS, mount, PALETTES, SHAPES, type GlyphFigure, type ShapeDef, type SignDraw } from "../vendor/glyph-3d/glyph3d.js";
import { SIGNS, SIGN_FACE } from "../signs.js";

/** A thing to draw: a signed distance function in GLSL, how bright its surface is, and how to frame it. */
export interface Form {
  /** GLSL body of `float SD(vec3 p)`, built from the engine's documented helpers. */
  sd: string;
  /** GLSL body returning the surface brightness, 0 to 1. Brighter cells take denser signs. */
  albedo: string;
  /** Radius of the sphere that holds the whole form. */
  bound: number;
  /** Half width and half height to frame. */
  extent: [number, number];
  /** Azimuth and elevation in degrees. */
  view: [number, number];
  /** True when part of the form moves with time (runoff). The clock then runs for a few seconds. */
  flows?: boolean;
}

export interface Stage {
  show(form: Form): void;
  /** Turn the figure about its vertical axis, in degrees from its starting angle. */
  turn(degrees: number): void;
  /** Hold everything still: no pop-in, no morph, no falling signs. */
  hold(on: boolean): void;
}

const GROUND = "#101719";
// The figure's ramp is the page's own palette: ruins, moss, recovery, text.
PALETTES.signal = { bg: GROUND, stops: ["#25322F", "#607C6B", "#A8D5BA", "#E0ECE7"] };

// The figure's sign set: the page's five characters, then a solid cell for the brightest light.
// The characters are drawn with the bundled instrument face, so the figure is typeset, not imitated.
// A set added this way has no "cycle", so the engine picks a sign by brightness alone: denser means brighter.
const character =
  (sign: string): SignDraw =>
  (c) => {
    c.save();
    c.scale(0.01, 0.01);
    c.font = `600 96px ${SIGN_FACE}, ui-monospace, monospace`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(sign, 50, 54);
    c.restore();
  };
GLYPH_SETS.signal = { glyphs: [...SIGNS.map(character), (c) => c.fillRect(0.14, 0.14, 0.72, 0.72)] };
const FLOW_MS = 5000;

/** Mounts the figure in `host`. Throws when WebGL2 is missing or the first form does not compile. */
export function createStage(host: HTMLElement, first: Form, options: { held: boolean; onLost: () => void }): Stage {
  let held = options.held;
  let turned = 0;
  let count = 0;
  let key = "";
  let def: ShapeDef | null = null;
  let baseAzimuth = 0;
  let flowTimer = 0;
  let fig: GlyphFigure | null = null;
  let canvas: HTMLCanvasElement | null = null;

  let current = first;

  // Each form joins the engine's shape library under a fresh name; the previous one is dropped.
  function register(form: Form): string {
    if (key) delete SHAPES[key];
    key = `signal${++count}`;
    current = form;
    baseAzimuth = form.view[0];
    // A held figure has no clock. Time is written out of its form, so falling signs stand where they are
    // even when the figure is drawn again because someone turned it.
    const sd = held ? form.sd.replaceAll("uTime", "0.0") : form.sd;
    def = { words: [], sd, albedo: form.albedo, bound: form.bound, extent: form.extent, view: [baseAzimuth + turned, form.view[1]], tilt: 0, motion: "still" };
    SHAPES[key] = def;
    return key;
  }

  function start(shape: string, intro: boolean): void {
    const next = document.createElement("canvas");
    next.setAttribute("aria-hidden", "true");
    host.append(next);
    let made: GlyphFigure;
    try {
      made = mount(next, {
        shape, ground: GROUND, palette: "signal", signs: "signal", grid: "square",
        // About fifty signs across: few enough that each one is a legible character.
        cell: Math.max(9, Math.min(12, Math.round(host.clientWidth / 52))),
        bright: 2.2, glow: 0.4, zoom: 1.2, spin: 0, hover: false, intro, variation: 0, levels: 12,
      });
    } catch (err) {
      next.remove();
      throw err;
    }
    made.onError = (err) => console.error("[signal] the figure kept its last form:", err);
    next.addEventListener("webglcontextlost", () => {
      if (next === canvas) options.onLost(); // destroy() below also loses the context of a canvas we retired
    });
    fig?.destroy();
    canvas?.remove();
    fig = made;
    canvas = next;
  }

  start(register(first), !held);

  return {
    show(form) {
      const shape = register(form);
      window.clearTimeout(flowTimer);
      // The engine always morphs between shapes, so a held figure is mounted again, already formed.
      if (held) return start(shape, false);
      // shortcut: spin > 0 is the engine's only switch for a running clock; these shapes are "still", so nothing turns.
      fig?.set({ shape, spin: form.flows ? 0.001 : 0 });
      if (form.flows) flowTimer = window.setTimeout(() => fig?.set({ spin: 0 }), FLOW_MS);
    },
    turn(degrees) {
      turned = degrees;
      if (!def) return;
      // shortcut: the engine reads the shape's view array on every frame, so writing to it turns the camera
      // without a recompile. If a later engine copies the view, replace this with a new shape per angle.
      def.view[0] = baseAzimuth + degrees;
      fig?.render();
    },
    hold(on) {
      if (on === held) return;
      held = on;
      if (!on) return;
      window.clearTimeout(flowTimer);
      // Mounted again, formed and without a clock: this also ends a pop-in or a morph that was under way.
      start(register(current), false);
    },
  };
}
