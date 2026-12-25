// The city: four districts and four tools. What is built stands. What is in progress is partly cut out.
// What is only designed is printed as a cutting line and has not been cut.
import { STATE_LABEL, type BuildState } from "@aftermath/showcase";
import { drawnPiece, mix, rgba, rng, roughen, shape, type Outline, type Painter } from "../../vendor/papercraft/lib/paperkit-2d.js";
import { INK, Rig, STOCK, card, dieLine, label, move, patch, printSpread, rect, stateMark, type Spread, type World } from "../kit";
import { EXCHANGE, HALL } from "./opening";
import { CROP_H, beans, maize, rice } from "./valley";

const COLS = [-9.2, -3.2, 3.2, 9.2];
const NEXUS: Outline = [[-2, 0], [2, 0], [2, 2.4], [1.2, 2.4], [1.2, 3.6], [0.5, 3.6], [0.5, 4.6], [-0.5, 4.6], [-0.5, 3.6], [-1.2, 3.6], [-1.2, 2.4], [-2, 2.4]];

type Line = [BuildState, string];
const DISTRICTS: { name: string; lines: Line[]; plan?: Outline }[] = [
  { name: "Fields", lines: [["built", "Engine"], ["in-progress", "Playable version"]] },
  { name: "Foundry", lines: [["planned", "Designed, not built"]], plan: HALL },
  { name: "Exchange", lines: [["planned", "Designed, not built"]], plan: EXCHANGE },
  { name: "Nexus", lines: [["planned", "Designed, not built"]], plan: NEXUS },
];
const TOOLS: { name: string; lines: Line[] }[] = [
  { name: "Echo", lines: [["built", "Replay and fork"], ["planned", "Screen"]] },
  { name: "Mirror", lines: [["planned", STATE_LABEL.planned]] },
  { name: "Archive", lines: [["planned", STATE_LABEL.planned]] },
  { name: "Nexus", lines: [["planned", STATE_LABEL.planned]] },
];

function stateLines(P: Painter, lines: Line[], x: number, y: number): void {
  lines.forEach(([state, words], k) => {
    stateMark(P, state, x + 0.2, y - k * 0.7 + 0.17, 0.44);
    label(P, words, x + 0.62, y - k * 0.7, 0.46, { weight: 500 });
  });
}

export function buildCity(world: World): Spread {
  const rig = new Rig(world);
  const r = rng(71);

  const page = printSpread(world, (P) => {
    DISTRICTS.forEach((d, i) => {
      const cx = COLS[i]!;
      patch(P, cx - 2.75, 2.6, cx + 2.75, 10.1, mix(STOCK.paper, i ? INK.moss : STOCK.soil, i ? 0.2 : 0.26), { tear: 0.22, depth: 0.5, seed: 71 + i });
      label(P, d.name, cx - 2.7, 1.3, 0.95, { weight: 700 });
      stateLines(P, d.lines, cx - 2.7, 0.5);
      if (!d.plan) return;
      const flat = move(d.plan, cx, 3.5);
      P.draw((g) => {
        g.fillStyle = rgba(STOCK.paper, 0.55);
        g.beginPath();
        flat.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.fill();
      });
      dieLine(P, flat);
      dieLine(P, [flat[0]!, flat[1]!], { fold: true, close: false });
    });

    const sx = COLS[0]!;
    dieLine(P, [[sx + 0.5, 6.8], [sx + 1.8, 6.8], [sx + 1.8, 4.3], [sx + 0.5, 4.3]], { close: false });

    TOOLS.forEach((t, i) => {
      const cx = COLS[i]!;
      dieLine(P, move(shape.roundedRect(5.3, 2.9, 0.3), cx, -5.5));
      P.draw((g) => {
        g.strokeStyle = rgba(INK.obsidian, 0.7);
        g.lineWidth = 0.05;
        g.beginPath();
        g.arc(cx + 2.2, -3.05, 0.13, 0, Math.PI * 2);
        g.stroke();
      });
      label(P, t.name, cx - 2.35, -3.6, 0.8, { weight: 700 });
      stateLines(P, t.lines, cx - 2.35, -4.4);
    });

    label(P, "The city", -11.7, -8.4, 1.7, { weight: 700 });
    label(P, "Four districts, four tools", -11.62, -9.45, 0.56, { weight: 500, color: INK.ruins });
  });

  // Fields: the engine is built, so a terrace stands with its crops.
  const fx = COLS[0]!;
  const wall = card(world, roughen(shape.rect(4.6, 3.7), r, { amp: 0.035 }), (P) => {
    P.fill(STOCK.concrete);
    P.gradient(mix(STOCK.concrete, STOCK.paper, 0.25), STOCK.concreteDark);
    P.marks("panel", { color: INK.ruins, alpha: 0.12, size: 0.28 });
    P.layer(move(shape.mound(P.r, { w: 2.2, h: 0.55 }), 1.0), INK.moss, { depth: 0.7 });
  });
  rig.stand(wall, fx, 8.3, { rest: -0.03, yaw: 0 });
  [beans, maize, rice].forEach((draw, k) => {
    const [pts, paint] = drawnPiece(draw(k), { w: 1.24, h: CROP_H + 0.06, name: `city${k}` });
    rig.stand(card(world, pts, paint), fx - 1.4 + k * 1.4, 7.3 - (k % 2) * 0.5);
  });
  // The playable version is in progress, so its screen is partly cut out: the rest is still a printed line.
  const screen = card(world, rect(-1.8, 0, 0.5, 2.5), (P) => {
    P.fill(INK.ruins);
    P.layer(rect(-1.55, 0.3, 1.55, 2.2), INK.obsidian, { depth: 0.6 });
    P.layer(rect(-1.3, 0.5, -0.7, 1.25), INK.recovery, { depth: 0.3 });
    P.layer(rect(-0.4, 0.5, 0.2, 1.6), INK.recovery, { depth: 0.3 });
    P.layer(rect(0.5, 0.5, 1.1, 0.95), INK.warning, { depth: 0.3 });
    P.layer(rect(-1.3, 1.85, 0.4, 2.0), INK.text, { depth: 0.2 });
  });
  rig.stand(screen, fx, 4.3, { rest: -0.1, yaw: 0 });

  return { rig, page };
}
