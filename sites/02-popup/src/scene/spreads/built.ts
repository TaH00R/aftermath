// What is built: one plate for each line of the project's status record, in the record's own order.
// A plate that stands is built and tested. A plate that is partly cut out, with the rest still a printed line, is in
// progress. A plate that is only a printed cutting line is planned.
import { STATE_LABEL, STATUS, type BuildState } from "@aftermath/showcase";
import { mix, shape, type Painter } from "../../vendor/papercraft/lib/paperkit-2d.js";
import { INK, Rig, STOCK, card, dieLine, label, move, patch, printSpread, rect, stateMark, type Spread, type World } from "../kit";

const COLS = [-9.3, -3.3, 3.3, 9.3];
const W = 5.2;
const H = 3.0;
/** How much of an in-progress plate, from its left edge, has been cut out and stands. */
const CUT = 3.9;
/** Short names for the plates, by the record's own label. The full wording is in the notes beside the scene. */
const SHORT: Record<string, string[]> = {
  "Deterministic Harvest simulation": ["Harvest", "simulation"],
  "Knowledge tracing and barrier hypotheses": ["Knowledge", "tracing"],
  "Information-gain director": ["Director"],
  "Playable Harvest crisis in 3D and in structured text": ["Playable", "Harvest"],
  "Blackout and Exchange crises": ["Blackout and", "Exchange"],
  "Study with learners": ["Study with", "learners"],
  "Accessibility audit": ["Accessibility", "audit"],
};
/** A label this file has no short name for is cut to two lines of its own words. */
function nameOf(labelText: string): string[] {
  const known = SHORT[labelText];
  if (known) return known;
  const lines = [""];
  for (const word of labelText.split(" ")) {
    if ((lines[lines.length - 1] + " " + word).trim().length > 14 && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = (lines[lines.length - 1] + " " + word).trim();
  }
  return lines.slice(0, 2);
}
const TONE: Record<BuildState, string> = { built: INK.recovery, "in-progress": INK.warning, planned: STOCK.shade };
const HOW: Record<BuildState, string> = { built: "stands", "in-progress": "partly cut out", planned: "printed, not cut" };

/** The face of a plate, with its fold line on y = 0 and its middle on x = 0. */
function face(P: Painter, state: BuildState, name: string[], dx = 0, dy = 0): void {
  stateMark(P, state, dx - W / 2 + 0.55, dy + 2.37, 0.6);
  label(P, STATE_LABEL[state], dx - W / 2 + 1.05, dy + 2.2, 0.46, { weight: 500 });
  name.forEach((line, k) => label(P, line, dx - W / 2 + 0.3, dy + 1.25 - k * 0.8 - (name.length === 1 ? 0.4 : 0), 0.66, { weight: 700 }));
}

export function buildBuilt(world: World): Spread {
  const rig = new Rig(world);
  const items = STATUS.slice(0, 8);
  const count = (s: BuildState) => items.filter((i) => i.state === s).length;
  // Standing plates fill the far row, flat ones the near row, each in the record's order.
  const slot = (i: number): [number, number] => [COLS[i % 4]!, i < 4 ? 6.4 : 0.9];

  const page = printSpread(world, (P) => {
    const tint = mix(STOCK.paper, INK.moss, 0.14);
    patch(P, -12.15, 0.2, -0.4, 10.15, tint, { tear: 0.25, depth: 0.5, seed: 81 });
    patch(P, 0.4, 0.2, 12.15, 10.15, tint, { tear: 0.25, depth: 0.5, seed: 82 });
    items.forEach((item, i) => {
      const [x, y] = slot(i);
      if (item.state === "planned") {
        dieLine(P, move(shape.roundedRect(W, H, 0.1), x, y));
        face(P, item.state, nameOf(item.label), x, y);
      } else {
        // The footprint a standing plate folds down onto, and for a plate in progress the part not yet cut.
        const w = item.state === "built" ? W : CUT;
        P.layer(rect(x - W / 2, y - 0.12, x - W / 2 + w, y + 0.12), mix(STOCK.paper, INK.ruins, 0.35), { depth: 0.4 });
        if (w < W) dieLine(P, [[x - W / 2 + w, y + H], [x + W / 2, y + H], [x + W / 2, y], [x - W / 2 + w, y]], { close: false });
      }
    });

    (["built", "in-progress", "planned"] as BuildState[]).forEach((s, k) => {
      const y = -2.3 - k * 1.05;
      stateMark(P, s, -11.35, y + 0.2, 0.6);
      label(P, `${STATE_LABEL[s]}: ${HOW[s]}`, -10.75, y, 0.56, { weight: 500 });
    });
    label(P, `${count("built")} of ${items.length}`, 0.9, -3.3, 1.5, { weight: 700 });
    label(P, STATE_LABEL.built.toLowerCase(), 0.95, -4.35, 0.6, { weight: 500, color: INK.ruins });

    label(P, "Built", -11.7, -8.4, 1.7, { weight: 700 });
    label(P, "What is built", -11.62, -9.45, 0.56, { weight: 500, color: INK.ruins });
  });

  items.forEach((item, i) => {
    if (item.state === "planned") return;
    const [x, y] = slot(i);
    const outline = item.state === "built" ? shape.roundedRect(W, H, 0.1) : rect(-W / 2, 0, -W / 2 + CUT, H);
    const plate = card(world, outline, (P) => {
      P.fill(STOCK.paper);
      P.layer(rect(-W / 2, 1.95, W / 2, H), TONE[item.state], { depth: 0.6 });
      face(P, item.state, nameOf(item.label));
    }, { back: "kraft" });
    rig.stand(plate, x, y, { rest: -0.12, yaw: item.state === "built" ? (i % 2 ? 1 : -1) * 0.03 : 0, key: `plate${i}` });
  });

  return { rig, page };
}
