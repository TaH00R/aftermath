// The title spread: the city as it stands when you arrive. Dark windows, a dead pylon, an empty stall,
// a tank with little in it, and moss coming back at the foot of everything.
import { BRAND_NAME } from "../../brand";
import { drawnPiece, fillLimb, mix, rgba, rng, roughen, shade, shape, type Outline, type Paint, type Painter } from "../../vendor/papercraft/lib/paperkit-2d.js";
import { INK, Rig, STOCK, card, label, move, patch, printSpread, rect, type Spread, type World } from "../kit";

const CITY = mix(STOCK.paper, INK.moss, 0.2);

/** The foundry hall with its chimney, and the exchange hall. The city spread prints the same outlines uncut. */
export const HALL: Outline = [[-1.7, 0], [1.7, 0], [1.7, 2.2], [0.9, 3.0], [0.1, 2.2], [-0.5, 2.2], [-0.5, 4.6], [-1.1, 4.6], [-1.1, 2.2], [-1.7, 2.2]];
export const EXCHANGE: Outline = [[-1.9, 0], [1.9, 0], [1.9, 2.6], [0, 3.6], [-1.9, 2.6]];

/** A concrete front with rows of dark windows and moss at its foot. */
const front = (w: number, h: number, tone: string, sill = 0.9): Paint => (P: Painter) => {
  P.fill(tone);
  P.gradient(mix(tone, STOCK.paper, 0.22), shade(tone, -0.14));
  P.marks("window", {
    color: INK.ruins,
    dark: mix(INK.ruins, tone, 0.12),
    lit: 0,
    alpha: 0.9,
    size: 0.46,
    units: true,
    region: { x0: -w / 2 + 0.3, y0: sill, x1: w / 2 - 0.75, y1: h - 1.5 },
  });
  P.draw((g) => {
    g.strokeStyle = rgba(INK.obsidian, 0.4);
    g.lineWidth = 0.035;
    g.beginPath();
    let x = w * 0.18;
    let y = h * 0.92;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) g.lineTo((x += (P.r() - 0.4) * 0.3), (y -= 0.25 + P.r() * 0.3));
    g.stroke();
  });
  P.layer(move(shape.mound(P.r, { w: w * 0.75, h: 0.85 }), -w * 0.12), INK.moss, { depth: 0.8 });
  P.layer(move(shape.mound(P.r, { w: w * 0.42, h: 0.55 }), w * 0.26), INK.recovery, { depth: 0.6 });
  P.marks("leaf", { color: INK.recovery, alpha: 0.8, size: 0.13, units: true, density: 0.5, region: { x0: -w / 2, y0: 0, x1: w / 2, y1: 0.6 } });
};

export function buildOpening(world: World): Spread {
  const rig = new Rig(world);
  const r = rng(21);
  const cut = (pts: Outline) => roughen(pts, r, { amp: 0.03 });

  const page = printSpread(world, (P) => {
    patch(P, -12.15, 0.9, -0.4, 10.15, CITY, { tear: 0.3, depth: 0.5, seed: 31 });
    patch(P, 0.4, 0.9, 12.15, 10.15, CITY, { tear: 0.3, depth: 0.5, seed: 32 });
    // Streets, pale against the city floor, and the plots the fronts stand on.
    P.draw((g) => {
      g.strokeStyle = rgba(STOCK.paper, 0.85);
      g.lineCap = "round";
      g.lineWidth = 0.5;
      for (const y of [3.6, 6.4]) {
        g.beginPath();
        g.moveTo(-11.8, y);
        g.lineTo(11.8, y + 0.15);
        g.stroke();
      }
      g.lineWidth = 0.36;
      for (const x of [-7.4, -3.4, 2.2, 6.6, 10.6]) {
        g.beginPath();
        g.moveTo(x, 1.3);
        g.lineTo(x + 0.2, 9.8);
        g.stroke();
      }
    });
    P.marks("dab", { color: INK.moss, alpha: 0.5, size: 0.3, units: true, density: 0.16, region: { x0: -11.8, y0: 1.2, x1: 11.8, y1: 9.8 } });
    P.marks("dot", { color: INK.ruins, alpha: 0.3, size: 0.2, units: true, density: 0.2, region: { x0: -11.8, y0: 1.2, x1: 11.8, y1: 9.8 } });

    label(P, BRAND_NAME, -11.75, -5.9, 2.15, { weight: 700 });
    label(P, "Rebuild the world.", -11.6, -7.55, 0.72, { weight: 500, color: INK.ruins });
    label(P, "Rediscover your potential.", -11.6, -8.6, 0.72, { weight: 500, color: INK.ruins });
    // A rule and a folio mark, as on a title page.
    P.draw((g) => {
      g.fillStyle = INK.obsidian;
      g.fillRect(-11.6, -4.95, 10.3, 0.07);
    });
  });

  // Far row: towers.
  const towers: [number, number, number, string, Outline][] = [
    [-9.7, 2.6, 7.2, STOCK.concrete, [[-1.3, 0], [1.3, 0], [1.3, 6.4], [0.7, 6.6], [0.6, 7.2], [-0.2, 7.0], [-0.3, 6.2], [-0.9, 6.4], [-1.3, 5.6]]],
    [-5.3, 3.0, 8.6, STOCK.concreteDark, [[-1.5, 0], [1.5, 0], [1.5, 7.4], [0.9, 7.4], [0.9, 8.0], [0.24, 8.0], [0.24, 8.6], [0.04, 8.6], [0.04, 8.0], [-0.8, 8.0], [-0.9, 7.2], [-1.5, 7.3]]],
    [3.7, 2.8, 7.8, mix(STOCK.concrete, INK.moss, 0.18), [[-1.4, 0], [1.4, 0], [1.4, 7.0], [0.8, 7.8], [0.1, 7.5], [-0.2, 6.8], [-1.4, 7.1]]],
    [8.9, 3.2, 6.4, STOCK.concreteDark, [[-1.6, 0], [1.6, 0], [1.6, 5.9], [1.0, 6.4], [-0.6, 6.4], [-0.7, 5.6], [-1.6, 5.8]]],
  ];
  for (const [x, w, h, tone, pts] of towers) rig.stand(card(world, cut(pts), front(w, h, tone)), x, 7.9);

  // Middle row: the foundry hall with its cold chimney, the dead pylon, the exchange hall.
  rig.stand(
    card(world, cut(HALL), (P) => {
      P.fill(mix(STOCK.concreteDark, INK.critical, 0.22));
      P.marks("brick", { color: INK.ruins, alpha: 0.28, size: 0.2, units: true });
      P.layer(rect(0.45, 0, 1.3, 1.5), INK.ruins, { depth: 0.9 });
      P.layer(rect(-1.4, 0.9, -0.2, 1.6), mix(INK.ruins, STOCK.concrete, 0.25), { depth: 0.7 });
      P.layer(rect(-1.16, 4.1, -0.44, 4.34), INK.ruins, { depth: 0.5 });
      P.layer(move(shape.mound(P.r, { w: 1.8, h: 0.6 }), -0.8), INK.moss, { depth: 0.7 });
    }),
    -8.2,
    5.0,
  );
  const [pylonPts, pylonPaint] = drawnPiece((g, ink) => {
    g.fillStyle = ink(INK.ruins);
    fillLimb(g, -0.85, 0, -0.4, 3, -0.08, 5.9, 0.2, 0.14);
    fillLimb(g, 0.85, 0, 0.4, 3, 0.08, 5.9, 0.2, 0.14);
    for (const [y, half] of [[1.1, 0.66], [2.3, 0.5], [3.5, 0.35]] as const) {
      fillLimb(g, -half, y, 0, y + 0.5, half * 0.82, y + 1.1, 0.12, 0.12);
      fillLimb(g, half, y, 0, y + 0.5, -half * 0.82, y + 1.1, 0.12, 0.12);
    }
    g.fillRect(-1.25, 4.55, 2.5, 0.17);
    g.fillRect(-0.95, 5.3, 1.9, 0.16);
    g.fillStyle = ink(mix(INK.moss, INK.ruins, 0.3));
    for (const x of [-1.2, 1.2, -0.9, 0.9]) g.fillRect(x - 0.05, x * x > 1 ? 4.2 : 4.98, 0.1, 0.4);
  }, { w: 2.7, h: 6.1, name: "pylon" });
  rig.stand(card(world, pylonPts, pylonPaint), -2.7, 5.2);
  rig.stand(
    card(world, cut(EXCHANGE), (P) => {
      P.fill(mix(STOCK.concrete, STOCK.paper, 0.3));
      P.layer([[-1.9, 2.3], [1.9, 2.3], [1.9, 2.6], [0, 3.6], [-1.9, 2.6]], mix(STOCK.concrete, INK.warning, 0.3), { depth: 0.8 });
      for (const x of [-1.45, -0.5, 0.5, 1.45]) P.layer(rect(x - 0.17, 0.1, x + 0.17, 2.3), STOCK.concrete, { depth: 0.7 });
      P.layer(rect(-0.28, 0, 0.28, 1.35), INK.ruins, { depth: 0.8 });
      P.layer(move(shape.mound(P.r, { w: 1.4, h: 0.5 }), 1.15), INK.moss, { depth: 0.6 });
    }),
    5.7,
    5.0,
  );

  // Near row: a tank with little in it, an empty stall, and what has grown back.
  const [tankPts, tankPaint] = drawnPiece((g, ink) => {
    g.fillStyle = ink(INK.ruins);
    for (const x of [-0.75, 0.75]) fillLimb(g, x * 1.15, 0, x, 0.9, x * 0.9, 1.7, 0.16, 0.14);
    fillLimb(g, -0.86, 0.3, 0, 0.9, 0.7, 1.5, 0.1, 0.1);
    g.fillStyle = ink(STOCK.concrete);
    g.beginPath();
    g.roundRect(-1.05, 1.55, 2.1, 1.6, 0.2);
    g.fill();
    g.fillStyle = ink(INK.scientific, "print");
    g.fillRect(-0.9, 1.68, 1.8, 0.2);
    g.fillStyle = ink(rgba(INK.obsidian, 0.5), "print");
    for (const y of [2.1, 2.5, 2.9]) g.fillRect(0.55, y, 0.35, 0.05);
  }, { w: 2.5, h: 3.3, name: "tank" });
  rig.stand(card(world, tankPts, tankPaint), -10.3, 2.5);
  const [stallPts, stallPaint] = drawnPiece((g, ink) => {
    g.fillStyle = ink(STOCK.kraft);
    for (const x of [-1.4, 1.4]) g.fillRect(x - 0.08, 0, 0.16, 1.7);
    g.fillRect(-1.5, 0.62, 3, 0.2);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = ink(k % 2 ? mix(INK.critical, STOCK.paper, 0.25) : STOCK.paper);
      g.beginPath();
      g.moveTo(-1.65 + k * 0.55, 2.15);
      g.lineTo(-1.1 + k * 0.55, 2.15);
      g.lineTo(-1.05 + k * 0.55 + 0.05, 1.5);
      g.lineTo(-1.7 + k * 0.55, 1.5);
      g.fill();
    }
  }, { w: 3.6, h: 2.3, name: "stall" });
  rig.stand(card(world, stallPts, stallPaint), 7.8, 2.4);
  const moss = (x: number, y: number, w: number, h: number) =>
    rig.stand(
      card(world, shape.mound(r, { w, h }), (P) => {
        P.fill(INK.moss);
        P.marks("leaf", { color: INK.recovery, alpha: 0.9, size: 0.16 });
        P.marks("dab", { color: shade(INK.moss, -0.35), alpha: 0.5, size: 0.1 });
      }),
      x,
      y,
    );
  moss(-5.7, 2.1, 2.8, 1.05);
  moss(2.0, 2.6, 2.3, 0.9);
  moss(11.0, 4.0, 1.9, 0.8);

  // The status of the whole project, as a board set up in front of the city.
  const board = card(world, shape.roundedRect(6.4, 1.9, 0.1), (P) => {
    P.fill(STOCK.kraft);
    P.layer(rect(-3.05, 0.45, 3.05, 1.78), INK.warning, { depth: 0.8 });
    P.draw((g) => {
      g.fillStyle = INK.obsidian;
      g.beginPath();
      g.moveTo(-2.55, 1.42);
      g.lineTo(-2.25, 1.1);
      g.lineTo(-2.55, 0.78);
      g.lineTo(-2.85, 1.1);
      g.fill();
    });
    label(P, "Work in progress", -2.0, 0.9, 0.52, { weight: 700 });
  });
  rig.stand(board, 6.1, -3.4, { rest: -0.22, yaw: -0.05 });

  return { rig, page };
}
