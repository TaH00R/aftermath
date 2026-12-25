import { describe, expect, it } from "vitest";
import type { Observation } from "@aftermath/contracts";
import { harvest, harvestSignals } from "../src/harvest.js";
import { rankInterventions } from "../src/intelligence/director.js";
import { answerObservation, labObservation, runObservations, selfReportObservation } from "../src/intelligence/evidence.js";
import { applyObservation, emptyLearner, learnerFromLog } from "../src/intelligence/learner.js";
import { allocate, content, play, scenario } from "./helpers.js";

const S = scenario("harvest");
const R = scenario("harvest-retry");
const assessment = (id: string) => content.assessments.find((a) => a.id === id)!;
const intervention = (id: string) => content.interventions.find((i) => i.id === id)!;
const byId = (obs: Observation[]) => Object.fromEntries(obs.map((o) => [o.id, o]));

const equalPlan = [...allocate(333, 333, 334), { type: "compost", fieldId: "B", units: 15 }, { type: "predict", metric: "totalYield", value: 2000 }];
const soundPlan = [...allocate(200, 300, 500), { type: "compost", fieldId: "B", units: 15 }, { type: "predict", metric: "totalYield", value: 2000 }];

describe("evidence from a run", () => {
  it("an unfinished run is not evidence", () => {
    expect(runObservations(content, S, play(S, equalPlan), "harvest#1", { seq: 0 })).toEqual([]);
    expect(runObservations(content, S, play(S, [...equalPlan, { type: "step" }]), "harvest#1", { seq: 0 })).toEqual([]);
  });

  it("the plan's signals read the same before and after the season", () => {
    for (const plan of [equalPlan, soundPlan, [...allocate(400, 300, 300)], [...allocate(100, 100, 100)]]) {
      expect(harvestSignals(play(S, [...plan, { type: "run" }]))).toEqual(harvestSignals(play(S, plan)));
    }
  });

  it("equal shares count against need-based sharing; compost on the short terrace counts for limiting factors", () => {
    const obs = byId(runObservations(content, S, play(S, [...equalPlan, { type: "run" }]), "harvest#1", { seq: 10 }));
    expect(Object.keys(obs)).toEqual(["harvest#1/signal/harvest.allocation", "harvest#1/signal/harvest.compost", "harvest#1/prediction/totalYield"]);
    expect(obs["harvest#1/signal/harvest.allocation"]).toMatchObject({ source: "gameplay-signal", outcome: "equal", conceptIds: ["c.proportional-allocation", "c.equity-equality"], correct: false, seq: 10 });
    expect(obs["harvest#1/signal/harvest.compost"]).toMatchObject({ outcome: "limiting-field", conceptIds: ["c.limiting-factor"], correct: true, seq: 11 });
    // The prediction is one response: it updates mastery and also feeds the barrier hypotheses.
    expect(obs["harvest#1/prediction/totalYield"]).toMatchObject({ source: "prediction", correct: false, signalId: "harvest.prediction", outcome: "over", seq: 12 });
    expect(Object.values(obs).every((o) => o.scenarioId === "harvest" && !o.independent && !o.assisted)).toBe(true);
  });

  it("an ambiguous plan carries no mastery evidence", () => {
    const [allocation] = runObservations(content, S, play(S, [...allocate(150, 300, 500), { type: "run" }]), "harvest#1", { seq: 0 });
    expect(allocation).toMatchObject({ outcome: "other", conceptIds: [] });
    expect(allocation).not.toHaveProperty("correct");
    const before = emptyLearner();
    expect(applyObservation(content, before, allocation!).mastery).toEqual({});
  });

  it("no prediction means no prediction evidence", () => {
    const obs = runObservations(content, S, play(S, [...allocate(200, 300, 500), { type: "run" }]), "harvest#1", { seq: 0 });
    expect(obs.map((o) => o.source)).toEqual(["gameplay-signal", "gameplay-signal"]);
  });

  it("the retry is independent evidence unless a hint was used", () => {
    const done = play(R, [...allocate(160, 240, 400), { type: "compost", fieldId: "B", units: 10 }, { type: "run" }]);
    const plain = runObservations(content, R, done, "harvest-retry#1", { seq: 0 });
    expect(plain.every((o) => o.independent && !o.assisted && o.scenarioId === "harvest-retry")).toBe(true);
    expect(plain[0]).toMatchObject({ outcome: "proportional", correct: true });
    const hinted = runObservations(content, R, done, "harvest-retry#1", { seq: 0, assisted: true });
    expect(hinted.every((o) => !o.independent && o.assisted)).toBe(true);
  });

  it("submitting the same run twice changes nothing", () => {
    const obs = runObservations(content, S, play(S, [...equalPlan, { type: "run" }]), "harvest#1", { seq: 0 });
    const once = learnerFromLog(content, obs);
    const twice = obs.reduce((s, o) => applyObservation(content, s, o), once);
    expect(twice).toBe(once);
    expect(once.mastery["c.limiting-factor"]!.n).toBe(2); // compost placement and the prediction
    expect(once.hypotheses.harvest!.evidence.map((e) => e.signalId)).toEqual(["harvest.allocation", "harvest.compost", "harvest.prediction"]);
  });
});

describe("evidence from answers, labs and self-reports", () => {
  it("checks the answer itself and keeps only the first answer to an item", () => {
    const a = assessment("a.harvest.baseline-ratio");
    const wrong = answerObservation(a, 100, { seq: 0 });
    const right = answerObservation(a, 150, { seq: 1 });
    expect(wrong.result.correct).toBe(false);
    expect(right.result.correct).toBe(true);
    expect(wrong.observation).toMatchObject({ id: "answer/a.harvest.baseline-ratio", source: "assessment", independent: true, assisted: false, correct: false });
    const learner = learnerFromLog(content, [wrong.observation, right.observation]);
    expect(learner.mastery["c.ratio"]!.n).toBe(1);
    expect(learner.mastery["c.ratio"]!.nCorrect).toBe(0);
  });

  it("a hint makes the answer assisted and not independent", () => {
    const { observation } = answerObservation(assessment("a.harvest.transfer-bakery"), 120, { seq: 0, assisted: true });
    expect(observation).toMatchObject({ correct: true, assisted: true, independent: false });
  });

  it("a probe reports its diagnostic outcome and marks its intervention as done", () => {
    const { observation } = answerObservation(assessment("a.harvest.saturation-probe"), "more", { seq: 0, scenarioId: "harvest" });
    expect(observation).toMatchObject({ signalId: "probe.saturation", outcome: "more", correct: false, independent: false });
    const learner = applyObservation(content, emptyLearner(), observation);
    expect(learner.exposures["probe.saturation"]).toBe(1);
    expect(learner.hypotheses.harvest!.probesUsed).toBe(1);
  });

  it("a lab counts the prediction made before its result", () => {
    const lab = intervention("lab.ratio-blocks");
    expect(labObservation(lab, "equal", { seq: 0, scenarioId: "harvest" })).toMatchObject({ id: "lab/lab.ratio-blocks", correct: false, signalId: "lab.ratio", outcome: "equal", conceptIds: lab.targetConcepts });
    expect(labObservation(lab, "proportional", { seq: 0, scenarioId: "harvest" })).toMatchObject({ correct: true });
    expect(labObservation(lab, "nonsense", { seq: 0 })).toBeNull();
    expect(labObservation(intervention("clarify.controls"), "easier", { seq: 0 })).toBeNull();
  });

  it("a self-report informs the hypotheses, never mastery, and closes its intervention", () => {
    const obs = selfReportObservation("clarify.controls", "self.controls", "easier", { seq: 0, scenarioId: "harvest" });
    const learner = applyObservation(content, emptyLearner(), obs);
    expect(learner.mastery).toEqual({});
    expect(learner.hypotheses.harvest!.evidence).toHaveLength(1);
    expect(learner.exposures["clarify.controls"]).toBe(1);
  });
});

describe("skipping", () => {
  it("a skipped intervention stays listed but is not recommended", () => {
    const learner = learnerFromLog(content, runObservations(content, S, play(S, [...equalPlan, { type: "run" }]), "harvest#1", { seq: 0 }));
    const first = rankInterventions(content, learner, S, { renderer: "3d" });
    expect(first.recommended).not.toBeNull();
    const second = rankInterventions(content, learner, S, { renderer: "3d" }, [first.recommended!]);
    expect(second.recommended).not.toBe(first.recommended);
    expect(second.ranked.find((r) => r.interventionId === first.recommended)).toMatchObject({ eligible: false, excludedReason: "skipped for now" });
    expect(harvest.kind).toBe("harvest");
  });
});
