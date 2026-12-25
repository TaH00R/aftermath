import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadContent } from "@aftermath/simulation/node";
import { content, diagnoseDemo, EVIDENCE_OPTIONS, harvestLimits, harvestScenario, runHarvestDemo, traceMasteryDemo } from "./demos.js";
import { STATUS } from "./status.js";

describe("bundled content", () => {
  it("is exactly what is on disk (no JSON file forgotten in content/index.ts)", () => {
    const disk = loadContent(resolve(import.meta.dirname, "../../content"));
    expect(disk.errors).toEqual([]);
    expect(content).toEqual(disk.bundle);
  });
});

describe("Harvest demo runs the real reducer", () => {
  it("reports the authored outcomes", () => {
    const equal = runHarvestDemo({ water: [333, 333, 334], compost: [0, 0, 0], prediction: 2000 });
    expect(equal).toMatchObject({ ok: true, totalYield: 1368, runoff: 166, target: 1800, reservoirLeft: 0 });
    expect(equal.objectives.map((o) => o.met)).toEqual([false, false, false]);
    expect(equal.prediction).toEqual({ value: 2000, actual: 1368, correct: false });
    expect(equal.signals).toEqual([
      { signalId: "harvest.allocation", outcome: "equal" },
      { signalId: "harvest.compost", outcome: "none" },
      { signalId: "harvest.prediction", outcome: "over" },
    ]);
    expect(equal.fields[1]).toMatchObject({ limiting: "nutrients", harvest: 300, growth: 0.5 });

    const good = runHarvestDemo({ water: [200, 300, 500], compost: [0, 15, 0] });
    expect(good).toMatchObject({ ok: true, totalYield: 2000, runoff: 0, prediction: null });
    expect(good.objectives.every((o) => o.met)).toBe(true);
  });
  it("is deterministic: the same plan gives the same hash", () => {
    const a = runHarvestDemo({ water: [150, 350, 400], compost: [0, 7, 0] });
    const b = runHarvestDemo({ water: [150, 350, 400], compost: [0, 7, 0] });
    expect(a.hash).toBe(b.hash);
    expect(runHarvestDemo({ water: [150, 350, 401], compost: [0, 7, 0] }).hash).not.toBe(a.hash);
  });
  it("passes on the engine's own message for an impossible plan", () => {
    const over = runHarvestDemo({ water: [600, 600, 600], compost: [0, 0, 0] });
    expect(over.ok).toBe(false);
    expect(over.error).toMatch(/reservoir holds 1000 L/);
    expect(runHarvestDemo({ water: [1.5, 0, 0], compost: [0, 0, 0] }).error).toMatch(/whole number/);
    expect(runHarvestDemo({ water: [0, 0, 0], compost: [9, 9, 0] }).error).toMatch(/compost/);
  });
  it("exposes the scenario's real limits", () => {
    expect(harvestLimits).toMatchObject({ reservoir: 1000, compost: 15, target: 1800 });
    expect(harvestLimits.fields.map((f) => f.waterDemand)).toEqual([200, 300, 500]);
  });
});

describe("diagnosis demo uses the authored likelihood tables", () => {
  it("offers exactly the outcomes the scenario defines", () => {
    for (const option of EVIDENCE_OPTIONS) {
      const signal = harvestScenario.diagnostics.signals.find((g) => g.id === option.signalId)!;
      expect(option.outcomes.map((o) => o.id).sort()).toEqual([...signal.outcomes].sort());
    }
  });
  it("starts at the prior and abstains", () => {
    const d = diagnoseDemo([]);
    expect(d.abstain).toBe(true);
    expect(d.hypotheses[0]).toMatchObject({ id: "h.sound", p: 0.25 });
    expect(d.hypotheses.reduce((a, h) => a + h.p, 0)).toBeCloseTo(1, 9);
  });
  it("names a misconception when the evidence supports it, and suggests the matching lab", () => {
    const d = diagnoseDemo([{ signalId: "harvest.allocation", outcome: "equal" }, { signalId: "harvest.compost", outcome: "spread" }]);
    expect(d.abstain).toBe(false);
    expect(d.hypotheses[0]!.id).toBe("h.equal-fair");
    expect(d.recommended?.id).toBe("lab.ratio-blocks");
  });
  it("abstains on a tie and picks the probe that separates the two explanations", () => {
    const d = diagnoseDemo([
      { signalId: "harvest.allocation", outcome: "over-demand" },
      { signalId: "harvest.compost", outcome: "none" },
      { signalId: "harvest.prediction", outcome: "over" },
    ]);
    expect(d.abstain).toBe(true);
    expect(d.recommended?.id).toBe("lab.limiting-factor");
  });
  it("suggests nothing for sound reasoning", () => {
    const d = diagnoseDemo([
      { signalId: "harvest.allocation", outcome: "proportional" },
      { signalId: "harvest.compost", outcome: "limiting-field" },
      { signalId: "harvest.prediction", outcome: "accurate" },
    ]);
    expect(d).toMatchObject({ proceed: true, recommended: null, abstain: false });
  });
});

describe("mastery demo uses the real BKT update", () => {
  it("replays responses and names a coarse band", () => {
    expect(traceMasteryDemo("c.limiting-factor", [])).toMatchObject({ current: 0.3, band: "No evidence yet", steps: [] });
    const one = traceMasteryDemo("c.limiting-factor", [{ correct: true, assisted: false }]);
    expect(one.steps[0]!.after).toBeCloseTo(0.7097560975609756, 9);
    expect(one.band).toBe("Developing");
    const strong = traceMasteryDemo("c.limiting-factor", Array.from({ length: 3 }, () => ({ correct: true, assisted: false })));
    expect(strong.band).toBe("Demonstrated");
    const assistedOnly = traceMasteryDemo("c.limiting-factor", Array.from({ length: 8 }, () => ({ correct: true, assisted: true })));
    expect(assistedOnly.current).toBeGreaterThan(0.85);
    expect(assistedOnly.band).toBe("Developing"); // never "Demonstrated" without independent evidence
    expect(() => traceMasteryDemo("c.nope", [])).toThrow();
  });
});

describe("status list", () => {
  it("claims nothing about learners or conformance as done", () => {
    for (const item of STATUS.filter((s) => /study|audit/i.test(s.label))) expect(item.state).toBe("planned");
  });
});
