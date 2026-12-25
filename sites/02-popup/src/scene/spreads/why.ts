// Why a wrong answer happens: seven explanations kept open at once, as seven tabs in a card index.
// A tab stands as tall as its probability. A pointer rises in front of the leader only when the model names one,
// and a board stands at the front for as long as the model holds back.
import { harvestScenario, type DiagnosisDemo } from "@aftermath/showcase";
import { mix, rgba, shade, shape, type Outline, type Painter } from "../../vendor/papercraft/lib/paperkit-2d.js";
import type { CardMesh } from "../../vendor/papercraft/lib/paperkit-3d.js";
import { INK, MONO, Rig, STOCK, card, label, patch, printSpread, rect, twin, type Spread, type World } from "../kit";

/** Height of a tab that stands for 100 %. */
export const FULL = 6;
/** The two scale boards, one per page, each with room at its left edge for the scale's figures. */
export const BOARDS: [number, number][] = [[-12.1, -3.0], [0.45, 12.1]];
export const Y_BOARD = 3.3;
const TAB_W = 2.2;
const TABS = [-9.4, -6.85, -4.3, 3.2, 5.75, 8.3, 10.85];
const Y_TAB = 2.6;
const Y_POINT = 1.9;

/** A board to read heights against: a line every quarter, heavier at the half and the whole. */
export function scaleBoard(world: World, w: number): CardMesh {
  return card(world, shape.roundedRect(w, FULL + 0.55, 0.08), (P) => {
    P.fill(mix(STOCK.paper, INK.ruins, 0.14));
    P.marks("dot", { color: INK.ruins, alpha: 0.12, size: 0.03, density: 0.5 });
    P.draw((g) => {
      for (let k = 1; k <= 4; k++) {
        g.fillStyle = rgba(INK.obsidian, k % 2 ? 0.22 : 0.5);
        g.fillRect(-w / 2, (FULL * k) / 4 - 0.025, w, 0.05);
      }
    });
    label(P, "50%", -w / 2 + 0.16, FULL / 2 + 0.14, 0.5, { font: MONO, weight: 500, color: INK.ruins });
    label(P, "100%", -w / 2 + 0.16, FULL - 0.5, 0.5, { font: MONO, weight: 500, color: INK.ruins });
  });
}

export const KIND_TONE: Record<string, string> = {
  sound: INK.recovery,
  misconception: INK.warning,
  barrier: INK.scientific,
  uncertain: mix(STOCK.paper, INK.moss, 0.4),
};

/** Each kind of explanation has its own texture as well as its own ink. */
function kindMarks(P: Painter, kind: string, region?: { x0: number; y0: number; x1: number; y1: number }): void {
  const o = { color: INK.ruins, units: true, ...(region ? { region } : {}) };
  if (kind === "sound") P.marks("dot", { ...o, alpha: 0.4, size: 0.3, density: 0.5 });
  else if (kind === "misconception") P.marks("hatch", { ...o, alpha: 0.32, size: 0.22, angle: 0.5, width: 1.4 });
  else if (kind === "barrier") P.marks("brick", { ...o, alpha: 0.32, size: 0.3 });
}

export function buildWhy(world: World): Spread & { show(view: DiagnosisDemo): void } {
  const rig = new Rig(world);
  const order = harvestScenario.diagnostics.hypotheses.slice(0, TABS.length);
  const kinds = [...new Set(order.map((h) => h.kind))];

  const page = printSpread(world, (P) => {
    const tint = mix(STOCK.paper, INK.scientific, 0.16);
    patch(P, -12.15, 0.1, -0.4, 10.15, tint, { tear: 0.25, depth: 0.5, seed: 41 });
    patch(P, 0.4, 0.1, 12.15, 10.15, tint, { tear: 0.25, depth: 0.5, seed: 42 });
    P.draw((g) => {
      g.fillStyle = "rgba(40,24,12,0.6)";
      for (const x of TABS) {
        g.fillRect(x - TAB_W / 2, Y_TAB - 0.03, TAB_W, 0.06);
        g.fillRect(x - 0.5, Y_POINT - 0.03, 1, 0.06);
      }
    });
    order.forEach((_, i) => label(P, String(i + 1), TABS[i]!, 0.35, 1.5, { weight: 700, align: "center" }));

    // The key: one swatch for each kind of explanation.
    kinds.forEach((kind, k) => {
      const y = -2.9 - k * 1.05;
      P.layer(rect(-11.7, y, -10.5, y + 0.72), KIND_TONE[kind] ?? STOCK.shade, { depth: 0.6 });
      kindMarks(P, kind, { x0: -11.7, y0: y, x1: -10.5, y1: y + 0.72 });
      label(P, kind, -10.2, y + 0.16, 0.6, { weight: 500 });
    });

    label(P, "Why", -11.7, -8.4, 1.7, { weight: 700 });
    label(P, "More than one explanation", -11.62, -9.45, 0.56, { weight: 500, color: INK.ruins });
  });

  for (const [x0, x1] of BOARDS) rig.stand(scaleBoard(world, x1 - x0), (x0 + x1) / 2, Y_BOARD, { rest: -0.03, yaw: 0 });

  const tabShape = shape.roundedRect(TAB_W, FULL, 0.2);
  const prints = new Map<string, CardMesh>();
  const tabs = order.map((h, i) => {
    const proto = prints.get(h.kind);
    const tone = KIND_TONE[h.kind] ?? STOCK.shade;
    const mesh = proto
      ? twin(proto, tabShape)
      : card(world, tabShape, (P) => {
          P.fill(tone);
          kindMarks(P, h.kind);
          P.layer(rect(-TAB_W / 2, FULL - 0.4, TAB_W / 2, FULL), shade(tone, -0.3), { depth: 0.6 });
        }, { folds: [], contact: null });
    if (!proto) prints.set(h.kind, mesh);
    return rig.riser(mesh, TABS[i]!, Y_TAB, { delay: 0.5 + i * 0.07 });
  });

  // A pointer that rises in front of the leading tab, only when the model names a cause.
  const pointer: Outline = [[-0.5, 0], [0.5, 0], [0.5, 0.75], [0, 1.35], [-0.5, 0.75]];
  const first = card(world, pointer, (P) => {
    P.fill(INK.obsidian);
    P.layer(shape.ngon(18, 0.2).map(([x, y]): [number, number] => [x, y + 0.72]), STOCK.paper, { depth: 0.5 });
  }, { folds: [], contact: null });
  const pointers = order.map((_, i) => rig.riser(i ? twin(first, pointer) : first, TABS[i]!, Y_POINT, { delay: 0.9 }));

  // It lies on its face until the model holds back.
  const board = card(world, shape.roundedRect(6.4, 1.9, 0.1), (P) => {
    P.fill(STOCK.kraft);
    P.layer(rect(-3.05, 0.45, 3.05, 1.78), STOCK.paper, { depth: 0.8 });
    label(P, "Holding back", 0, 0.9, 0.66, { weight: 700, align: "center" });
  }, { back: "kraft" });
  const holding = rig.stand(board, 6.1, -3.4, { rest: -0.22, yaw: -0.05, faceDown: true, want: 0, key: "holding" });

  let seen: DiagnosisDemo | null = null;
  return {
    rig,
    page,
    show(view) {
      if (view === seen) return;
      seen = view;
      const p = new Map(view.hypotheses.map((h) => [h.id, h.p]));
      const lead = view.abstain ? null : view.hypotheses[0]?.id;
      order.forEach((h, i) => {
        tabs[i]?.set(p.get(h.id) ?? 0);
        pointers[i]?.set(h.id === lead ? 1 : 0);
      });
      holding.set(view.abstain ? 1 : 0);
    },
  };
}
