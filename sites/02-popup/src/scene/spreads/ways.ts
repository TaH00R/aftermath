// More than one way in: the same crisis as a scene on one page and as structured text on the other,
// both standing on one printed band, because both run on one engine.
import { drawnPiece, mix, rgba, rng, roughen, shade, shape } from "../../vendor/papercraft/lib/paperkit-2d.js";
import { INK, Rig, STOCK, card, label, move, patch, printSpread, rect, stateMark, type Spread, type World } from "../kit";
import { CROP_H, beans, maize, rice } from "./valley";

export function buildWays(world: World): Spread {
  const rig = new Rig(world);
  const r = rng(61);

  const page = printSpread(world, (P) => {
    patch(P, -12.15, 2.2, -0.4, 10.15, mix(STOCK.paper, STOCK.soil, 0.24), { tear: 0.25, depth: 0.5, seed: 61 });
    patch(P, 0.4, 2.2, 12.15, 10.15, mix(STOCK.paper, INK.scientific, 0.2), { tear: 0.25, depth: 0.5, seed: 62 });
    P.marks("hatch", { color: shade(STOCK.soil, -0.3), alpha: 0.3, size: 0.24, units: true, region: { x0: -11.2, y0: 4.3, x1: -1.6, y1: 6.7 } });

    // One band under both pages: whichever way in you choose, it is the same engine.
    P.layer(rect(-12.1, -0.2, 12.1, 1.5), INK.ruins, { depth: 0.8 });
    label(P, "3D scene", -11.6, 0.42, 0.74, { weight: 600, color: INK.text });
    label(P, "Structured text", 0.9, 0.42, 0.74, { weight: 600, color: INK.text });
    P.draw((g) => {
      // Two lines run from the band to one box.
      g.strokeStyle = rgba(INK.obsidian, 0.75);
      g.lineWidth = 0.07;
      g.lineJoin = "round";
      for (const x of [-6.2, 6.2]) {
        g.beginPath();
        g.moveTo(x, -0.2);
        g.lineTo(x, -2.0);
        g.lineTo(x < 0 ? -3.4 : 3.4, -2.0);
        g.stroke();
      }
    });
    P.layer(shape.roundedRect(6.8, 1.5, 0.12).map(([x, y]): [number, number] => [x, y - 2.75]), INK.warning, { depth: 0.7 });
    label(P, "One engine", 0, -2.28, 0.72, { weight: 700, align: "center" });

    stateMark(P, "in-progress", -11.35, -5.05, 0.62);
    label(P, "In progress", -10.75, -5.28, 0.62, { weight: 500 });
    label(P, "Ways in", -11.7, -8.4, 1.7, { weight: 700 });
    label(P, "The same crisis, more than one way in", -11.62, -9.45, 0.56, { weight: 500, color: INK.ruins });
  });

  // Left page: the crisis as a scene.
  const wall = card(world, roughen(shape.rect(9.8, 3.9), r, { amp: 0.035 }), (P) => {
    P.fill(STOCK.concrete);
    P.gradient(mix(STOCK.concrete, STOCK.paper, 0.25), STOCK.concreteDark);
    P.marks("panel", { color: INK.ruins, alpha: 0.12, size: 0.28 });
    P.layer(move(shape.mound(P.r, { w: 2.6, h: 0.6 }), 2.4), INK.moss, { depth: 0.7 });
    P.layer(move(shape.mound(P.r, { w: 1.8, h: 0.45 }), -3.1), INK.recovery, { depth: 0.6 });
  });
  rig.stand(wall, -6.4, 7.0, { rest: -0.03, yaw: 0 });
  const crops = [beans, maize, rice];
  for (let k = 0; k < 9; k++) {
    const [pts, paint] = drawnPiece(crops[Math.floor(k / 3)]!(k % 2), { w: 1.24, h: CROP_H + 0.06, name: `way${k}` });
    rig.stand(card(world, pts, paint), -10.5 + k * 1.02 + (r() - 0.5) * 0.1, k % 2 ? 5.9 : 5.0, { yaw: (r() - 0.5) * 0.1 });
  }

  // Right page: the same crisis as a sheet you can work through by keyboard.
  const sheet = card(world, shape.roundedRect(6.2, 6.6, 0.12), (P) => {
    P.fill(mix(STOCK.paper, "#ffffff", 0.45));
    P.layer(rect(-2.7, 5.45, 1.1, 5.95), INK.obsidian, { depth: 0.4 });
    for (let k = 0; k < 3; k++) {
      const y = 4.1 - k * 1.35;
      P.layer(rect(-2.7, y + 0.42, -0.6 + k * 0.3, y + 0.62), INK.ruins, { depth: 0.3 });
      P.layer(rect(-2.7, y - 0.4, 0.5, y + 0.2), mix(STOCK.paper, INK.scientific, 0.35), { depth: 0.5 });
      P.layer(rect(0.9, y - 0.4, 2.7, y + 0.2), STOCK.shade, { depth: 0.5 });
      P.layer(rect(-2.55, y - 0.2, -2.55 + [0.8, 1.2, 2.0][k]!, y), INK.obsidian, { depth: 0.2 });
    }
    P.layer(move(shape.roundedRect(3.0, 0.62, 0.12), -1.2, 0.35), INK.recovery, { depth: 0.6 });
    P.layer(rect(-2.3, 0.56, -0.2, 0.74), INK.obsidian, { depth: 0.2 });
  });
  rig.stand(sheet, 6.3, 7.4, { rest: -0.2, yaw: -0.04 });
  const keys = card(world, shape.roundedRect(5.4, 1.9, 0.16), (P) => {
    P.fill(INK.ruins);
    P.draw((g) => {
      g.fillStyle = mix(STOCK.paper, INK.moss, 0.25);
      for (let row = 0; row < 3; row++) for (let k = 0; k < 10 - row; k++) g.fillRect(-2.45 + row * 0.24 + k * 0.5, 1.36 - row * 0.5, 0.4, 0.38);
      g.fillRect(-1.3, 0.14, 2.6, 0.26);
    });
  });
  rig.stand(keys, 6.3, 3.9, { rest: -1.0, yaw: 0.03 });

  return { rig, page };
}
