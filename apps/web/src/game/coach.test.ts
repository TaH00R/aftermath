import { moduleFor, transition } from "@aftermath/simulation";
import { describe, expect, it } from "vitest";
import { content } from "../content.js";
import { coachFor, planned, todoFor } from "./coach.js";
import { readControls } from "./controls.js";

describe("coach", () => {
  it("points at an object that exists, in every scenario, before anything is planned", () => {
    for (const s of content.scenarios) {
      const state = moduleFor(s).init(s);
      expect(planned(s, state)).toBe(false);
      const go = coachFor(s, state).go;
      expect(moduleFor(s).entities(state, s).map((e) => e.id)).toContain(go?.select);
    }
  });
  it("never quotes what the model projects while planning", () => {
    for (const s of content.scenarios) {
      const mod = moduleFor(s);
      const state = mod.init(s);
      const words = coachFor(s, state).say;
      for (const line of mod.explain(state, s)) expect(words).not.toContain(line);
    }
  });
  it("moves on when a plan, a prediction and a run exist", () => {
    const s = content.scenarios.find((x) => x.id === "harvest")!;
    const mod = moduleFor(s);
    const go = (state: ReturnType<typeof mod.init>, action: unknown) => transition(mod, s, state, action).state;
    let state = go(mod.init(s), { type: "allocate", fieldId: "A", liters: 1000 });
    expect(coachFor(s, state).go?.panel).toBe("predict");
    state = go(state, { type: "predict", metric: "totalYield", value: 5 });
    expect(coachFor(s, state).say).toMatch(/Run the season/);
    state = go(state, { type: "run" });
    expect(todoFor(s, state).every((t) => t.done)).toBe(true);
  });
});

describe("control settings", () => {
  it("falls back to the defaults for anything unreadable", () => {
    expect(readControls("{")).toEqual(readControls(null));
    expect(readControls('{"support":"open","effects":500,"sound":true}')).toMatchObject({ support: "open", effects: 60, sound: true, shortcuts: true });
  });
});
