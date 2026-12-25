// What every spread is built from: the inks, a printed page, and three kinds of moving piece.
//   stand: a card that folds up from the page on its bottom edge (the kit's hinge)
//   riser: a card that slides up out of a slit in the page; how much shows is a quantity
//   strip: a flat strip that slides out of a slit along the page; how far it reaches is a quantity
import * as THREE from "three";
import { FlapSpring, Spring, hinge, makeCard, type CardMesh, type CardOpts, type Hinge, type PaperTextures } from "../vendor/papercraft/lib/paperkit-3d.js";
import { printCard, rng, type Outline, type Paint, type Painter, type Pt } from "../vendor/papercraft/lib/paperkit-2d.js";

/** The project's eight colours, used as printing inks. */
export const INK = {
  obsidian: "#101719",
  ruins: "#25322F",
  moss: "#607C6B",
  recovery: "#A8D5BA",
  warning: "#D8A65D",
  critical: "#CB6262",
  scientific: "#739FBD",
  text: "#E0ECE7",
} as const;

/** Tones the medium adds: paper stock, board and weathered concrete. */
export const STOCK = {
  paper: "#EFE6D2",
  shade: "#E2D6BB",
  kraft: "#B48E58",
  concrete: "#B4BAAC",
  concreteDark: "#8C968B",
  soil: "#8A6845",
  soilPale: "#CDB88C",
  soilWet: "#6B5B48",
} as const;

export const HEAD = '"Space Grotesk Variable", "Space Grotesk", system-ui, sans-serif';
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

/** One page of the guide, in centimetres. A spread is two pages: x from -12.5 to 12.5, y (away from you) from -10.5 to 10.5. */
export const PAGE_W = 12.5;
export const PAGE_D = 21;
const HALF_D = PAGE_D / 2;
/** Height of a piece's fold line above the page. */
const BASE_Y = 0.02;

export interface World {
  paper: PaperTextures;
  /** Reduced motion: every piece is simply where it belongs, with no travel. */
  instant: boolean;
  /** Called when a piece starts to move, for the optional paper sound. */
  flap(size: number, up: boolean, key: string): void;
}

let seed = 40;
const nextSeed = () => ++seed;

/** A cut card from an outline and a print. */
export function card(world: World, pts: Outline, paint: Paint, o: Partial<CardOpts> = {}): CardMesh {
  return makeCard(pts, { paper: world.paper, paint, seed: nextSeed(), back: false, ...o });
}

/** Another card cut from the same print (no second print). */
export function twin(src: CardMesh, pts: Outline): CardMesh {
  return makeCard(pts, { materials: src.material });
}

/** Print one whole spread. `paint` works in page centimetres, y pointing away from the reader. */
export function printSpread(world: World, paint: (P: Painter) => void): THREE.CanvasTexture {
  const pts: Outline = [[-PAGE_W, -HALF_D], [PAGE_W, -HALF_D], [PAGE_W, HALF_D], [-PAGE_W, HALF_D]];
  const print = printCard(pts, {
    pxPerUnit: 48,
    sheet: world.paper.sheet,
    seed: nextSeed(),
    bleed: STOCK.paper,
    paint: (P) => {
      P.fill(STOCK.paper);
      paint(P);
      // The gutter: a soft dip, darker on the side turned away from the lamp, and the fold itself.
      P.draw((g) => {
        const dip = (x0: number, x1: number, a0: number, a1: number) => {
          const gr = g.createLinearGradient(x0, 0, x1, 0);
          gr.addColorStop(0, `rgba(74,50,30,${a0})`);
          gr.addColorStop(1, `rgba(74,50,30,${a1})`);
          g.fillStyle = gr;
          g.fillRect(x0, -HALF_D, x1 - x0, PAGE_D);
        };
        dip(-1.1, 0, 0, 0.1);
        dip(0, 1.9, 0.3, 0);
        g.fillStyle = "rgba(60,38,22,0.55)";
        g.fillRect(-0.03, -HALF_D, 0.06, PAGE_D);
      });
    },
  });
  const tex = new THREE.CanvasTexture(print.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = world.paper.map.anisotropy;
  return tex;
}

// ------------------------------------------------------------------ print helpers

export const rect = (x0: number, y0: number, x1: number, y1: number): Outline => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const move = (pts: Outline, dx: number, dy = 0): Outline => pts.map(([x, y]): Pt => [x + dx, y + dy]);

/** A torn paper patch laid on the page: one collage layer with a ragged edge. */
export function patch(P: Painter, x0: number, y0: number, x1: number, y1: number, color: string, o: { tear?: number; depth?: number; seed?: number } = {}): void {
  const r = rng(o.seed ?? Math.round((x0 + 31) * 97 + (y0 + 17) * 13));
  const t = o.tear ?? 0.09;
  const pts: Outline = [];
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 0.45));
    for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n + (r() - 0.5) * t, ay + ((by - ay) * i) / n + (r() - 0.5) * t]);
  };
  edge(x0, y0, x1, y0);
  edge(x1, y0, x1, y1);
  edge(x1, y1, x0, y1);
  edge(x0, y1, x0, y0);
  P.layer(pts, color, { depth: o.depth ?? 0.7, lip: 0.6, shade: 0.5 });
}

/** A cut line that has been printed and not cut: how this guide draws anything designed and not built. */
export function dieLine(P: Painter, pts: Outline, o: { fold?: boolean; close?: boolean } = {}): void {
  P.draw((g) => {
    g.strokeStyle = "rgba(16,23,25,0.7)";
    g.lineWidth = 0.055;
    g.lineCap = "round";
    g.setLineDash(o.fold ? [0.34, 0.14, 0.05, 0.14] : [0.26, 0.17]);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (o.close !== false) g.closePath();
    g.stroke();
  });
}

/** Lettering printed on the page or on a card. */
export function label(P: Painter, text: string, x: number, y: number, size: number, o: { font?: string; weight?: number; color?: string; align?: CanvasTextAlign } = {}): void {
  P.text(text, x, y, { size, font: o.font ?? HEAD, weight: o.weight ?? 600, color: o.color ?? INK.obsidian, align: o.align ?? "left", baseline: "alphabetic" });
}

/** The state symbols as drawn shapes, so a print never depends on a font having them: disc, diamond, ring. */
export function stateMark(P: Painter, state: "built" | "in-progress" | "planned", x: number, y: number, s: number, color: string = INK.obsidian): void {
  P.draw((g) => {
    g.fillStyle = g.strokeStyle = color;
    g.lineWidth = s * 0.2;
    g.beginPath();
    if (state === "in-progress") {
      g.moveTo(x, y + s * 0.6);
      g.lineTo(x + s * 0.6, y);
      g.lineTo(x, y - s * 0.6);
      g.lineTo(x - s * 0.6, y);
      g.closePath();
      g.fill();
    } else {
      g.arc(x, y, s * (state === "built" ? 0.5 : 0.4), 0, Math.PI * 2);
      if (state === "built") g.fill();
      else g.stroke();
    }
  });
}

// ------------------------------------------------------------------ moving pieces

interface Mover {
  open(): void;
  close(): void;
  /** Advance by dt seconds. True while it is still moving. */
  update(dt: number): boolean;
}

const atRest = (s: FlapSpring | Spring) => (s instanceof FlapSpring ? s.atRest : s.settled);

/** A hinged card. `want` is how far it stands while its spread is open: 1 upright, 0 flat. */
export class Flap implements Mover {
  private isOpen = false;
  private now = 0;
  constructor(private readonly world: World, readonly h: Hinge, private readonly delay: number, private want: number) {}
  private go(to: number, delay: number): void {
    if (this.world.instant) return void this.h.reset((this.now = to));
    if (to === this.now) return;
    this.now = to;
    this.h.set(to, delay);
  }
  set(want: number): void {
    this.want = want;
    if (this.isOpen) this.go(want, 0.05);
  }
  open(): void {
    this.isOpen = true;
    this.go(this.want, this.delay);
  }
  close(): void {
    this.isOpen = false;
    this.go(0, 0);
  }
  update(dt: number): boolean {
    this.h.update(dt);
    return this.h.pending || !atRest(this.h.spring);
  }
}

/** A sliding piece: a spring follows the wanted amount and lands with a small overshoot. */
abstract class Slider implements Mover {
  protected readonly s = new Spring({ value: 0, hz: 2.1, zeta: 0.62 });
  private isOpen = false;
  private wait = 0;
  private want = 0;
  constructor(private readonly world: World, private readonly delay: number) {}
  protected abstract place(amount: number): void;
  set(want: number): void {
    this.want = want;
    if (!this.isOpen) return;
    if (this.world.instant) this.place(this.s.reset(want).x);
    else if (this.wait <= 0) this.s.set(want);
  }
  open(): void {
    this.isOpen = true;
    if (this.world.instant) this.s.reset(this.want);
    else this.wait = Math.max(this.delay, 1e-3);
    this.place(this.s.x);
  }
  close(): void {
    this.isOpen = false;
    this.wait = 0;
    if (this.world.instant) this.s.reset(0);
    else this.s.set(0);
    this.place(this.s.x);
  }
  update(dt: number): boolean {
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.s.set(this.want);
    }
    this.place(this.s.step(dt));
    return this.wait > 0 || !this.s.settled;
  }
}

/** A card that rises out of a slit: `set(0..1)` of its height shows above the page. */
export class Riser extends Slider {
  constructor(world: World, readonly mesh: THREE.Object3D, readonly height: number, delay: number) {
    super(world, delay);
    this.place(0);
  }
  protected place(amount: number): void {
    this.mesh.position.y = BASE_Y - this.height * (1 - amount);
    this.mesh.visible = amount > 0.004;
  }
}

/** A flat strip that slides out of a slit along the page: `set(length)` in centimetres. */
export class Strip extends Slider {
  constructor(world: World, readonly mesh: THREE.Object3D, private readonly x0: number, private readonly full: number, private readonly max: number, delay: number) {
    super(world, delay);
    this.place(0);
  }
  protected place(amount: number): void {
    const len = Math.min(this.max, Math.max(0, amount));
    this.mesh.position.x = this.x0 + len - this.full;
    this.mesh.visible = len > 0.01;
  }
}

/** A card with several prints. It lies face down, is turned to the wanted print, and stands again. */
export class Turner implements Mover {
  private shown: string | null = null;
  private wanted: string | null = null;
  constructor(private readonly flap: Flap, private readonly mesh: CardMesh, private readonly faces: Record<string, THREE.Material>) {}
  want(key: string | null): void {
    this.wanted = key;
    if (key !== this.shown) this.flap.set(0);
  }
  open(): void {}
  close(): void {
    this.shown = null;
  }
  update(): boolean {
    if (this.wanted === this.shown || this.flap.h.p > 0.04) return false;
    this.shown = this.wanted;
    const face = this.wanted === null ? undefined : this.faces[this.wanted];
    if (!face) return false;
    this.mesh.material[0] = face;
    this.flap.set(1);
    return false;
  }
}

export interface StandOpts {
  /** Lean of the standing card in radians. */
  rest?: number;
  yaw?: number;
  /** Lies on its face, toward the reader, until it stands. */
  faceDown?: boolean;
  /** 0 keeps it down when the spread opens, until something raises it. */
  want?: 0 | 1;
  delay?: number;
  key?: string;
}

/** The pieces of one spread, kept per page so a turning leaf can carry them. */
export class Rig {
  readonly left = new THREE.Group();
  readonly right = new THREE.Group();
  private readonly movers: Mover[] = [];
  private readonly r = rng(nextSeed());
  private n = 0;
  constructor(readonly world: World) {}

  private page(x: number): THREE.Group {
    return x < 0 ? this.left : this.right;
  }
  /** Pieces further from the reader start a little later, so a spread opens front to back. */
  private delayAt(y: number): number {
    return 0.1 + ((y + HALF_D) / PAGE_D) * 0.85 + this.r() * 0.06;
  }

  /** Put a card on a hinge at (x, y) on the page. */
  stand(c: CardMesh, x: number, y: number, o: StandOpts = {}): Flap {
    c.geometry.computeBoundingBox();
    const height = c.geometry.boundingBox?.max.y ?? 2;
    const size = Math.min(1, Math.max(0.15, height / 8));
    const want = o.want ?? 1;
    const h = hinge(c, {
      at: new THREE.Vector3(x, BASE_Y + (this.n++ % 11) * 0.003, -y),
      yaw: o.yaw ?? (this.r() - 0.5) * 0.05,
      open: 0,
      size,
      rest: o.rest ?? (this.r() - 0.5) * 0.07,
      flat: o.faceDown ? Math.PI / 2 - 0.012 : -Math.PI / 2 + 0.012,
    });
    const key = o.key ?? `p${this.n}`;
    h.onStart = () => this.world.flap(size, h.open > 0.25, key);
    this.page(x).add(h.group);
    const f = new Flap(this.world, h, o.delay ?? this.delayAt(y), want);
    this.movers.push(f);
    return f;
  }

  /** Put a card in a slit at (x, y): it rises as far as `set` says. */
  riser(c: CardMesh, x: number, y: number, o: { delay?: number } = {}): Riser {
    c.geometry.computeBoundingBox();
    const height = c.geometry.boundingBox?.max.y ?? 2;
    c.position.set(x, 0, -y);
    c.rotation.y = (this.r() - 0.5) * 0.06;
    this.page(x).add(c);
    const s = new Riser(this.world, c, height, o.delay ?? this.delayAt(y) + 0.5);
    this.movers.push(s);
    return s;
  }

  /**
   * Lay a strip card flat with its near edge at y. It slides out of a slit at x0 toward +x and is cut off at the slit
   * and at `drain`, the furthest it may reach. The card's outline runs from x = 0 to its full length.
   */
  strip(c: CardMesh, x0: number, y: number, drain: number, o: { delay?: number } = {}): Strip {
    c.geometry.computeBoundingBox();
    const full = c.geometry.boundingBox?.max.x ?? 1;
    c.rotation.x = -Math.PI / 2;
    c.position.set(x0 - full, BASE_Y + 0.045 + (this.n++ % 5) * 0.004, -y);
    const planes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -x0), new THREE.Plane(new THREE.Vector3(-1, 0, 0), drain)];
    for (const m of c.material) {
      m.clippingPlanes = planes;
      m.clipShadows = true;
    }
    this.page(x0).add(c);
    const s = new Strip(this.world, c, x0, full, drain - x0 + 0.5, o.delay ?? this.delayAt(y) + 0.4);
    this.movers.push(s);
    return s;
  }

  /** A face-down card that can be turned to any of several prints. `faces` are the front materials, by name. */
  turner(c: CardMesh, x: number, y: number, faces: Record<string, THREE.Material>, o: StandOpts = {}): Turner {
    const t = new Turner(this.stand(c, x, y, { ...o, faceDown: true, want: 0 }), c, faces);
    this.movers.push(t);
    return t;
  }

  open(): void {
    for (const m of this.movers) m.open();
  }
  close(): void {
    for (const m of this.movers) m.close();
  }
  update(dt: number): boolean {
    let moving = false;
    for (const m of this.movers) moving = m.update(dt) || moving;
    return moving;
  }
}

/** What one spread gives the stage. */
export interface Spread {
  rig: Rig;
  page: THREE.CanvasTexture;
}
