// The valley: the Harvest crisis as a diorama that is also the instrument's readout.
//
// How it reads
//   A bed is as wide as its field's need, on one scale for all three fields (80 litres to the centimetre).
//   The blue strip is the water sent. Past the end of the bed it is runoff.
//   The brown strip is nutrients on the same rule: the printed part is what the soil has, the sliding part is compost.
//   Each crop card is 100 kg at full height. Crops rise only after a run, as far as the engine says they grew.
import { harvestLimits, harvestScenario } from "@aftermath/showcase";
import { drawnPiece, fillLeaf, fillLimb, mix, rgba, rng, roughen, shade, shape, type Outline, type Paint, type Painter } from "../../vendor/papercraft/lib/paperkit-2d.js";
import type { CardMesh } from "../../vendor/papercraft/lib/paperkit-3d.js";
import { KG_PER_CARD, fmt, type HarvestView } from "../../views";
import { INK, MONO, Rig, STOCK, card, label, move, patch, printSpread, rect, twin, type Riser, type Spread, type World } from "../kit";

type Limit = "water" | "nutrients" | "none";
type Draw = (g: CanvasRenderingContext2D, ink: (color: string, how?: "print") => string) => void;

const L_PER_CM = 80;
const N_PER_CM = 8;
export const CROP_H = 3.2;
/** Tips of the crop cards that show before any season has run. */
const SEEDLING = 0.07;
const BED_X = [-11.6, -6.4, 1.2];
const DRAIN = [-7.3, -0.7, 12.1];
const Y_WALL = 2.3;
const Y_ROWS = [1.55, 0.85];
const Y_WATER = -0.75;
const Y_FEED = -1.7;
const TRACK = 0.6;
const TALLY = { x0: 1.2, y: -8.3, len: 9 };
const COMPOST = shade(STOCK.soil, -0.3);
/** The share of its potential below which the game counts a crop as failed, from the scenario's own objective. */
export const FAIL_BELOW = (harvestScenario.objectives.find((o) => o.metric === "minFieldPct")?.value ?? 0) / 100;

function stripShape(full: number): Outline {
  const r = TRACK / 2;
  const pts: Outline = [[0, 0], [full - r, 0]];
  for (let i = 1; i < 8; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 8;
    pts.push([full - r + Math.cos(a) * r, r + Math.sin(a) * r]);
  }
  pts.push([full - r, TRACK], [0, TRACK]);
  return pts;
}

/** A card with a rippled or heaped top edge: the level of a stock. */
function levelShape(w: number, h: number, top: (u: number) => number): Outline {
  const pts: Outline = [[-w / 2, 0], [w / 2, 0]];
  for (let i = 0; i <= 28; i++) pts.push([w / 2 - (i / 28) * w, h + top(i / 28)]);
  return pts;
}

const drop = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => {
  g.beginPath();
  g.moveTo(x, y + s * 0.62);
  g.bezierCurveTo(x + s * 0.55, y - s * 0.05, x + s * 0.4, y - s * 0.5, x, y - s * 0.5);
  g.bezierCurveTo(x - s * 0.4, y - s * 0.5, x - s * 0.55, y - s * 0.05, x, y + s * 0.62);
  g.fill();
};
const heap = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => {
  g.beginPath();
  g.arc(x, y - s * 0.4, s * 0.55, 0, Math.PI);
  g.fill();
};

// ------------------------------------------------------------------ crops

export const beans = (v: number): Draw => (g, ink) => {
  const r = rng(11 + v);
  g.fillStyle = ink(STOCK.kraft);
  fillLimb(g, -0.36, 0, -0.1, 1.6, 0.1, CROP_H - 0.04, 0.11, 0.08);
  fillLimb(g, 0.36, 0, 0.1, 1.6, -0.1, CROP_H - 0.04, 0.11, 0.08);
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    g.fillStyle = ink(i % 3 === 0 ? INK.moss : i % 3 === 1 ? INK.recovery : mix(INK.recovery, INK.moss, 0.4));
    fillLeaf(g, (r() - 0.5) * (0.62 - t * 0.3), 0.2 + t * 2.55, 0.44 + r() * 0.14, Math.PI / 2 + (r() - 0.5) * 2.3, 0.44);
  }
  g.fillStyle = ink(INK.warning);
  for (let i = 0; i < 4; i++) {
    const x = (r() - 0.5) * 0.5;
    const y = 1 + i * 0.5;
    fillLimb(g, x, y, x + 0.05, y - 0.2, x + 0.02, y - 0.42, 0.1, 0.06);
  }
};

export const maize = (v: number): Draw => (g, ink) => {
  const r = rng(23 + v);
  g.fillStyle = ink(INK.moss);
  fillLimb(g, 0, 0, 0.04, 1.5, 0, 2.85, 0.17, 0.11);
  for (let i = 0; i < 6; i++) {
    const y = 0.3 + i * 0.42;
    const s = (i + v) % 2 ? 1 : -1;
    const len = 0.54 - i * 0.03;
    g.fillStyle = ink(i % 2 ? INK.recovery : mix(INK.recovery, INK.moss, 0.45));
    fillLimb(g, 0, y, s * len * 0.6, y + 0.52, s * len, y + 0.1 + r() * 0.12, 0.22, 0.07);
  }
  g.fillStyle = ink(INK.warning);
  for (const [x, y, a] of [[0.14, 1.3, -0.25], [-0.14, 1.82, 0.25]] as const) {
    g.beginPath();
    g.ellipse(x, y, 0.12, 0.27, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = ink(mix(INK.warning, STOCK.paper, 0.35));
  for (const k of [-1, 0, 1]) fillLimb(g, 0, 2.78, k * 0.1, 2.98, k * 0.2, CROP_H - 0.025 - Math.abs(k) * 0.05, 0.08, 0.05);
};

export const rice = (v: number): Draw => (g, ink) => {
  const r = rng(37 + v);
  for (let i = 0; i < 9; i++) {
    const x0 = (i - 4) * 0.07;
    const lean = (i - 4) * 0.085 + (r() - 0.5) * 0.06;
    const top = i === 4 ? CROP_H - 0.04 : 2.3 + r() * 0.68;
    g.fillStyle = ink(i % 2 ? INK.recovery : INK.moss);
    fillLimb(g, x0, 0, x0 + lean * 0.5, top * 0.6, x0 + lean, top, 0.14, 0.08);
    g.fillStyle = ink(INK.warning);
    const side = lean >= 0 ? 1 : -1;
    fillLimb(g, x0 + lean, top, x0 + lean + side * 0.06, top + 0.09, x0 + lean + side * 0.15, top - 0.26, 0.12, 0.07);
  }
};

const CROPS: Record<string, (v: number) => Draw> = { beans, maize, rice };

// ------------------------------------------------------------------ the spread

export function buildValley(world: World): Spread & { show(view: HarvestView): void } {
  const rig = new Rig(world);
  const r = rng(8);
  const limits = harvestLimits;
  const beds = limits.fields.map((f, i) => {
    const x0 = BED_X[i] ?? 0;
    const w = f.waterDemand / L_PER_CM;
    return { f, x0, x1: x0 + w, w, drain: DRAIN[i] ?? x0 + w, base: f.nutrientBase / N_PER_CM, need: f.nutrientNeed / N_PER_CM, cards: Math.max(1, Math.round(f.potential / KG_PER_CARD)) };
  });
  const totalPotential = limits.fields.reduce((a, f) => a + f.potential, 0);
  const cmPerKg = TALLY.len / totalPotential;
  const soils = [STOCK.soil, STOCK.soilPale, STOCK.soilWet];

  // ---------------------------------------------------------------- the printed page
  const page = printSpread(world, (P: Painter) => {
    const dry = mix(STOCK.paper, INK.warning, 0.22);
    patch(P, -12.15, 2.85, -0.4, 10.15, dry, { tear: 0.3, depth: 0.5, seed: 3 });
    patch(P, 0.4, 2.85, 12.15, 10.15, dry, { tear: 0.3, depth: 0.5, seed: 4 });
    const terrace = mix(STOCK.paper, STOCK.soil, 0.26);
    patch(P, -12.15, -2.05, -0.4, 2.6, terrace, { tear: 0.22, depth: 0.6, seed: 5 });
    patch(P, 0.4, -2.05, 12.15, 2.6, terrace, { tear: 0.22, depth: 0.6, seed: 6 });

    // Contours of the dry valley, and the pipes that run down from the reservoir.
    P.draw((g) => {
      g.strokeStyle = rgba(INK.moss, 0.4);
      g.lineWidth = 0.05;
      for (const y of [4.1, 5.3, 6.4, 8.9, 9.6]) {
        g.beginPath();
        for (let x = -12; x <= 12; x += 0.4) g.lineTo(x, y + Math.sin(x * 0.5 + y) * 0.22 + Math.sin(x * 1.3 + y * 2) * 0.08);
        g.stroke();
      }
      const pipe = (pts: number[][], width: number, color: string) => {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.lineJoin = "round";
        g.lineCap = "round";
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!)));
        g.stroke();
      };
      const yIn = Y_WATER + TRACK / 2;
      const runs = [[[-6.2, 7.3], [-6.2, 3.1]], ...beds.map((b) => [[-6.2, 3.1], [b.x0 - 0.38, 3.1], [b.x0 - 0.38, yIn], [b.x0, yIn]])];
      for (const run of runs) pipe(run, 0.3, mix(INK.scientific, INK.ruins, 0.65));
      for (const run of runs) pipe(run, 0.15, mix(INK.scientific, STOCK.paper, 0.2));
    });

    beds.forEach((b, i) => {
      const soil = soils[i] ?? STOCK.soil;
      patch(P, b.x0 - 0.14, 0.28, b.x1 + 0.14, Y_WALL - 0.12, soil, { tear: 0.07, depth: 0.9, seed: 20 + i });
      const bed = { x0: b.x0, y0: 0.4, x1: b.x1, y1: Y_WALL - 0.25 };
      if (i === 1) P.marks("dot", { color: shade(soil, -0.35), alpha: 0.5, size: 0.18, units: true, density: 0.6, region: bed });
      else P.marks("hatch", { color: shade(soil, -0.4), alpha: 0.45, size: 0.2, units: true, region: bed, width: 1.4 });
      if (i === 2) P.marks("wave", { color: INK.scientific, alpha: 0.5, size: 0.24, units: true, density: 0.7, region: bed, width: 1.6 });

      // What the soil already holds, as a strip of the same brown the compost comes in.
      P.layer(rect(b.x0, Y_FEED, b.x0 + b.base, Y_FEED + TRACK), COMPOST, { depth: 0.6, lip: 0.5 });

      P.draw((g) => {
        // A slit under every crop card.
        g.fillStyle = "rgba(40,24,12,0.6)";
        const perRow = Math.ceil(b.cards / 2);
        for (const y of Y_ROWS) for (let k = 0; k < perRow; k++) g.fillRect(b.x0 + (b.w / perRow) * (k + 0.5) - 0.48, y - 0.03, 0.96, 0.06);

        // The two tracks: a pale measure as long as the need, rails out to the drain, a slit, a need mark.
        const track = (y: number, start: number, need: number, tint: string) => {
          g.fillStyle = rgba(tint, 0.24);
          g.fillRect(b.x0, y, need, TRACK);
          g.fillStyle = "rgba(40,24,12,0.45)";
          g.fillRect(b.x0, y - 0.02, b.drain - b.x0, 0.04);
          g.fillRect(b.x0, y + TRACK - 0.02, b.drain - b.x0, 0.04);
          g.fillStyle = "rgba(40,24,12,0.8)";
          g.fillRect(start - 0.04, y - 0.1, 0.08, TRACK + 0.2);
          g.fillStyle = INK.obsidian;
          g.fillRect(b.x0 + need - 0.035, y - 0.16, 0.07, TRACK + 0.32);
          g.fillStyle = "rgba(40,24,12,0.55)";
          for (let k = 0; k < 4; k++) g.fillRect(b.drain + 0.06 + k * 0.1, y + 0.04, 0.04, TRACK - 0.08);
        };
        track(Y_WATER, b.x0, b.w, INK.scientific);
        track(Y_FEED, b.x0 + b.base, b.need, COMPOST);
      });

      label(P, "runoff", b.x1 + 0.14, Y_WATER + TRACK + 0.13, 0.36, { weight: 500, color: INK.ruins });
      label(P, b.f.id, b.x0, -3.5, 1.25, { weight: 700 });
      label(P, b.f.crop, b.x0 + 1.12, -3.5, 0.56, { weight: 500, color: INK.ruins });
    });

    // The harvest tally: one scale for the whole valley, with the target marked on it.
    P.draw((g) => {
      const { x0, y, len } = TALLY;
      g.fillStyle = rgba(INK.warning, 0.22);
      g.fillRect(x0, y, len, TRACK);
      g.fillStyle = "rgba(40,24,12,0.45)";
      g.fillRect(x0, y - 0.02, len + 0.4, 0.04);
      g.fillRect(x0, y + TRACK - 0.02, len + 0.4, 0.04);
      g.fillStyle = "rgba(40,24,12,0.8)";
      g.fillRect(x0 - 0.04, y - 0.1, 0.08, TRACK + 0.2);
      for (let kg = 0; kg <= totalPotential; kg += 500) g.fillRect(x0 + kg * cmPerKg - 0.02, y - 0.3, 0.04, 0.24);
      g.fillStyle = INK.obsidian;
      g.fillRect(x0 + limits.target * cmPerKg - 0.045, y - 0.34, 0.09, TRACK + 0.68);
      g.fillStyle = "rgba(40,24,12,0.6)";
      g.fillRect(x0 + limits.target * cmPerKg - 0.3, y + 1.27, 1.3, 0.06);
    });
    for (let kg = 0; kg <= totalPotential; kg += 500) label(P, fmt(kg), TALLY.x0 + kg * cmPerKg, TALLY.y - 0.86, 0.42, { font: MONO, weight: 500, align: "center", color: INK.ruins });
    label(P, `${fmt(limits.target)} kg`, TALLY.x0 + limits.target * cmPerKg - 0.2, TALLY.y + TRACK + 0.5, 0.62, { weight: 700, align: "right" });

    label(P, "Fields", -11.7, -8.4, 1.7, { weight: 700 });
    label(P, harvestScenario.title, -11.62, -9.45, 0.56, { weight: 500, color: INK.ruins });
  });

  // ---------------------------------------------------------------- stocks: the reservoir and the compost store
  const tank = card(world, roughen(shape.rect(5.2, 4.5), r, { amp: 0.03 }), (P) => {
    P.fill(STOCK.concrete);
    P.marks("panel", { color: INK.ruins, alpha: 0.14, size: 0.2 });
    P.layer(rect(-2.15, 0, 2.15, 3.45), INK.ruins, { depth: 1.2, lip: 0.5 });
    P.draw((g) => {
      g.fillStyle = rgba(INK.text, 0.75);
      for (let k = 1; k <= 4; k++) g.fillRect(2.15 - (k % 2 ? 0.3 : 0.55), (CROP_H * k) / 4 - 0.025, k % 2 ? 0.3 : 0.55, 0.05);
    });
    P.layer(move(shape.mound(P.r, { w: 1.5, h: 0.5 }), -2.1), INK.moss, { depth: 0.7 });
    P.layer((g) => drop(g, -1.9, 4.0, 0.5), INK.scientific, { depth: 0.6 });
    label(P, `${fmt(limits.reservoir)} L`, -1.45, 3.83, 0.46, { font: MONO, weight: 500 });
  });
  rig.stand(tank, -6.2, 7.6, { rest: -0.02, yaw: 0 });
  const waterH = CROP_H + 0.1;
  const level = rig.riser(
    card(world, levelShape(4.1, waterH - 0.18, (u) => 0.09 + 0.09 * Math.cos(u * Math.PI * 10)), (P) => {
      P.fill(INK.scientific);
      P.gradient(mix(INK.scientific, STOCK.paper, 0.25), shade(INK.scientific, -0.18));
      P.marks("wave", { color: INK.text, alpha: 0.55, size: 0.3, units: true, density: 0.8, width: 1.6 });
    }, { folds: [], contact: null }),
    -6.2,
    7.44,
  );

  const bin = card(world, roughen(shape.rect(3.9, 3.4), r, { amp: 0.03 }), (P) => {
    P.fill(shade(STOCK.kraft, -0.12));
    for (let k = 0; k < 4; k++) P.layer(rect(-1.95, 0.08 + k * 0.84, 1.95, 0.8 + k * 0.84), k % 2 ? STOCK.kraft : shade(STOCK.kraft, 0.12), { depth: 0.6 });
    P.layer(rect(-1.5, 0, 1.5, 2.55), INK.ruins, { depth: 1.1, lip: 0.5 });
    P.draw((g) => {
      g.fillStyle = rgba(INK.text, 0.75);
      for (let k = 1; k <= 3; k++) g.fillRect(1.5 - 0.4, (2.4 * k) / 3 - 0.025, 0.4, 0.05);
    });
    P.layer((g) => heap(g, -1.45, 3.05, 0.5), COMPOST, { depth: 0.6 });
    label(P, `${limits.compost} units`, -1.02, 2.8, 0.42, { font: MONO, weight: 500 });
  });
  rig.stand(bin, 8.9, 7.6, { rest: -0.02, yaw: 0 });
  const heapH = 2.6;
  const store = rig.riser(
    card(world, levelShape(2.9, heapH - 0.5, (u) => 0.5 * Math.sin(Math.PI * u) ** 0.6 * (1 + 0.1 * Math.sin(u * 23))), (P) => {
      P.fill(COMPOST);
      P.marks("dab", { color: shade(COMPOST, -0.4), alpha: 0.6, size: 0.2, units: true });
      P.marks("dot", { color: INK.warning, alpha: 0.7, size: 0.22, units: true, density: 0.5 });
    }, { folds: [], contact: null }),
    8.9,
    7.44,
  );

  // ---------------------------------------------------------------- beds: a wall to read against, crops, two strips, a tag
  const tagShape = shape.roundedRect(3.7, 1.5, 0.16);
  const tagHole = move(shape.ngon(12, 0.11), 1.55, 1.2);
  const tagPaint = (kind: Limit): Paint => (P) => {
    const tone = kind === "water" ? INK.scientific : kind === "nutrients" ? INK.warning : INK.recovery;
    P.fill(STOCK.paper);
    P.layer(rect(-1.85, 0, -0.95, 1.5), tone, { depth: 0.6 });
    P.draw((g) => {
      g.fillStyle = INK.obsidian;
      if (kind === "water") drop(g, -1.4, 0.72, 0.6);
      else if (kind === "nutrients") heap(g, -1.4, 0.9, 0.58);
      else {
        g.beginPath();
        g.arc(-1.4, 0.75, 0.27, 0, Math.PI * 2);
        g.fill();
      }
    });
    label(P, kind === "none" ? "no limit" : kind, -0.78, 0.55, 0.54);
  };
  const tagCard = (kind: Limit) => card(world, tagShape, tagPaint(kind), { back: "kraft", holes: [tagHole], thickness: 0.06 });
  // One tag per field. It lies face down until a season has run, then shows what limited that field.
  const faces: Record<Limit, CardMesh["material"][number]> = {
    water: tagCard("water").material[0]!,
    nutrients: tagCard("nutrients").material[0]!,
    none: tagCard("none").material[0]!,
  };

  const parts = beds.map((b, i) => {
    const wall = card(world, roughen(shape.rect(b.w + 0.36, 3.9), r, { amp: 0.035 }), (P) => {
      P.fill(STOCK.concrete);
      P.gradient(mix(STOCK.concrete, STOCK.paper, 0.25), STOCK.concreteDark);
      P.marks("panel", { color: INK.ruins, alpha: 0.12, size: 0.28 });
      P.draw((g) => {
        // The growth scale: quarter lines, a heavier line where a crop is fully grown, and a broken red line at 75%,
        // below which the game counts a crop as failed.
        for (let k = 1; k <= 4; k++) {
          g.fillStyle = rgba(INK.obsidian, k === 4 ? 0.75 : 0.28);
          if (k / 4 !== FAIL_BELOW) g.fillRect(-b.w / 2 - 0.18, (CROP_H * k) / 4 - (k === 4 ? 0.035 : 0.02), b.w + 0.36, k === 4 ? 0.07 : 0.04);
        }
        g.fillStyle = shade(INK.critical, -0.25);
        if (FAIL_BELOW > 0) for (let x = -b.w / 2 - 0.18; x < b.w / 2 + 0.18; x += 0.42) g.fillRect(x, CROP_H * FAIL_BELOW - 0.035, 0.26, 0.07);
      });
      P.layer(move(shape.mound(P.r, { w: Math.min(2.2, b.w * 0.6), h: 0.55 }), b.w * 0.2), INK.moss, { depth: 0.7 });
      P.marks("leaf", { color: INK.recovery, alpha: 0.85, size: 0.13, units: true, density: 0.5, region: { x0: -b.w / 2, y0: 0, x1: b.w / 2, y1: 0.4 } });
    });
    rig.stand(wall, b.x0 + b.w / 2, Y_WALL, { rest: -0.03, yaw: 0, key: `wall${i}` });

    const draw = CROPS[b.f.crop] ?? beans;
    const prints = [0, 1].map((v) => {
      const [pts, paint] = drawnPiece(draw(v), { w: 1.24, h: CROP_H + 0.06, name: b.f.crop });
      return { pts, mesh: card(world, pts, paint, { folds: [], contact: null }) };
    });
    const crops: Riser[] = [];
    const perRow = Math.ceil(b.cards / 2);
    for (let n = 0; n < b.cards; n++) {
      const row = n < perRow ? 0 : 1;
      const k = row ? n - perRow : n;
      const src = prints[(k + row) % 2]!;
      const mesh: CardMesh = n < 2 ? prints[n]!.mesh : twin(src.mesh, src.pts);
      crops.push(rig.riser(mesh, b.x0 + (b.w / perRow) * (k + 0.5) + (r() - 0.5) * 0.08, Y_ROWS[row]!, { delay: 0.25 + k * 0.05 + row * 0.08 }));
    }

    const strip = (y: number, x0: number, paint: Paint) =>
      rig.strip(card(world, stripShape(b.drain - x0 + 0.9), paint, { folds: [], contact: null, thickness: 0.06 }), x0, y, b.drain, { delay: 0.2 });
    const water = strip(Y_WATER, b.x0, (P) => {
      P.fill(INK.scientific);
      P.marks("wave", { color: INK.text, alpha: 0.6, size: 0.22, units: true, width: 1.5 });
    });
    const feed = strip(Y_FEED, b.x0 + b.base, (P) => {
      P.fill(COMPOST);
      P.marks("dot", { color: INK.warning, alpha: 0.75, size: 0.2, units: true, density: 0.7 });
    });

    const tag = rig.turner(tagCard("water"), b.x0 + 1.85, -4.25, faces, { rest: -0.2, yaw: 0, key: `tag${i}` });
    return { crops, water, feed, tag };
  });

  // ---------------------------------------------------------------- the tally and its flag
  const tally = rig.strip(
    card(world, stripShape(TALLY.len + 1.3), (P) => {
      P.fill(INK.warning);
      P.marks("tick", { color: shade(INK.warning, -0.45), alpha: 0.6, size: 0.2, units: true });
    }, { folds: [], contact: null, thickness: 0.06 }),
    TALLY.x0,
    TALLY.y,
    TALLY.x0 + TALLY.len + 0.4,
    { delay: 0.6 },
  );
  const [flagPts, flagPaint] = drawnPiece((g, ink) => {
    g.fillStyle = ink(STOCK.kraft);
    fillLimb(g, -0.6, 0, -0.6, 1.3, -0.6, 2.5, 0.13, 0.11);
    g.fillStyle = ink(INK.recovery);
    g.beginPath();
    g.moveTo(-0.62, 2.48);
    g.lineTo(0.9, 2.02);
    g.lineTo(-0.62, 1.5);
    g.fill();
    g.fillStyle = ink(INK.obsidian, "print");
    g.beginPath();
    g.arc(-0.2, 2.0, 0.15, 0, Math.PI * 2);
    g.fill();
  }, { w: 2, h: 2.6, name: "flag" });
  // The flag comes up out of its slit only when the engine says the target is met.
  const flag = rig.riser(card(world, flagPts, flagPaint, { folds: [], contact: null }), TALLY.x0 + limits.target * cmPerKg + 0.6, TALLY.y + 1.3, { delay: 1.1 });

  // ---------------------------------------------------------------- what has grown back
  const mound = (x: number, y: number, w: number, h: number) =>
    rig.stand(
      card(world, shape.mound(r, { w, h }), (P) => {
        P.fill(INK.moss);
        P.marks("leaf", { color: INK.recovery, alpha: 0.9, size: 0.16 });
        P.marks("dab", { color: shade(INK.moss, -0.35), alpha: 0.5, size: 0.1 });
      }),
      x,
      y,
    );
  mound(-1.9, 5.6, 2.2, 0.95);
  mound(4.2, 6.2, 2.6, 1.1);
  mound(-10.6, 9.2, 2.4, 1.0);
  const ruin = roughen([[-1.5, 0], [1.5, 0], [1.5, 2.1], [0.95, 2.25], [0.85, 3.2], [0.15, 3.4], [0.05, 2.7], [-0.6, 2.8], [-0.7, 3.8], [-1.5, 3.6]], r, { amp: 0.03 });
  rig.stand(
    card(world, ruin, (P) => {
      P.fill(STOCK.concreteDark);
      P.marks("brick", { color: INK.ruins, alpha: 0.3, size: 0.2, units: true });
      P.layer(rect(-0.9, 0.9, -0.15, 1.9), INK.ruins, { depth: 0.9 });
      P.layer(move(shape.mound(P.r, { w: 1.6, h: 0.6 }), 0.6), INK.moss, { depth: 0.7 });
    }),
    -11.0,
    7.1,
  );

  let seen: HarvestView | null = null;
  return {
    rig,
    page,
    show(view) {
      if (view === seen) return;
      seen = view;
      const res = view.result;
      const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
      const left = (stock: number, used: number) => Math.min(1, Math.max(0, (stock - used) / stock));
      level.set((left(limits.reservoir, sum(view.water)) * CROP_H) / level.height);
      store.set((left(limits.compost, sum(view.compost)) * 2.4) / store.height);
      parts.forEach((p, i) => {
        p.water.set((view.water[i] ?? 0) / L_PER_CM);
        p.feed.set((view.compost[i] ?? 0) / N_PER_CM);
        const field = res?.fields[i];
        for (const c of p.crops) c.set(field ? field.growth : SEEDLING);
        p.tag.want(field ? field.limiting : null);
      });
      tally.set(res ? res.totalYield * cmPerKg : 0);
      flag.set(res?.objectives[0]?.met ? 1 : 0);
      if (res) world.flap(0.4, true, `season${res.hash}`);
    },
  };
}
