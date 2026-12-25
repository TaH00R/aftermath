import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyObservation, causesFor, claimObservation, claimOutcome, diagnose, flowsOf, judgeClaim, learnerFromLog, objectsOf, replay, moduleFor, runObservations, type BaseState, type Measured } from "../src/index.js";
import { loadCauses, loadContent } from "../src/content/node-loader.js";

const dir = resolve(import.meta.dirname, "../../../content");
const content = loadContent(dir).bundle;
const harvest = content.scenarios.find((s) => s.id === "harvest")!;
const fields = causesFor(loadCauses(dir, content).causes, harvest, "field");
const plan = (water: number[], compost: number[], run = false): BaseState =>
  replay(moduleFor(harvest), harvest, [
    ...["A", "B", "C"].flatMap((fieldId, i) => [{ type: "allocate", fieldId, liters: water[i] }, { type: "compost", fieldId, units: compost[i] }]),
    ...(run ? [{ type: "run" }] : []),
  ]).state;
const read = (state: BaseState, objectId: string, ...labels: string[]): Measured[] =>
  objectsOf(harvest, state).find((o) => o.id === objectId)!.facts.filter((f) => labels.includes(f.label)).map((f) => ({ objectId, ...f }));
const EQUAL = plan([333, 333, 334], [5, 5, 5]);

describe("judging a claim by its readings", () => {
  const judge = (cause: string, id: string, cited: Measured[]) => judgeClaim(fields, `harvest.${cause}`, id, cited);
  it("a claim without readings is a guess", () => expect(judge("water-short", "C", []).support).toBe("guess"));
  it("says which reading is missing", () => expect(judge("water-short", "C", read(EQUAL, "C", "Water allocated"))).toMatchObject({ support: "incomplete", missing: ["Water demand"] }));
  it("supported: C gets 334 L of 500 L, and nutrients are named as untested", () => {
    const j = judge("water-short", "C", read(EQUAL, "C", "Water allocated", "Water demand"));
    expect(j).toMatchObject({ support: "supported", finding: "Water allocated is 334 L and Water demand is 500 L, so the first is smaller." });
    expect(j.open.map((c) => c.id)).toContain("harvest.nutrients-short");
  });
  it("unsupported: A gets more than it needs", () => expect(judge("water-short", "A", read(EQUAL, "A", "Water allocated", "Water demand")).support).toBe("unsupported"));
  it("ambiguous: B is short of water and of nutrients, and the readings cannot decide", () => {
    const state = plan([200, 200, 500], [0, 5, 0]);
    const j = judge("water-short", "B", read(state, "B", "Water allocated", "Water demand", "Nutrients"));
    expect(j.support).toBe("ambiguous");
    expect(j.rivals.map((c) => c.id)).toEqual(["harvest.nutrients-short"]);
  });
  it("a smallest share needs another object to compare with, and an equal share is not smaller", () => {
    expect(judge("smaller-share", "A", read(EQUAL, "A", "Water allocated")).support).toBe("incomplete");
    expect(judge("smaller-share", "A", [...read(EQUAL, "A", "Water allocated"), ...read(EQUAL, "B", "Water allocated")]).support).toBe("unsupported");
  });
  it("uses only what was cited: an old reading gives the old answer", () => {
    const old = read(plan([200, 300, 100], [0, 0, 0]), "C", "Water allocated", "Water demand");
    expect(judge("water-short", "C", old).finding).toContain("100 L");
  });
});

describe("claims as evidence", () => {
  it("several claims count as the weakest, and none is not evidence", () => {
    expect(claimOutcome(["supported", "ambiguous"])).toBe("ambiguous");
    expect(claimOutcome(["supported", "incomplete", "unsupported"])).toBe("guess");
    expect(claimOutcome([])).toBeNull();
    expect(claimObservation(content, harvest, [], "x", { seq: 1 })).toBeNull();
  });
  it("moves the barrier hypotheses and never mastery", () => {
    const o = claimObservation(content, harvest, ["supported"], "harvest#1", { seq: 1 })!;
    const s = applyObservation(content, learnerFromLog(content, []), o);
    expect(s.mastery).toEqual({});
    expect(s.hypotheses.harvest!.evidence).toHaveLength(1);
  });
  it("Archive still abstains on an ambiguous season when the claim is ambiguous too", () => {
    const state = replay(moduleFor(harvest), harvest, [
      { type: "allocate", fieldId: "A", liters: 100 }, { type: "allocate", fieldId: "B", liters: 500 }, { type: "allocate", fieldId: "C", liters: 400 },
      { type: "predict", metric: "totalYield", value: 2000 }, { type: "run" },
    ]).state;
    const log = runObservations(content, harvest, state, "harvest#1", { seq: 1 });
    const claim = claimObservation(content, harvest, ["ambiguous"], "harvest#1", { seq: 50 })!;
    for (const l of [log, [...log, claim]]) {
      const h = learnerFromLog(content, l).hypotheses.harvest!;
      expect(diagnose(harvest.diagnostics, "harvest", h.posterior, h.evidence.length).abstain).toBe(true);
    }
  });
});

describe("Basin", () => {
  const water = (readings: Measured[], state = EQUAL) => flowsOf(harvest, state, readings).filter((f) => f.what === "Water").map((f) => [f.known, f.amount]);
  it("knows nothing before anything is read", () => expect(flowsOf(harvest, EQUAL, []).every((f) => f.known === "uncertain" && f.amount === null)).toBe(true));
  it("works out the third flow from the total and the other two", () => {
    const r = [...read(EQUAL, "reservoir", "Allocated"), ...read(EQUAL, "A", "Water allocated"), ...read(EQUAL, "B", "Water allocated")];
    expect(water(r)).toEqual([["observed", "333 L"], ["observed", "333 L"], ["inferred", "334 L"]]);
  });
  it("forgets a reading that the plan has overtaken", () => expect(water(read(EQUAL, "A", "Water allocated"), plan([100, 0, 0], [0, 0, 0]))[0]).toEqual(["uncertain", null]));
  it("shows the harvest only once it was read after growing", () => {
    const done = plan([200, 300, 500], [0, 15, 0], true);
    expect(flowsOf(harvest, done, read(done, "A", "Harvest")).find((f) => f.id === "harvest/A")).toMatchObject({ known: "observed", amount: "400 kg" });
  });
});
