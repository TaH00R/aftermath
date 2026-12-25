import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fixedBaseline } from "@aftermath/simulation";
import { authoredStudy } from "../src/authored.js";
import { AMBIGUOUS, CRISIS, addresses, beforeFollowUps, checkCases, correctResponse, crisisOf, followUp, judge, observe, stepsUntil, type Case } from "../src/cases.js";
import { engineeringChecks } from "../src/engineering.js";
import { evaluate, load } from "../src/evaluate.js";
import { perturb, recommend, trajectory } from "../src/sensitivity.js";
import { sample, simulatedStudy } from "../src/simulated.js";

const { content, cases } = load(resolve(import.meta.dirname, "../.."));
const crisis = crisisOf(content);
const byId = (id: string): Case => cases.find((c) => c.id === id)!;
const evidence = (id: string) => judge(content, observe(content, byId(id).steps)).learner.hypotheses[CRISIS]?.evidence.map((e) => `${e.signalId}:${e.outcome}`) ?? [];
const TINY = { learners: 200, replicates: 2, plansPerScenario: 3 };

describe("authored cases", () => {
  it("cover every category with enough cases to count, and every explanation the model can name", () => {
    const counts = new Map<string, number>();
    for (const c of cases) counts.set(c.category, (counts.get(c.category) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual(["additive", "ambiguous", "assisted", "equal-fair", "friction", "missing", "more-water", "sound", "unclear"]);
    for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(8);
    const nameable = crisis.diagnostics.hypotheses.filter((h) => h.kind !== "uncertain").map((h) => h.id);
    for (const h of nameable) expect(cases.some((c) => c.truth === h)).toBe(true);
    expect(cases.some((c) => c.truth === AMBIGUOUS)).toBe(true);
  });

  it("become evidence through the engine: plans worked out by hand", () => {
    // 334/333/333 L is equal, compost 5/5/5 is spread, and 400 + 400 + 666 = 1,466 kg makes 2,000 an over-prediction.
    expect(evidence("equal-01")).toEqual(["harvest.allocation:equal", "harvest.compost:spread", "harvest.prediction:over", "self.clarity:clear"]);
    // 20/300/500 L uses 820 of 1,000 L; 40 + 600 + 1,000 = 1,640 kg.
    expect(evidence("friction-02")).toEqual(["harvest.allocation:under-total", "harvest.compost:limiting-field", "harvest.prediction:over", "self.clarity:controls-hard"]);
    // 195/305/500 L is within tolerance of 200/300/500; 390 + 600 + 1,000 = 1,990 kg, so 1,950 is accurate.
    expect(evidence("sound-03")).toEqual(["harvest.allocation:proportional", "harvest.compost:limiting-field", "harvest.prediction:accurate"]);
  });

  it("missing evidence stays missing", () => {
    expect(observe(content, byId("missing-01").steps)).toEqual([]); // the season was never run
    expect(observe(content, byId("missing-03").steps)).toEqual([]); // paused at tick 4 of 10
    const baselineOnly = judge(content, observe(content, byId("missing-06").steps));
    expect(baselineOnly.learner.hypotheses[CRISIS]).toBeUndefined();
    expect(baselineOnly.director.diagnosis.abstain).toBe(true);
    // A prediction for Terrace B alone is mastery evidence, not a diagnostic signal.
    expect(evidence("missing-09")).toEqual(["harvest.allocation:proportional", "harvest.compost:none"]);
  });

  it("marks help the way the app does", () => {
    const flags = (id: string) => observe(content, byId(id).steps).map((o) => o.assisted);
    expect(flags("assisted-01").every(Boolean)).toBe(true); // help during the season
    expect(flags("assisted-02")).toEqual([false, false, false, true, true, true]); // the second attempt is assisted
    expect(flags("assisted-04")).toEqual([true, false, false]); // only the hinted answer
    expect(flags("assisted-05").at(-1)).toBe(true); // the check after a worked example
    const retry = observe(content, byId("sound-06").steps).filter((o) => o.scenarioId === "harvest-retry");
    expect(retry.length).toBe(3);
    expect(retry.every((o) => o.independent && !o.assisted)).toBe(true);
  });

  it("are rejected when they cannot be scored", () => {
    const base = byId("equal-02");
    const problems = (patch: Partial<Case>) => checkCases(content, [{ ...base, ...patch }]);
    expect(problems({})).toEqual([]);
    expect(checkCases(content, [base, base])[0]).toMatch(/duplicate id/);
    expect(problems({ truth: "h.nope" })[0]).toMatch(/not a hypothesis/);
    expect(problems({ nextStep: ["h.nope"] })[0]).toMatch(/unknown hypothesis/);
    expect(problems({ truth: "h.sound" })[0]).toMatch(/needs no next step/);
    expect(problems({ steps: [{ run: [{ type: "allocate", fieldId: "A", liters: 5000 }] }] })[0]).toMatch(/rejected 1 actions/);
    expect(problems({ steps: [{ report: "bored" }] })[0]).toMatch(/no outcome bored/);
    expect(problems({ steps: [{ intervention: "lab.ratio-blocks", response: "sideways" }] })[0]).toMatch(/not one of its options/);
  });
});

describe("follow-ups", () => {
  it("the default answer to every follow-up is the correct one", () => {
    for (const id of crisis.interventionIds) {
      const obs = followUp(content, id, correctResponse(content, id), 0);
      expect(obs.scenarioId).toBe(CRISIS);
      if (obs.source !== "self-report") expect(obs.correct).toBe(true);
    }
    expect(correctResponse(content, "clarify.controls")).toBe("same");
  });

  it("the decision point is before the first follow-up of the story", () => {
    expect(beforeFollowUps(byId("equal-03"))).toHaveLength(1);
    expect(beforeFollowUps(byId("missing-08"))).toHaveLength(0);
    expect(beforeFollowUps(byId("sound-01"))).toHaveLength(2);
  });

  it("counts offers until one addresses the target: the fixed order, worked out by hand", () => {
    // Authored order: ratio blocks, limiting factor, depletion, overflow probe, table view, controls, worked example.
    const baseline = (id: string) => {
      const c = byId(id);
      return stepsUntil(content, c, judge(content, observe(content, beforeFollowUps(c))).learner, (l) => fixedBaseline(crisis, l));
    };
    expect(baseline("equal-01")).toBe(1); // ratio blocks addresses equal shares
    expect(baseline("more-water-01")).toBe(2); // the limiting factor lab addresses more water
    expect(baseline("additive-01")).toBe(2);
    expect(baseline("unclear-01")).toBe(5); // the table view is fifth
    expect(baseline("friction-03")).toBe(6); // the controls clarification is sixth
    const c = byId("friction-03");
    expect(stepsUntil(content, c, judge(content, []).learner, () => null)).toBeNull(); // a policy that offers nothing
    expect(addresses(content, "lab.limiting-factor", ["h.additive"])).toBe(true);
    expect(addresses(content, "lab.depletion", ["h.additive"])).toBe(false);
    expect(addresses(content, null, ["h.additive"])).toBe(false);
  });

  it("scores the fixed order on three cases as worked out by hand", () => {
    // The fixed order starts with ratio blocks: on target for equal shares, sixth offer for friction, never silent for sound reasoning.
    const study = authoredStudy(content, [byId("equal-01"), byId("sound-03"), byId("friction-03")]);
    expect(study.counts).toMatchObject({ cases: 3, withOneExplanation: 3, ambiguous: 0 });
    expect(study.baseline.firstRelevant).toEqual({ k: 1, n: 2, rate: 0.5 });
    expect(study.baseline.firstNothing).toEqual({ k: 0, n: 2, rate: 0 });
    expect(study.baseline.steps).toEqual({ n: 2, atFirst: 1, reached: 2, never: 0, median: 3.5, mean: 3.5, max: 6 });
    expect(study.baseline.nothingWhenSound).toEqual({ k: 0, n: 1, rate: 0 });
    expect(study.baseline.offered).toEqual({ "lab.ratio-blocks": 3 });
    // With no model: ratio blocks and the worked example address equal shares, the controls clarification addresses friction.
    expect(study.constantFirstOffer.map((x) => x.relevant.k)).toEqual([1, 0, 0, 0, 0, 1, 1]);
    expect(study.director.firstRelevant.n).toBe(2); // the sound case lists no next step, so it is not scored for relevance
    expect(study.director.nothingWhenSound.n).toBe(1);
  });
});

describe("sensitivity tools", () => {
  it("the copied selection rule gives the engine's recommendation for every case", () => {
    for (const c of cases)
      for (const steps of [c.steps, beforeFollowUps(c)]) {
        const d = judge(content, observe(content, steps)).director;
        expect(recommend(d), c.id).toBe(d.recommended);
      }
  });

  it("a perturbation of size zero changes nothing, and any size keeps tables normalised", () => {
    // Renormalising can move the last digit of a float, so numbers are compared to 12 decimals.
    const rounded = (x: unknown) => JSON.stringify(x, (_, v: unknown) => (typeof v === "number" ? Number(v.toFixed(12)) : v));
    for (const group of ["priors", "likelihoods", "thresholds", "weights", "bkt"] as const) {
      const same = perturb(content, group, 0, () => 0.9);
      expect(rounded(same.content), group).toBe(rounded(content));
      expect(same.weights).toEqual({ rel: 1, burden: 0.5 });
    }
    const before = JSON.stringify(content);
    const priors = perturb(content, "priors", 0.5, () => 0.123).content.scenarios[0]!.diagnostics.hypotheses;
    expect(priors.reduce((a, h) => a + h.prior, 0)).toBeCloseTo(1, 12);
    const tables = perturb(content, "likelihoods", 0.5, uneven());
    for (const signal of tables.content.scenarios[0]!.diagnostics.signals)
      for (const row of Object.values(signal.likelihoods)) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(tables.content.scenarios[1]!.diagnostics).toBe(tables.content.scenarios[0]!.diagnostics); // the retry still shares the crisis model
    expect(perturb(content, "weights", 0.5, () => 1).weights).toEqual({ rel: 1.5, burden: 0.75 });
    expect(JSON.stringify(content)).toBe(before); // the authored content is never touched
  });

  it("mastery trajectories match hand calculations", () => {
    // prior .3, slip .1, guess .1, transit .15, one correct answer: .27 / (.27 + .07) = .7941; + .2059 * .15 = .825
    expect(trajectory({ prior: 0.3, slip: 0.1, guess: 0.1, transit: 0.15 }, "1")).toEqual([0.3, expect.closeTo(0.825, 12)]);
    const p = { prior: 0.3, slip: 0.1, guess: 0.2, transit: 0.15 };
    expect(trajectory(p, "0")[1]).toBeCloseTo(0.1932203390, 9); // .03 / .59, then the learning step
    expect(trajectory(p, "A")[1]).toBeCloseTo(0.4826086957, 9); // guess raised to .6: .27 / .69
    expect(trajectory(p, "a")[1]).toBeCloseTo(0.2322580645, 9); // guess raised to .6: .03 / .31
    expect(trajectory(p, "1100")).toHaveLength(5);
  });
});

/** A fixed, uneven stream of numbers in [0, 1) for the normalisation check. */
function uneven(): () => number {
  let i = 0;
  return () => ((i++ * 37) % 100) / 100;
}

describe("simulated learners", () => {
  it("samples an index from a discrete distribution", () => {
    // Cumulative edges at 0.1 and 0.3: below 0.1 is the first outcome, from 0.1 the second, above 0.3 the third.
    const at = (u: number) => sample(() => u, [0.1, 0.2, 0.7]);
    expect([at(0), at(0.05), at(0.1), at(0.29), at(0.31), at(0.99)]).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it("is reproducible for a seed and counts every learner at every evidence count", () => {
    const a = simulatedStudy(content, 7, 150);
    expect(JSON.stringify(simulatedStudy(content, 7, 150))).toBe(JSON.stringify(a));
    expect(JSON.stringify(simulatedStudy(content, 8, 150))).not.toBe(JSON.stringify(a));
    expect(a.byEvidence).toHaveLength(crisis.diagnostics.signals.length + crisis.interventionIds.length);
    expect(Object.values(a.truthCounts).reduce((x, y) => x + y, 0)).toBe(150);
    for (const row of a.byEvidence) expect(row.top1.n).toBe(150);
    expect(a.byEvidence[0]!.abstained.k).toBe(150); // one piece of evidence is never enough
  });
});

describe("engineering checks", () => {
  it("every seeded plan replays, forks and rejects as the engine promises", () => {
    const logs = cases.map((c) => observe(content, c.steps));
    const e = engineeringChecks(content, logs, 11, 4);
    expect(e.scenarios).toEqual(["harvest", "harvest-retry"]);
    expect(e.plans).toBe(4 * e.scenarios.length);
    for (const key of ["replayedTwiceSameHashes", "steppedSameAsRun", "forkPrefixSameHash", "forkSameRemainderSameHash", "runsResubmitted"] as const) expect(e[key], key).toBe(e.plans);
    expect(e.invalidTried).toBeGreaterThan(0);
    expect(e.invalidRejected).toBe(e.invalidTried);
    expect(e.invalidSameStateObject).toBe(e.invalidTried);
    expect([e.invariantViolations, e.statesChangedByInvalid, e.runsChangedByResubmission]).toEqual([0, 0, 0]);
    expect(Object.values(e.rejectCodes).reduce((a, b) => a + b, 0)).toBe(e.invalidTried);
    for (const key of ["resubmissionChangedNothing", "reorderedDuplicatedSameState", "sameRecommendationInStructuredView"] as const) expect(e.cases[key], key).toBe(cases.length);
  });
});

describe("the whole evaluation", () => {
  it("gives byte-identical results on a second run", { timeout: 60_000 }, () => {
    const first = evaluate(content, cases, TINY);
    const second = evaluate(content, cases, TINY);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(first.meta.cases.total).toBe(cases.length);
    expect(first.authored.counts.cases).toBe(cases.length);
    expect(first.sensitivity.selectionRuleMatchesEngine.k).toBe(first.sensitivity.selectionRuleMatchesEngine.n);
  });
});
