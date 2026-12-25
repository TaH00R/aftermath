import { describe, expect, it } from "vitest";
import { content } from "../content.js";
import { BENCHES } from "./benches/index.js";
import { BOARDS } from "./boards/index.js";

// Authored content must never reach a screen that cannot show it.
describe("every piece of authored content has its interface", () => {
  it("each kind of crisis has a board to plan on", () => {
    for (const s of content.scenarios) expect(BOARDS[s.kind], `no board for ${s.kind} (${s.id})`).toBeDefined();
  });
  it("each lab has a bench", () => {
    for (const i of content.interventions) if (i.lab) expect(BENCHES[i.lab.type], `no bench for ${i.lab.type} (${i.id})`).toBeDefined();
  });
});
