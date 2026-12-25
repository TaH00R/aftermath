// What you have shown: one slip of card for every answer, standing as tall as the estimate stood after it.
// The first slip is where the estimate starts. A board at the front names the band, and lies on its face while it changes.
import type { MasteryDemo } from "@aftermath/showcase";
import { mix, shape, type Paint } from "../../vendor/papercraft/lib/paperkit-2d.js";
import { makeCard } from "../../vendor/papercraft/lib/paperkit-3d.js";
import { INK, Rig, STOCK, card, label, patch, printSpread, rect, type Spread, type World } from "../kit";
import { BOARDS, FULL, Y_BOARD, scaleBoard } from "./why";

type Kind = "start" | "right" | "helped" | "wrong" | "wrongHelped";

const SLIP_W = 1.35;
const SLOTS = [0, 1, 2, 3, 4, 5].map((k) => -9.675 + 1.65 * k).concat([0, 1, 2, 3, 4, 5].map((k) => 2.925 + 1.65 * k));
const Y_SLIP = 2.6;
const BANDS: MasteryDemo["band"][] = ["No evidence yet", "Still forming", "Developing", "Demonstrated"];

/** A tick, a cross, and a ring round either when the answer had help. Drawn, so no font has to carry them. */
function answerMark(g: CanvasRenderingContext2D, kind: Kind, x: number, y: number): void {
  g.strokeStyle = g.fillStyle = INK.obsidian;
  g.lineCap = g.lineJoin = "round";
  g.lineWidth = 0.13;
  g.beginPath();
  if (kind === "start") {
    g.arc(x, y, 0.14, 0, Math.PI * 2);
    g.fill();
    return;
  }
  if (kind === "right" || kind === "helped") {
    g.moveTo(x - 0.26, y);
    g.lineTo(x - 0.07, y - 0.2);
    g.lineTo(x + 0.27, y + 0.22);
  } else {
    g.moveTo(x - 0.2, y - 0.2);
    g.lineTo(x + 0.2, y + 0.2);
    g.moveTo(x + 0.2, y - 0.2);
    g.lineTo(x - 0.2, y + 0.2);
  }
  g.stroke();
  if (kind === "helped" || kind === "wrongHelped") {
    g.lineWidth = 0.065;
    g.beginPath();
    g.arc(x, y, 0.5, 0, Math.PI * 2);
    g.stroke();
  }
}

const TONE: Record<Kind, string> = {
  start: STOCK.kraft,
  right: INK.recovery,
  helped: mix(INK.recovery, STOCK.paper, 0.5),
  wrong: mix(INK.critical, STOCK.paper, 0.18),
  wrongHelped: mix(INK.critical, STOCK.paper, 0.55),
};

const slipPaint = (kind: Kind): Paint => (P) => {
  P.fill(TONE[kind]);
  if (kind === "helped" || kind === "wrongHelped") P.marks("hatch", { color: INK.ruins, alpha: 0.16, size: 0.2, units: true, angle: 0.6 });
  P.draw((g) => answerMark(g, kind, 0, FULL - 0.62));
};

export function buildShown(world: World): Spread & { show(view: MasteryDemo): void } {
  const rig = new Rig(world);

  const page = printSpread(world, (P) => {
    const tint = mix(STOCK.paper, INK.recovery, 0.3);
    patch(P, -12.15, 0.1, -0.4, 10.15, tint, { tear: 0.25, depth: 0.5, seed: 51 });
    patch(P, 0.4, 0.1, 12.15, 10.15, tint, { tear: 0.25, depth: 0.5, seed: 52 });
    P.draw((g) => {
      g.fillStyle = "rgba(40,24,12,0.6)";
      for (const x of SLOTS) g.fillRect(x - SLIP_W / 2, Y_SLIP - 0.03, SLIP_W, 0.06);
    });
    // The key.
    const key: [Kind, string][] = [["right", "right"], ["wrong", "wrong"], ["helped", "with help"]];
    key.forEach(([kind, word], k) => {
      const y = -2.9 - k * 1.25;
      P.layer(rect(-11.7, y - 0.2, -10.5, y + 0.9), TONE[kind], { depth: 0.6 });
      P.draw((g) => answerMark(g, kind, -11.1, y + 0.35));
      label(P, word, -10.2, y + 0.16, 0.6, { weight: 500 });
    });
    label(P, "Shown", -11.7, -8.4, 1.7, { weight: 700 });
    label(P, "One idea at a time", -11.62, -9.45, 0.56, { weight: 500, color: INK.ruins });
  });

  for (const [x0, x1] of BOARDS) rig.stand(scaleBoard(world, x1 - x0), (x0 + x1) / 2, Y_BOARD, { rest: -0.03, yaw: 0 });

  // One print for each kind of answer. Every slip can wear any of them.
  const slipShape = shape.roundedRect(SLIP_W, FULL, 0.16);
  const kinds: Kind[] = ["start", "right", "helped", "wrong", "wrongHelped"];
  const protos = kinds.map((k) => card(world, slipShape, slipPaint(k), { folds: [], contact: null }));
  const faces = Object.fromEntries(kinds.map((k, i) => [k, protos[i]!.material[0]!])) as Record<Kind, (typeof protos)[number]["material"][number]>;
  const slips = SLOTS.map((x, i) => {
    const mesh = makeCard(slipShape, { materials: [...protos[0]!.material] });
    return { mesh, riser: rig.riser(mesh, x, Y_SLIP, { delay: 0.5 + i * 0.05 }) };
  });

  const bandShape = shape.roundedRect(6.4, 1.9, 0.1);
  const bandCard = (name: string) =>
    card(world, bandShape, (P) => {
      P.fill(STOCK.kraft);
      P.layer(rect(-3.05, 0.45, 3.05, 1.78), STOCK.paper, { depth: 0.8 });
      label(P, name, 0, 0.9, 0.64, { weight: 700, align: "center" });
    }, { back: "kraft" });
  const bandFaces = Object.fromEntries(BANDS.map((b) => [b, bandCard(b).material[0]!]));
  const band = rig.turner(bandCard(BANDS[0]!), 6.1, -3.4, bandFaces, { rest: -0.22, yaw: -0.05, key: "band" });

  let seen: MasteryDemo | null = null;
  return {
    rig,
    page,
    show(view) {
      if (view === seen) return;
      seen = view;
      const all: { kind: Kind; at: number }[] = [
        { kind: "start", at: view.params.prior },
        ...view.steps.map((s) => ({ kind: (s.correct ? (s.assisted ? "helped" : "right") : s.assisted ? "wrongHelped" : "wrong") as Kind, at: s.after })),
      ];
      const last = all.slice(-SLOTS.length);
      slips.forEach((s, i) => {
        const e = last[i];
        if (e) s.mesh.material[0] = faces[e.kind];
        s.riser.set(e ? e.at : 0);
      });
      band.want(view.band);
    },
  };
}
