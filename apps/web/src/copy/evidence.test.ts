// Evidence in plain words, checked against real seasons played by the engine and the authored Harvest content.
import { describe, expect, it } from "vitest";
import type { ContentBundle, MasteryEntry, Observation } from "@aftermath/contracts";
import { initialMastery, moduleFor } from "@aftermath/simulation";
import { content } from "../content.js";
import { en, HONESTY_LINE } from "./en.js";
import { answerText, BAND_STEPS, describeObservation, evidenceLine, masteryBand, summariseMastery, supportOf } from "./evidence.js";
import { COMPOST, HARVEST, Log, PLANS, predict, RETRY, water } from "./testkit.js";
import { voiceProblems } from "./voice.js";

const say = (o: Observation) => describeObservation(o, content);
const mastery = (log: Log, conceptId: string): MasteryEntry => log.learner.mastery[conceptId] ?? initialMastery(content, conceptId);
const retryPlan = [...water(160, 240, 400), { type: "compost", fieldId: "B", units: 10 }];

describe("a season's plan as a sentence the learner can check", () => {
  it.each([
    ["proportional", PLANS.proportional, "In your first season you shared the water in proportion to what each terrace needs."],
    ["equal", PLANS.equal, "In your first season you shared the water equally."],
    ["over-demand", PLANS.overDemand, "In your first season you gave at least one terrace more water than it needs."],
    ["under-total", PLANS.underTotal, "In your first season you left more than a tenth of the usable water unallocated."],
    ["other", PLANS.otherWater, "In your first season your water plan fits none of the patterns I look for."],
  ] as const)("water, %s", (outcome, plan, sentence) => {
    const o = new Log().season(HARVEST, plan).find("/signal/harvest.allocation");
    expect(o.outcome).toBe(outcome);
    expect(say(o)).toBe(sentence);
  });

  it.each([
    ["limiting-field", COMPOST.limitingField, "In your first season you put most of the compost where the soil is short of nutrients."],
    ["spread", COMPOST.spread, "In your first season you spread the compost over two or more terraces."],
    ["none", COMPOST.none, "In your first season you used no compost."],
    ["other", COMPOST.other, "In your first season you put all the compost on one terrace that is not short of nutrients."],
  ] as const)("compost, %s", (outcome, plan, sentence) => {
    const o = new Log().season(HARVEST, [...PLANS.proportional, ...plan]).find("/signal/harvest.compost");
    expect(o.outcome).toBe(outcome);
    expect(say(o)).toBe(sentence);
  });

  it("has its own words for every outcome the Harvest module can emit", () => {
    const mod = moduleFor(HARVEST);
    for (const [signalId, outcomes] of Object.entries(mod.signalOutcomes)) {
      for (const outcome of outcomes) {
        // Built by hand only to reach every outcome by name; the sentences above come from real seasons.
        const o: Observation = { id: `harvest#1/signal/${signalId}`, source: "gameplay-signal", refId: "harvest", scenarioId: "harvest", conceptIds: [], signalId, outcome, assisted: false, independent: false, seq: 0 };
        expect(say(o), `${signalId}:${outcome}`).not.toContain("I recorded");
      }
    }
  });

  it("falls back to the authored description for a signal it has no words for", () => {
    const base = new Log().season(HARVEST, PLANS.equal).find("/signal/harvest.allocation");
    expect(say({ ...base, outcome: "new-pattern" })).toBe("In your first season, under “Pattern of the committed water allocation”, I recorded “new pattern”.");
    expect(say({ ...base, signalId: "harvest.unknown", outcome: "x" })).toBe("In your first season, I recorded “x”.");
    expect(say({ ...base, signalId: "harvest.unknown", outcome: undefined })).toBe("In your first season, I recorded nothing I can name.");
  });

  it("names the season from the attempt: first, second, the retry, a later try at the retry", () => {
    const clause = "you shared the water in proportion to what each terrace needs.";
    expect(say(new Log().season(HARVEST, PLANS.proportional, { n: 2 }).find("harvest.allocation"))).toBe(`In your second season ${clause} You had seen this season explained by then, so I count it as assisted.`);
    expect(say(new Log().season(HARVEST, PLANS.proportional, { n: 11 }).find("harvest.allocation"))).toContain("In season 11 you shared");
    expect(say(new Log().season(RETRY, retryPlan).find("harvest.allocation"))).toBe(`In the retry season ${clause}`);
    expect(say(new Log().season(RETRY, retryPlan, { n: 2 }).find("harvest.allocation"))).toContain("In your second try at the retry season you shared");
    expect(say(new Log().season(RETRY, retryPlan, { n: 12 }).find("harvest.allocation"))).toContain("In try 12 at the retry season you shared");
    expect(say({ ...new Log().season(HARVEST, PLANS.equal).find("harvest.allocation"), id: "imported" })).toBe("In this season you shared the water equally.");
  });

  it("says why a first season counts as assisted when a hint was asked for", () => {
    const o = new Log().season(HARVEST, PLANS.equal, { hinted: true }).find("harvest.allocation");
    expect(o.assisted).toBe(true);
    expect(say(o)).toBe("In your first season you shared the water equally. You had asked for a hint by then, so I count it as assisted.");
  });
});

describe("a prediction as a sentence", () => {
  const predicted = (metric: string, value: number, opts: { n?: number } = {}) => new Log().season(HARVEST, [...PLANS.equal, ...COMPOST.spread, predict(metric, value)], opts).find(`/prediction/${metric}`);

  it("says which way the main prediction missed", () => {
    expect(say(predicted("totalYield", 2000))).toBe("In your first season your prediction for “Total harvest” was higher than the result.");
    expect(say(predicted("totalYield", 900))).toBe("In your first season your prediction for “Total harvest” was lower than the result.");
  });

  it("says a prediction was close when the engine counted it as correct", () => {
    const o = new Log().season(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField, predict("totalYield", 2000)]).find("/prediction/totalYield");
    expect(o.correct).toBe(true);
    expect(say(o)).toBe("In your first season your prediction for “Total harvest” was close to the result.");
  });

  it("covers the other prediction targets, which carry no direction", () => {
    const miss = predicted("field:B:yield", 600);
    expect(miss.outcome).toBeUndefined();
    expect(say(miss)).toBe("In your first season your prediction for “Terrace B harvest” was not close to the result.");
    const hit = predicted("runoff", 166);
    expect(hit.correct).toBe(true);
    expect(say(hit)).toBe("In your first season your prediction for “Water lost to runoff” was close to the result.");
  });

  it("marks a repeat as assisted, and still speaks when the target is unknown", () => {
    expect(say(predicted("totalYield", 2000, { n: 2 }))).toContain("so I count it as assisted.");
    expect(say({ ...predicted("totalYield", 2000), id: "harvest#1/prediction/gone" })).toBe("In your first season your prediction was higher than the result.");
  });
});

describe("an answer as a sentence", () => {
  it("gives the answer back with its unit or its option label, and the engine's verdict", () => {
    const log = new Log()
      .answer("a.harvest.baseline-ratio", 150)
      .answer("a.harvest.baseline-limiting", "average")
      .answer("a.harvest.saturation-probe", "more")
      .answer("a.harvest.transfer-power", [10, 20, 50])
      .answer("a.harvest.transfer-bakery", 100)
      .answer("a.harvest.post-ratio", "225");
    expect(log.observations.map(say)).toEqual([
      "Before the first season, on “A village well”, you answered 150 L. That is consistent with the rubric.",
      "Before the first season, on “Seedlings in a nursery”, you answered “70%”. That is not consistent with the rubric yet.",
      "In the check question “A single potted plant”, you answered “More: extra water means extra growth”. That is not consistent with the rubric yet.",
      "In the transfer problem “A clinic microgrid, not a farm”, you answered 10, 20 and 50 kW. That is consistent with the rubric.",
      "In the transfer problem “A bakery, not a farm”, you answered 100 loaves. That is not consistent with the rubric yet.",
      "In the last questions, on “A greenhouse water tank”, you answered 225 L. That is consistent with the rubric.",
    ]);
  });

  it("uses the engine's own words for the verdict", () => {
    // checkAnswer's feedback strings (learner.ts). The sentence must not say more than they do.
    expect(say(new Log().answer("a.harvest.baseline-ratio", 150).observations[0]!)).toContain("consistent with the rubric.");
    expect(say(new Log().answer("a.harvest.baseline-ratio", 1).observations[0]!)).toContain("not consistent with the rubric yet.");
  });

  it("says when a hint or a worked example came first", () => {
    expect(say(new Log().answer("a.harvest.worked-check", 200, true).observations[0]!)).toBe(
      "In the check question “A second well, after the worked example”, you answered 200 L. That is consistent with the rubric. A hint or a worked example came first, so I count it as assisted.",
    );
  });

  it("does not print an answer it cannot show faithfully", () => {
    expect(say(new Log().answer("a.harvest.baseline-limiting", "none-of-these").observations[0]!)).toBe("Before the first season, on “Seedlings in a nursery”, your first answer was not consistent with the rubric yet.");
    const a = content.assessments.find((x) => x.id === "a.harvest.transfer-power")!;
    expect(answerText(a, [10, "x", 50])).toBeNull();
    expect(answerText(a, [])).toBeNull();
    expect(answerText(a, "10")).toBeNull();
    expect(answerText(content.assessments.find((x) => x.id === "a.harvest.baseline-ratio")!, "")).toBeNull();
    expect(answerText(content.assessments.find((x) => x.id === "a.harvest.baseline-ratio")!, { litres: 150 })).toBeNull();
  });

  it("has a lead-in for every role an item can have (content altered: one item given the unused role)", () => {
    const retryRole: ContentBundle = { ...content, assessments: content.assessments.map((a) => (a.id === "a.harvest.post-ratio" ? { ...a, role: "retry" } : a)) };
    const o = new Log().answer("a.harvest.post-ratio", 225).observations[0]!;
    expect(describeObservation(o, retryRole)).toBe("In the retry question “A greenhouse water tank”, you answered 225 L. That is consistent with the rubric.");
    expect(new Set(content.assessments.map((a) => a.role))).toEqual(new Set(["baseline", "probe", "transfer", "post"]));
  });

  it("still speaks about an item that is no longer in the content", () => {
    const o = new Log().answer("a.harvest.baseline-ratio", 150, true).observations[0]!;
    expect(say({ ...o, refId: "a.removed" })).toBe("On a question that is not in this build, your first answer was consistent with the rubric. A hint or a worked example came first, so I count it as assisted.");
  });
});

describe("a lab prediction as a sentence", () => {
  it("quotes the option that was chosen and says whether the experiment agreed, for every option of every lab", () => {
    for (const i of content.interventions.filter((x) => x.lab)) {
      for (const option of i.lab!.prediction.options) {
        const o = new Log().lab(i.id, option.id).observations[0]!;
        expect(say(o)).toBe(
          `In the lab “${i.title}”, you predicted “${option.label}” before the experiment ran. ${option.id === i.lab!.prediction.correct ? "The experiment agreed." : "The experiment showed something else."}`,
        );
      }
    }
  });

  it("still speaks when the option or the lab is unknown", () => {
    const o = new Log().lab("lab.ratio-blocks", "proportional").observations[0]!;
    expect(say({ ...o, outcome: undefined })).toBe("In the lab “Ratio blocks: sharing by need”, your prediction matched what the experiment showed.");
    expect(say({ ...o, outcome: undefined, correct: false })).toBe("In the lab “Ratio blocks: sharing by need”, your prediction did not match what the experiment showed.");
    expect(say({ ...o, refId: "lab.removed" })).toBe("In a lab that is not in this build, your prediction matched what the experiment showed.");
  });
});

describe("what the learner said, as a sentence", () => {
  it("has its own words for every outcome of the two authored self-report signals", () => {
    const clarity = HARVEST.diagnostics.signals.find((s) => s.id === "self.clarity")!;
    const controls = content.interventions.find((i) => i.id === "clarify.controls")!.expectedObservations;
    const said = [...clarity.outcomes.map((x) => new Log().say("self.clarity", x)), ...controls.outcomes.map((x) => new Log().say("self.controls", x, "clarify.controls"))].map((l) => say(l.observations[0]!));
    expect(said).toEqual([
      "You told me that nothing got in the way in that season.",
      "You told me that the instructions were unclear.",
      "You told me that the controls were hard to use.",
      "You told me that you were not sure what got in the way.",
      "You told me that entering amounts in number fields was easier.",
      "You told me that entering amounts in number fields was about the same.",
      "You told me that entering amounts in number fields was harder.",
    ]);
  });

  it("repeats an outcome it has no words for, and says so when there is none", () => {
    const o = new Log().say("self.clarity", "clear").observations[0]!;
    expect(say({ ...o, outcome: "too-long" })).toBe("You told me: “too long”.");
    expect(say({ ...o, outcome: undefined })).toBe("You told me something I have no words for.");
  });

  it("offers a choice in the interface for every outcome it can describe", () => {
    for (const outcome of HARVEST.diagnostics.signals.find((s) => s.id === "self.clarity")!.outcomes) expect(en.review.account.options[outcome]).toBeTruthy();
    for (const outcome of content.interventions.find((i) => i.id === "clarify.controls")!.expectedObservations.outcomes) expect(en.intervention.clarify.options[outcome]).toBeTruthy();
  });
});

describe("support and what a piece of evidence shows", () => {
  it("tells independent work from work with support available and from assisted work", () => {
    const first = new Log().season(HARVEST, PLANS.equal).find("harvest.allocation");
    const hinted = new Log().season(HARVEST, PLANS.equal, { hinted: true }).find("harvest.allocation");
    const retry = new Log().season(RETRY, retryPlan).find("harvest.allocation");
    const retryHinted = new Log().season(RETRY, retryPlan, { hinted: true }).find("harvest.allocation");
    expect([first, hinted, retry, retryHinted].map(supportOf)).toEqual(["available", "assisted", "independent", "assisted"]);
  });

  it("makes one row with the sentence, the support and what it shows about an idea", () => {
    const log = new Log().season(RETRY, retryPlan).season(HARVEST, [...PLANS.equal, ...COMPOST.other]).say("self.clarity", "unsure");
    expect(evidenceLine(log.find("harvest-retry#1/signal/harvest.allocation"), content)).toEqual({
      id: "harvest-retry#1/signal/harvest.allocation",
      sentence: "In the retry season you shared the water in proportion to what each terrace needs.",
      support: "independent",
      supportLabel: "Independent",
      shows: true,
      showsLabel: "Shows the idea in use",
    });
    expect(evidenceLine(log.find("harvest#1/signal/harvest.allocation"), content)).toMatchObject({ support: "available", supportLabel: "Support available", shows: false, showsLabel: "Does not show the idea in use" });
    // Evidence that bears only on Archive's reading of the crisis says nothing about an idea.
    expect(evidenceLine(log.find("harvest#1/signal/harvest.compost"), content)).toMatchObject({ shows: null, showsLabel: null });
    expect(evidenceLine(log.find("self/harvest/self.clarity"), content)).toMatchObject({ shows: null, showsLabel: null });
  });
});

describe("one idea's evidence as a band", () => {
  const proportional = "c.proportional-allocation";

  it("is “No evidence yet” before anything has tested the idea, and that is never a low band", () => {
    const m = initialMastery(content, "c.stock-flow");
    expect(masteryBand(m, [])).toBe("none");
    expect(summariseMastery(m, [], content)).toEqual({
      conceptId: "c.stock-flow",
      title: "Stocks, flows and depletion",
      summary: content.concepts.find((c) => c.id === "c.stock-flow")!.summary,
      band: "none",
      bandLabel: "No evidence yet",
      bandMeaning: "Nothing has tested this idea yet.",
      counts: "No evidence yet.",
      evidence: [],
      uncertainty: ["Nothing has tested this idea yet. No evidence is not a mark against anything.", HONESTY_LINE, "The cut-offs between the bands were set by hand too."],
      estimate: `The model's starting estimate for this idea is about ${Math.round(m.p * 100)}%. Nothing has moved it yet.`,
    });
  });

  it("is “Still forming” after a season that does not show the idea, and says how little that rests on", () => {
    const log = new Log().season(HARVEST, [...PLANS.equal, ...COMPOST.spread]);
    const m = mastery(log, "c.equity-equality");
    expect(m.p).toBeLessThan(BAND_STEPS.developing);
    const s = summariseMastery(m, log.observations, content);
    expect(s.band).toBe("forming");
    expect(s.counts).toBe("1 piece of evidence: 1 with support available. It does not show the idea in use.");
    expect(s.evidence.map((e) => e.sentence)).toEqual(["In your first season you shared the water equally."]);
    expect(s.uncertainty).toEqual([
      "This rests on 1 piece of evidence. One piece can mislead in either direction.",
      "None of it comes from work without support, so it cannot show the idea in independent use yet.",
      HONESTY_LINE,
      "The cut-offs between the bands were set by hand too.",
    ]);
    expect(s.estimate).toBe(`The model's running estimate for this idea is about ${Math.round(m.p * 100)}%, from 1 piece of evidence. It started at about 30%.`);
  });

  it("is “Developing” on one supported piece that shows the idea", () => {
    const log = new Log().lab("lab.limiting-factor", "min");
    const m = mastery(log, "c.saturation");
    const s = summariseMastery(m, log.observations, content);
    expect(m.p).toBeGreaterThanOrEqual(BAND_STEPS.developing);
    expect(s.band).toBe("developing");
    expect(s.counts).toBe("1 piece of evidence: 1 with support available. It shows the idea in use.");
  });

  it("stays “Developing” on a high estimate until a correct answer comes without support, and says why", () => {
    const log = new Log().season(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField]).lab("lab.ratio-blocks", "proportional").answer("a.harvest.worked-check", 200, true);
    const m = mastery(log, proportional);
    expect(m.p).toBeGreaterThanOrEqual(BAND_STEPS.demonstrated);
    expect(m.nIndependent).toBe(0);
    const s = summariseMastery(m, log.observations, content);
    expect(s.band).toBe("developing");
    expect(s.counts).toBe("3 pieces of evidence: 2 with support available and 1 assisted. All of them show the idea in use.");
    expect(s.uncertainty).toEqual([
      "This rests on 3 pieces of evidence.",
      "None of it comes from work without support, so it cannot show the idea in independent use yet.",
      "The estimate is high. The band stays at “Developing” until a correct answer comes without support.",
      HONESTY_LINE,
      "The cut-offs between the bands were set by hand too.",
    ]);
  });

  it("is “Demonstrated” only with a high estimate and a correct answer given without support", () => {
    const log = new Log()
      .season(HARVEST, [...PLANS.equal, ...COMPOST.spread])
      .lab("lab.ratio-blocks", "proportional")
      .season(RETRY, retryPlan)
      .answer("a.harvest.transfer-power", [10, 20, 50]);
    const m = mastery(log, proportional);
    const s = summariseMastery(m, log.observations, content);
    expect(m.p).toBeGreaterThanOrEqual(BAND_STEPS.demonstrated);
    expect(s.band).toBe("demonstrated");
    expect(s.bandLabel).toBe("Demonstrated");
    expect(s.counts).toBe("4 pieces of evidence: 2 independent and 2 with support available. 3 of them show the idea in use.");
    expect(s.uncertainty).toEqual(["This rests on 4 pieces of evidence.", "The pieces do not all point the same way.", HONESTY_LINE, "The cut-offs between the bands were set by hand too."]);
    expect(s.evidence.map((e) => e.id)).toEqual(m.history.map((h) => h.obsId));
    // The same estimate without the log to show independent work is not enough.
    expect(masteryBand(m, [])).toBe("developing");
  });

  it("does not count an independent answer that was wrong, or a correct one that was assisted, as demonstration", () => {
    const wrongAlone = new Log().season(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField]).lab("lab.ratio-blocks", "proportional").answer("a.harvest.transfer-power", [80, 0, 0]);
    expect(mastery(wrongAlone, proportional).nIndependent).toBe(1);
    expect(masteryBand(mastery(wrongAlone, proportional), wrongAlone.observations)).not.toBe("demonstrated");
    const helped = new Log().season(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField]).lab("lab.ratio-blocks", "proportional").answer("a.harvest.transfer-power", [10, 20, 50], true);
    expect(mastery(helped, proportional).p).toBeGreaterThanOrEqual(BAND_STEPS.demonstrated);
    expect(masteryBand(mastery(helped, proportional), helped.observations)).toBe("developing");
  });

  it("words the counts for two pieces, for none showing the idea, and for one of several", () => {
    const two = new Log().season(HARVEST, [...PLANS.equal, ...COMPOST.spread]).lab("lab.ratio-blocks", "equal");
    const none = summariseMastery(mastery(two, "c.equity-equality"), two.observations, content);
    expect(none.counts).toBe("2 pieces of evidence: 2 with support available. None of them shows the idea in use.");
    expect(none.uncertainty[0]).toBe("This rests on 2 pieces of evidence. That is still very little.");
    const mixed = new Log().season(HARVEST, [...PLANS.equal, ...COMPOST.spread]).lab("lab.ratio-blocks", "equal").season(RETRY, retryPlan);
    expect(summariseMastery(mastery(mixed, "c.equity-equality"), mixed.observations, content).counts).toBe(
      "3 pieces of evidence: 1 independent and 2 with support available. 1 of them shows the idea in use.",
    );
  });

  it("still summarises an idea that is no longer in the content", () => {
    const log = new Log().lab("lab.limiting-factor", "min");
    const s = summariseMastery({ ...mastery(log, "c.saturation"), conceptId: "c.removed" }, log.observations, content);
    expect(s.title).toBe("c.removed");
    expect(s.summary).toBe("");
    expect(s.estimate).toMatch(/from 1 piece of evidence\.$/);
  });

  it("always ends its note on uncertainty with the honesty line and the note on the cut-offs", () => {
    const log = new Log().answer("a.harvest.baseline-ratio", 150).season(HARVEST, [...PLANS.equal, ...COMPOST.spread, predict("totalYield", 1900)]).season(RETRY, retryPlan);
    for (const c of content.concepts) {
      const s = summariseMastery(mastery(log, c.id), log.observations, content);
      expect(s.uncertainty.slice(-2)).toEqual([HONESTY_LINE, "The cut-offs between the bands were set by hand too."]);
      expect(s.bandLabel).toBe(en.mirror.bands[s.band]);
      expect(s.bandMeaning).toBe(en.mirror.bandMeaning[s.band]);
    }
  });
});

describe("voice", () => {
  it("no sentence about evidence breaks a voice rule or describes the person", () => {
    const log = new Log()
      .answer("a.harvest.baseline-ratio", 150)
      .answer("a.harvest.baseline-limiting", "average", true)
      .season(HARVEST, [...PLANS.equal, ...COMPOST.spread, predict("totalYield", 1900), predict("field:B:yield", 600), predict("runoff", 0)], { hinted: true })
      .say("self.clarity", "controls-hard")
      .lab("lab.ratio-blocks", "equal")
      .lab("lab.limiting-factor", "min")
      .lab("lab.depletion", "other")
      .answer("a.harvest.saturation-probe", "cap")
      .answer("a.harvest.table-check", "B")
      .say("self.controls", "easier", "clarify.controls")
      .answer("a.harvest.worked-check", 200, true)
      .season(HARVEST, [...PLANS.overDemand, ...COMPOST.other], { n: 2 })
      .season(HARVEST, [...PLANS.underTotal], { n: 3 })
      .season(HARVEST, [...PLANS.otherWater, ...COMPOST.limitingField], { n: 4 })
      .season(RETRY, [...retryPlan, predict("totalYield", 1600)])
      .answer("a.harvest.transfer-power", [10, 20, 50])
      .answer("a.harvest.transfer-bakery", 120)
      .answer("a.harvest.post-ratio", 225)
      .answer("a.harvest.post-limiting", "max");
    const lines = log.observations.flatMap((o) => {
      const row = evidenceLine(o, content);
      return [row.sentence, row.supportLabel, row.showsLabel ?? ""];
    });
    for (const c of content.concepts) {
      const s = summariseMastery(mastery(log, c.id), log.observations, content);
      lines.push(s.bandLabel, s.bandMeaning, s.counts, s.estimate, ...s.uncertainty);
    }
    expect(lines.length).toBeGreaterThan(100);
    for (const line of lines.filter(Boolean)) expect(voiceProblems(line), line).toEqual([]);
  });
});
