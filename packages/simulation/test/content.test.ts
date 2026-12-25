import { describe, expect, it } from "vitest";
import type { ContentBundle } from "@aftermath/contracts";
import { resolveVariants } from "../src/content/resolve.js";
import { validateContent } from "../src/content/validate.js";
import { content, contentErrors } from "./helpers.js";

/** Deep-copy the valid bundle, apply one defect, and return the validator's errors. */
function broken(mutate: (b: ContentBundle) => void): string[] {
  const copy = structuredClone(content);
  mutate(copy);
  return validateContent(copy);
}

describe("authored content", () => {
  it("passes JSON Schema and semantic validation", () => {
    expect(contentErrors).toEqual([]);
    expect(validateContent(content)).toEqual([]);
  });
  it("resolves scenario variants by inheritance", () => {
    const retry = content.scenarios.find((s) => s.id === "harvest-retry")!;
    const base = content.scenarios.find((s) => s.id === "harvest")!;
    expect(retry.kind).toBe("harvest");
    expect(retry.independent).toBe(true);
    expect(retry.diagnostics).toEqual(base.diagnostics);
    expect(retry.objectives[0]!.value).toBe(1550);
    expect(() => resolveVariants([{ id: "a", variantOf: "missing" }])).toThrow(/not found/);
    expect(() => resolveVariants([{ id: "a", variantOf: "b" }, { id: "b", variantOf: "a" }])).toThrow(/cycle/);
  });
  it("keeps transfer tasks in a different context from the crisis, with different numbers", () => {
    for (const s of content.scenarios) {
      for (const id of s.transferAssessmentIds) {
        const a = content.assessments.find((x) => x.id === id)!;
        expect(a.independent).toBe(true);
        expect(a.context.toLowerCase()).not.toContain("terrace");
        expect(a.prompt).not.toMatch(/1,?000 L|200 L|500 L/);
      }
    }
  });
});

describe("content validator catches defects", () => {
  it("prerequisite cycles", () => {
    const errs = broken((b) => {
      b.concepts.find((c) => c.id === "c.ratio")!.prerequisites = ["c.equity-equality"];
    });
    expect(errs.some((e) => e.includes("cycle"))).toBe(true);
  });
  it("unknown references", () => {
    expect(broken((b) => void b.scenarios[0]!.interventionIds.push("lab.nope")).some((e) => e.includes("unknown intervention lab.nope"))).toBe(true);
    expect(broken((b) => void b.assessments[0]!.conceptIds.push("c.nope")).some((e) => e.includes("unknown concept c.nope"))).toBe(true);
    expect(broken((b) => void b.misconceptions[0]!.evidence.push("harvest.allocation:sideways")).some((e) => e.includes("matches no signal outcome"))).toBe(true);
  });
  it("likelihood rows that do not sum to one, or are missing", () => {
    const sums = broken((b) => {
      b.scenarios[0]!.diagnostics.signals[0]!.likelihoods["h.sound"] = [0.7, 0.05, 0.05, 0.05, 0.2];
    });
    expect(sums.some((e) => e.includes("sums to"))).toBe(true);
    const missing = broken((b) => {
      delete b.interventions[0]!.expectedObservations.likelihoods["h.friction"];
    });
    expect(missing.some((e) => e.includes("no likelihood row for hypothesis h.friction"))).toBe(true);
  });
  it("priors that do not sum to one", () => {
    expect(broken((b) => void (b.scenarios[0]!.diagnostics.hypotheses[0]!.prior = 0.5)).some((e) => e.includes("priors sum"))).toBe(true);
  });
  it("orphaned content and missing transfer", () => {
    const orphan = broken((b) => {
      b.scenarios.forEach((s) => (s.interventionIds = s.interventionIds.filter((i) => i !== "lab.depletion")));
    });
    expect(orphan.some((e) => e.includes("intervention lab.depletion: not referenced"))).toBe(true);
    expect(broken((b) => void (b.scenarios[0]!.transferAssessmentIds = [])).some((e) => e.includes("transfer assessment"))).toBe(true);
  });
  it("objectives or predictions that use metrics the reducer does not produce", () => {
    expect(broken((b) => void (b.scenarios[0]!.objectives[0]!.metric = "happiness")).some((e) => e.includes("unknown metric happiness"))).toBe(true);
  });
  it("signal tables that drift from what the reducer emits", () => {
    const errs = broken((b) => {
      const sig = b.scenarios.find((s) => s.kind === "harvest")!.diagnostics.signals.find((g) => g.id === "harvest.compost")!;
      sig.outcomes = ["limiting-field", "spread", "none", "elsewhere"];
    });
    expect(errs.some((e) => e.includes("differ from the reducer"))).toBe(true);
  });
  it("interventions without an equivalent text representation", () => {
    expect(broken((b) => void (b.interventions[0]!.representations = ["visual3d"])).some((e) => e.includes('"text" representation'))).toBe(true);
  });
  it("invalid initial states and executable markup", () => {
    const init = broken((b) => {
      (b.scenarios.find((s) => s.kind === "harvest")!.initialState as { fields: { waterDemand: number }[] }).fields[0]!.waterDemand = 0;
    });
    expect(init.some((e) => e.includes("initial state rejected"))).toBe(true);
    expect(broken((b) => void (b.concepts[0]!.summary = '<script>alert("x")</script>')).some((e) => e.includes("executable"))).toBe(true);
  });
  it("unpaired parallel forms and uninformative BKT parameters", () => {
    expect(broken((b) => void (b.assessments = b.assessments.filter((a) => a.id !== "a.harvest.post-ratio"))).some((e) => e.includes("parallel form group harvest-ratio"))).toBe(true);
    expect(broken((b) => void (b.concepts[0]!.bkt = { prior: 0.3, slip: 0.5, guess: 0.5, transit: 0.1 })).some((e) => e.includes("guess + slip"))).toBe(true);
  });
});
