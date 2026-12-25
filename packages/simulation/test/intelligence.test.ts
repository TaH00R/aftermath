import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Observation, Signal } from "@aftermath/contracts";
import { bktPosterior, bktUpdate, P_MAX, P_MIN, predictCorrect } from "../src/intelligence/bkt.js";
import { fixedBaseline, rankInterventions } from "../src/intelligence/director.js";
import { diagnose, entropyBits, expectedInfoGain, outcomeDistribution, priorOf, updatePosterior } from "../src/intelligence/hypotheses.js";
import { applyObservation, checkAnswer, emptyLearner, learnerFromLog, masteryOf } from "../src/intelligence/learner.js";
import { CONTENT_DIR, content, scenario } from "./helpers.js";

const S = scenario("harvest");
const D = S.diagnostics;
const signal = (id: string): Signal => D.signals.find((g) => g.id === id)!;
const total = (p: Record<string, number>) => Object.values(p).reduce((a, b) => a + b, 0);

let seq = 0;
const gameplay = (signalId: string, outcome: string): Observation => ({
  id: `obs-${++seq}`, source: "gameplay-signal", refId: "harvest", scenarioId: "harvest", conceptIds: [], signalId, outcome, assisted: false, independent: false, seq,
});
const learnerWith = (...pairs: [string, string][]) => pairs.reduce((s, [sig, out]) => applyObservation(content, s, gameplay(sig, out)), emptyLearner());

describe("Bayesian knowledge tracing", () => {
  const fixture = JSON.parse(readFileSync(join(CONTENT_DIR, "fixtures/bkt-vectors.json"), "utf8")) as {
    vectors: { name: string; params: [number, number, number, number]; correct: boolean; assisted: boolean; posterior: number; next: number }[];
  };
  it.each(fixture.vectors)("matches the hand calculation: $name", (v) => {
    const [prior, slip, guess, transit] = v.params;
    const g = v.assisted ? guess + (1 - guess) * 0.5 : guess;
    expect(bktPosterior(prior, v.correct, slip, g)).toBeCloseTo(v.posterior, 9);
    expect(bktUpdate(prior, v.correct, { prior, slip, guess, transit }, v.assisted)).toBeCloseTo(v.next, 9);
  });
  it("stays finite and inside (0, 1) at the extremes", () => {
    const params = { prior: 0.3, slip: 0.1, guess: 0.2, transit: 0.15 };
    for (const p of [0, 1, -5, 7, 1e-12, 1 - 1e-12])
      for (const correct of [true, false]) {
        const next = bktUpdate(p, correct, params);
        expect(next).toBeGreaterThanOrEqual(P_MIN);
        expect(next).toBeLessThanOrEqual(P_MAX);
      }
    expect(bktPosterior(0, false, 0, 1)).toBe(0); // zero denominator is clamped, not NaN
  });
  it("orders evidence sensibly: correct > assisted correct > incorrect", () => {
    const params = { prior: 0.3, slip: 0.1, guess: 0.2, transit: 0.15 };
    const correct = bktUpdate(0.4, true, params);
    const assisted = bktUpdate(0.4, true, params, true);
    const incorrect = bktUpdate(0.4, false, params);
    expect(correct).toBeGreaterThan(assisted);
    expect(assisted).toBeGreaterThan(incorrect);
    expect(predictCorrect(0.5, params)).toBeCloseTo(0.55, 12);
  });
});

describe("Learner state", () => {
  const obs = (id: string, correct: boolean, extra: Partial<Observation> = {}): Observation => ({
    id, source: "assessment", refId: "a.harvest.baseline-limiting", conceptIds: ["c.limiting-factor"], correct, assisted: false, independent: true, seq: ++seq, ...extra,
  });
  it("ignores duplicate observation ids (idempotent)", () => {
    const once = applyObservation(content, emptyLearner(), obs("dup", true));
    const twice = applyObservation(content, once, obs("dup", true));
    expect(twice).toBe(once);
    expect(masteryOf(content, twice, "c.limiting-factor").n).toBe(1);
  });
  it("tracks assisted and independent evidence separately", () => {
    let s = applyObservation(content, emptyLearner(), obs("i1", true));
    s = applyObservation(content, s, obs("a1", true, { assisted: true, independent: false }));
    const m = masteryOf(content, s, "c.limiting-factor");
    expect(m).toMatchObject({ n: 2, nIndependent: 1, nAssisted: 1, nCorrect: 2 });
    expect(m.history.map((h) => h.assisted)).toEqual([false, true]);
    expect(m.history[1]!.after - m.history[1]!.before).toBeLessThan(m.history[0]!.after - m.history[0]!.before);
  });
  it("rebuilds the same state from a log regardless of arrival order", () => {
    const log = [obs("x1", true), obs("x2", false), obs("x3", true)];
    const forward = learnerFromLog(content, log);
    const shuffled = learnerFromLog(content, [log[2]!, log[0]!, log[1]!, log[0]!]);
    expect(shuffled.mastery).toEqual(forward.mastery);
  });
  it("does not update mastery from barrier-only signals", () => {
    const s = learnerWith(["self.clarity", "controls-hard"]);
    expect(Object.keys(s.mastery)).toEqual([]);
    expect(s.hypotheses.harvest!.evidence).toHaveLength(1);
  });
  it("starts every concept at its authored prior with no evidence", () => {
    expect(masteryOf(content, emptyLearner(), "c.ratio")).toMatchObject({ p: 0.35, n: 0 });
  });
});

describe("Barrier hypotheses", () => {
  it("starts from the normalised authored prior", () => {
    const prior = priorOf(D.hypotheses);
    expect(total(prior)).toBeCloseTo(1, 12);
    expect(prior["h.sound"]).toBeCloseTo(0.25, 12);
  });
  it("matches the hand calculation for an equal split", () => {
    // Unnormalised: sound .0125, equal .135, more-water .035, additive .014, unclear .022, friction .012, uncertain .02 (sum .2505)
    const post = updatePosterior(priorOf(D.hypotheses), signal("harvest.allocation"), "equal");
    expect(total(post)).toBeCloseTo(1, 12);
    expect(post["h.equal-fair"]).toBeCloseTo(0.135 / 0.2505, 9);
    expect(post["h.sound"]).toBeCloseTo(0.0125 / 0.2505, 9);
    expect(post["h.more-water"]).toBeCloseTo(0.035 / 0.2505, 9);
  });
  it("rejects unknown outcomes and leaves the posterior normalised after many updates", () => {
    expect(() => updatePosterior(priorOf(D.hypotheses), signal("harvest.allocation"), "sideways")).toThrow();
    let post = priorOf(D.hypotheses);
    for (let i = 0; i < 40; i++) post = updatePosterior(post, signal("harvest.compost"), i % 2 ? "spread" : "none");
    expect(total(post)).toBeCloseTo(1, 9);
  });
  it("computes entropy and non-negative expected information gain", () => {
    expect(entropyBits({ a: 0.5, b: 0.5 })).toBeCloseTo(1, 12);
    expect(entropyBits({ a: 1, b: 0 })).toBe(0);
    const prior = priorOf(D.hypotheses);
    for (const g of D.signals) {
      expect(expectedInfoGain(prior, g)).toBeGreaterThan(0);
      expect(total(Object.fromEntries(outcomeDistribution(prior, g).map((p, i) => [String(i), p])))).toBeCloseTo(1, 9);
    }
    const flat: Signal = { id: "flat", description: "uninformative", outcomes: ["x", "y"], likelihoods: Object.fromEntries(D.hypotheses.map((h) => [h.id, [0.5, 0.5]])) };
    expect(expectedInfoGain(prior, flat)).toBeCloseTo(0, 12);
  });
  it("abstains with fewer than two pieces of evidence", () => {
    const s = learnerWith(["harvest.allocation", "equal"]);
    const d = diagnose(D, "harvest", s.hypotheses.harvest!.posterior, 1);
    expect(d.abstain).toBe(true);
    expect(d.reason).toMatch(/Fewer than two/);
  });
  it("identifies 'equal is fair' from an equal split with spread compost (hand-checked 0.7215)", () => {
    const s = learnerWith(["harvest.allocation", "equal"], ["harvest.compost", "spread"]);
    const d = diagnose(D, "harvest", s.hypotheses.harvest!.posterior, 2);
    expect(d.abstain).toBe(false);
    expect(d.leading).toMatchObject({ id: "h.equal-fair" });
    expect(d.leading!.p).toBeCloseTo(0.0675 / 0.09355, 9);
  });
  it("abstains on ambiguous evidence instead of guessing", () => {
    const s = learnerWith(["harvest.allocation", "other"], ["harvest.compost", "other"]);
    const d = diagnose(D, "harvest", s.hypotheses.harvest!.posterior, 2);
    expect(d.abstain).toBe(true);
    expect(d.leading!.p).toBeLessThan(D.abstainBelow);
  });
  it("abstains when two misconceptions explain the evidence equally well", () => {
    const s = learnerWith(["harvest.allocation", "over-demand"], ["harvest.compost", "none"], ["harvest.prediction", "over"]);
    const d = diagnose(D, "harvest", s.hypotheses.harvest!.posterior, 3);
    expect(d.abstain).toBe(true);
    expect([d.leading!.id, d.runnerUp!.id].sort()).toEqual(["h.additive", "h.more-water"]);
    expect(d.leading!.p).toBeCloseTo(d.runnerUp!.p, 9);
  });
  it("recognises sound reasoning", () => {
    const s = learnerWith(["harvest.allocation", "proportional"], ["harvest.compost", "limiting-field"], ["harvest.prediction", "accurate"]);
    const d = diagnose(D, "harvest", s.hypotheses.harvest!.posterior, 3);
    expect(d.abstain).toBe(false);
    expect(d.leading!.id).toBe("h.sound");
    expect(d.leading!.p).toBeGreaterThan(0.9);
  });
});

describe("Director", () => {
  const prefs = { renderer: "3d" as const };
  const lab = (id: string, signalId: string, outcome: string): Observation => ({
    id: `lab-${++seq}`, source: "lab", refId: id, scenarioId: "harvest", conceptIds: [], signalId, outcome, assisted: false, independent: false, seq,
  });
  it("gives contrasting learners different, appropriate interventions", () => {
    const equalFair = learnerWith(["harvest.allocation", "equal"], ["harvest.compost", "spread"]);
    const additiveOrMoreWater = learnerWith(["harvest.allocation", "over-demand"], ["harvest.compost", "none"], ["harvest.prediction", "over"]);
    const friction = learnerWith(["harvest.allocation", "under-total"], ["harvest.compost", "none"], ["self.clarity", "controls-hard"]);
    const unclear = learnerWith(["harvest.allocation", "under-total"], ["harvest.compost", "none"], ["self.clarity", "instructions-unclear"]);
    expect(rankInterventions(content, equalFair, S, prefs).recommended).toBe("lab.ratio-blocks");
    expect(rankInterventions(content, additiveOrMoreWater, S, prefs).recommended).toBe("lab.limiting-factor");
    expect(rankInterventions(content, friction, S, prefs).recommended).toBe("clarify.controls");
    expect(rankInterventions(content, unclear, S, prefs).recommended).toBe("clarify.table-view");
  });
  it("uses the probe result to separate the two tied misconceptions", () => {
    const tied = learnerWith(["harvest.allocation", "over-demand"], ["harvest.compost", "none"], ["harvest.prediction", "over"]);
    const average = applyObservation(content, tied, lab("lab.limiting-factor", "lab.limiting", "average"));
    const max = applyObservation(content, tied, lab("lab.limiting-factor", "lab.limiting", "max"));
    expect(rankInterventions(content, average, S, prefs).diagnosis.leading!.id).toBe("h.additive");
    expect(rankInterventions(content, max, S, prefs).diagnosis.leading!.id).toBe("h.more-water");
  });
  it("recommends nothing when reasoning looks sound, and lets the learner proceed", () => {
    const sound = learnerWith(["harvest.allocation", "proportional"], ["harvest.compost", "limiting-field"], ["harvest.prediction", "accurate"]);
    const r = rankInterventions(content, sound, S, prefs);
    expect(r.proceed).toBe(true);
    expect(r.recommended).toBeNull();
    expect(r.ranked.every((x) => x.eligible)).toBe(true); // still available by manual choice
  });
  it("never repeats a completed intervention and caps diagnostic probes", () => {
    let s = learnerWith(["harvest.allocation", "equal"], ["harvest.compost", "spread"]);
    s = applyObservation(content, s, lab("lab.ratio-blocks", "lab.ratio", "equal"));
    let r = rankInterventions(content, s, S, prefs);
    expect(r.recommended).not.toBe("lab.ratio-blocks");
    expect(r.ranked.find((x) => x.interventionId === "lab.ratio-blocks")).toMatchObject({ eligible: false, excludedReason: "already completed" });
    s = applyObservation(content, s, lab("lab.limiting-factor", "lab.limiting", "min"));
    s = applyObservation(content, s, lab("lab.depletion", "lab.depletion", "net-flow"));
    r = rankInterventions(content, s, S, prefs);
    expect(r.capped).toBe(true);
    expect(r.ranked.find((x) => x.interventionId === "probe.saturation")).toMatchObject({ eligible: false, excludedReason: "diagnostic probe limit reached" });
    expect(r.ranked.find((x) => x.interventionId === "worked.proportional")!.eligible).toBe(true);
  });
  it("does not let access settings change what is learned: every intervention has a structured form", () => {
    const s = learnerWith(["harvest.allocation", "equal"], ["harvest.compost", "spread"]);
    const threeD = rankInterventions(content, s, S, { renderer: "3d" });
    const structured = rankInterventions(content, s, S, { renderer: "structured" });
    expect(structured.recommended).toBe(threeD.recommended);
    expect(structured.ranked.map((x) => [x.interventionId, x.eligible])).toEqual(threeD.ranked.map((x) => [x.interventionId, x.eligible]));
  });
  it("blocks on a prerequisite only when there is evidence it is weak", () => {
    const withPrereq = {
      ...content,
      interventions: content.interventions.map((i) => (i.id === "lab.ratio-blocks" ? { ...i, prerequisites: ["c.stock-flow"] } : i)),
    };
    const base = learnerWith(["harvest.allocation", "equal"], ["harvest.compost", "spread"]);
    expect(rankInterventions(withPrereq, base, S, prefs).ranked.find((x) => x.interventionId === "lab.ratio-blocks")!.eligible).toBe(true);
    const weak = applyObservation(withPrereq, base, {
      id: "weak-1", source: "assessment", refId: "x", conceptIds: ["c.stock-flow"], correct: false, assisted: false, independent: true, seq: ++seq,
    });
    expect(rankInterventions(withPrereq, weak, S, prefs).ranked.find((x) => x.interventionId === "lab.ratio-blocks")).toMatchObject({ eligible: false });
  });
  it("the fixed baseline ignores evidence (used as the comparison in evaluation)", () => {
    const a = learnerWith(["harvest.allocation", "equal"], ["harvest.compost", "spread"]);
    const b = learnerWith(["harvest.allocation", "under-total"], ["self.clarity", "controls-hard"]);
    expect(fixedBaseline(S, a)).toBe(S.interventionIds[0]);
    expect(fixedBaseline(S, b)).toBe(S.interventionIds[0]);
  });
});

describe("Answer validation", () => {
  const a = (id: string) => content.assessments.find((x) => x.id === id)!;
  it("checks numeric answers within tolerance and never trusts strings blindly", () => {
    expect(checkAnswer(a("a.harvest.baseline-ratio"), 150).correct).toBe(true);
    expect(checkAnswer(a("a.harvest.baseline-ratio"), " 150 ").correct).toBe(true);
    expect(checkAnswer(a("a.harvest.baseline-ratio"), 100).correct).toBe(false);
    expect(checkAnswer(a("a.harvest.baseline-ratio"), "abc").correct).toBe(false);
    expect(checkAnswer(a("a.harvest.baseline-ratio"), null).correct).toBe(false);
  });
  it("maps choices to diagnostic outcomes", () => {
    expect(checkAnswer(a("a.harvest.saturation-probe"), "more")).toMatchObject({ correct: false, outcome: "more" });
    expect(checkAnswer(a("a.harvest.saturation-probe"), "cap")).toMatchObject({ correct: true, outcome: "cap" });
    expect(checkAnswer(a("a.harvest.saturation-probe"), "not-an-option")).toMatchObject({ correct: false, outcome: null });
    expect(checkAnswer(a("a.harvest.table-check"), "B")).toMatchObject({ correct: true, outcome: "correct" });
    expect(checkAnswer(a("a.harvest.table-check"), "A")).toMatchObject({ correct: false, outcome: "incorrect" });
  });
  it("checks vector answers element-wise and against the total", () => {
    expect(checkAnswer(a("a.harvest.transfer-power"), [10, 20, 50]).correct).toBe(true);
    expect(checkAnswer(a("a.harvest.transfer-power"), [11, 20, 49]).correct).toBe(true);
    expect(checkAnswer(a("a.harvest.transfer-power"), [11, 21, 51]).correct).toBe(false); // each within tolerance, total above 80
    expect(checkAnswer(a("a.harvest.transfer-power"), [27, 27, 26]).correct).toBe(false);
    expect(checkAnswer(a("a.harvest.transfer-power"), [10, 20]).correct).toBe(false);
  });
});
