// What Archive says, checked against the real engine and the authored Harvest content. Every diagnosis and
// every ranking below is the engine's own output for evidence built the way the game builds it.
import { describe, expect, it } from "vitest";
import type { ContentBundle, RankedIntervention } from "@aftermath/contracts";
import { diagnose, posteriorFor, rankInterventions, W_BURDEN, W_REL } from "@aftermath/simulation";
import { content } from "../content.js";
import { SCRIPTED_LEARNERS } from "../game/scripts.js";
import * as S from "../game/session.js";
import {
  aboutPercent,
  abstainRule,
  BURDEN_STEPS,
  capLine,
  exclusionLine,
  INFO_STEPS,
  likelihood,
  LIKELIHOOD_STEPS,
  likelihoodWords,
  MIN_EVIDENCE,
  noSuggestionLine,
  readDiagnosis,
  RELEVANCE_STEPS,
  shiftLine,
  skipLine,
  stanceOf,
  suggestionReason,
  weigh,
  type Stance,
} from "./archive.js";
import { en } from "./en.js";
import { COMPOST, HARVEST, Log, PLANS, predict } from "./testkit.js";
import { voiceProblems } from "./voice.js";

const model = HARVEST.diagnostics;
const step = (id: string) => content.interventions.find((i) => i.id === id)!;
const conceptTitle = (id: string) => content.concepts.find((c) => c.id === id)?.title;

/** Evidence that leads the engine to each of its reasons. All of it is produced by engine functions. */
const cases = {
  nothing: new Log(),
  oneLab: new Log().lab("lab.ratio-blocks", "equal"),
  equal: new Log().season(HARVEST, [...PLANS.equal, ...COMPOST.spread]),
  waterOnly: new Log().season(HARVEST, [...PLANS.proportional, predict("totalYield", 2000)]),
  extraWater: new Log().season(HARVEST, [...PLANS.overDemand, predict("totalYield", 1900)]),
  unsure: new Log().season(HARVEST, [...PLANS.otherWater, ...COMPOST.other]).say("self.clarity", "unsure"),
  unclear: new Log().season(HARVEST, PLANS.underTotal).say("self.clarity", "instructions-unclear"),
  friction: new Log().season(HARVEST, PLANS.underTotal).say("self.clarity", "controls-hard"),
  sound: new Log().season(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField, predict("totalYield", 2000)]),
  close: new Log()
    .season(HARVEST, [...PLANS.proportional, ...COMPOST.other])
    .say("self.clarity", "unsure")
    .lab("lab.limiting-factor", "average")
    .answer("a.harvest.table-check", "A")
    .say("self.controls", "harder", "clarify.controls"),
  unfit: new Log()
    .season(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField, predict("totalYield", 2000)])
    .lab("lab.limiting-factor", "max")
    .answer("a.harvest.saturation-probe", "less")
    .answer("a.harvest.table-check", "A"),
} as const;
type Case = keyof typeof cases;

const read = (name: Case) => {
  const log = cases[name];
  const result = log.director();
  return { log, result, reading: readDiagnosis(result.diagnosis, model, log.evidence) };
};

/** The engine's sentence for each reason (hypotheses.ts). The stance must follow the same rule. */
const ENGINE_REASON: Record<Stance, string> = {
  thin: "Fewer than two pieces of diagnostic evidence so far.",
  low: `No explanation reaches ${Math.round(model.abstainBelow * 100)}% plausibility yet.`,
  close: "Two explanations remain similarly plausible.",
  unfit: "The evidence does not fit any specific explanation well.",
  leaning: "One explanation is clearly more consistent with the evidence than the others.",
  sound: "One explanation is clearly more consistent with the evidence than the others.",
};

const EXPECTED: Record<Case, Stance> = {
  nothing: "thin", oneLab: "thin", equal: "leaning", waterOnly: "low", extraWater: "low", unsure: "low",
  unclear: "leaning", friction: "leaning", sound: "sound", close: "close", unfit: "unfit",
};

describe("a probability in plain words", () => {
  it("has a word for every part of the scale, and the cut-offs are where the table says", () => {
    expect(likelihoodWords(0)).toBe("very unlikely");
    expect(likelihoodWords(0.0999)).toBe("very unlikely");
    expect(likelihoodWords(0.1)).toBe("unlikely");
    expect(likelihoodWords(0.2999)).toBe("unlikely");
    expect(likelihoodWords(0.3)).toBe("less likely than not");
    expect(likelihoodWords(0.4499)).toBe("less likely than not");
    expect(likelihoodWords(0.45)).toBe("about as likely as not");
    expect(likelihoodWords(0.5)).toBe("about as likely as not");
    expect(likelihoodWords(0.55)).toBe("more likely than not");
    expect(likelihoodWords(0.7499)).toBe("more likely than not");
    expect(likelihoodWords(0.75)).toBe("likely");
    expect(likelihoodWords(0.9)).toBe("very likely");
    expect(likelihoodWords(1)).toBe("very likely");
    for (const [from, words] of LIKELIHOOD_STEPS) expect(likelihoodWords(from)).toBe(words);
  });

  it("rounds the number and never prints 0% or 100%", () => {
    expect(aboutPercent(0.722)).toBe("about 72%");
    expect(aboutPercent(0)).toBe("under 1%");
    expect(aboutPercent(0.004)).toBe("under 1%");
    expect(aboutPercent(0.006)).toBe("about 1%");
    expect(aboutPercent(0.994)).toBe("about 99%");
    expect(aboutPercent(0.996)).toBe("over 99%");
    expect(aboutPercent(1)).toBe("over 99%");
    expect(likelihood(0.722)).toBe("more likely than not (about 72%)");
  });

  it("keeps a value outside 0 to 1 on the scale, and refuses a value that is not a number", () => {
    expect(likelihood(1.2)).toBe("very likely (over 99%)");
    expect(likelihood(-0.1)).toBe("very unlikely (under 1%)");
    expect(() => likelihoodWords(Number.NaN)).toThrow(RangeError);
    expect(() => aboutPercent(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("reads an explanation the engine may name as more likely than not, or stronger", () => {
    expect(["more likely than not", "likely", "very likely"]).toContain(likelihoodWords(model.abstainBelow));
  });
});

describe("a line for a diagnosis", () => {
  it.each(Object.keys(cases) as Case[])("%s: the stance follows the engine's own reason, and Archive abstains exactly when the engine does", (name) => {
    const { log, result, reading } = read(name);
    expect(reading.stance).toBe(EXPECTED[name]);
    expect(result.diagnosis.reason).toBe(ENGINE_REASON[reading.stance]);
    expect(reading.abstains).toBe(result.diagnosis.abstain);
    expect(stanceOf(result.diagnosis, model, log.evidence)).toBe(reading.stance);
  });

  it("says it has no reading before there is any evidence", () => {
    expect(read("nothing").reading).toEqual({ stance: "thin", abstains: true, headline: "I have seen nothing from this crisis yet, so I have no reading of it.", detail: [] });
  });

  it("holds back on one piece of evidence and names no explanation", () => {
    const { log, reading } = read("oneLab");
    expect(log.evidence).toBe(1);
    expect(reading.headline).toBe("I cannot tell yet. I have 1 piece of evidence from this crisis, and so little can point the wrong way.");
    expect(reading.detail).toEqual(["Every explanation below is still open."]);
    for (const h of model.hypotheses) expect(reading.headline).not.toContain(h.label);
  });

  it("names the nearest explanation when none is likely enough", () => {
    const { result, reading } = read("waterOnly");
    const lead = result.diagnosis.leading!;
    expect(lead.p).toBeLessThan(model.abstainBelow);
    expect(reading.headline).toBe("I cannot tell yet. No explanation is likely enough on what I have seen.");
    expect(reading.detail).toEqual([`The nearest is “Inputs add up”, and it is ${likelihood(lead.p)}.`]);
  });

  it("names both explanations when two fit about equally and the rest are well behind", () => {
    const { result, reading } = read("extraWater");
    const [a, b, c] = result.diagnosis.ranked;
    expect(a!.p - b!.p).toBeLessThan(model.minMargin);
    expect(b!.p - c!.p).toBeGreaterThanOrEqual(model.minMargin);
    expect(reading.headline).toBe("I cannot tell yet. Two explanations fit what I saw about equally well: “Inputs add up” and “More water always helps”.");
    expect(reading.detail).toEqual([`Each is ${likelihood(a!.p)}.`]);
  });

  it("says nothing fits when the catch-all explanation is in front but not likely enough", () => {
    const { result, reading } = read("unsure");
    const lead = model.hypotheses.find((h) => h.id === result.diagnosis.leading!.id)!;
    expect(lead.kind).toBe("uncertain");
    expect(reading.headline).toBe("I cannot tell yet. What I saw does not fit any of the explanations well.");
    expect(reading.detail).toEqual([lead.plain]);
  });

  it("says which two it cannot choose between when the leader is likely enough but not far enough ahead", () => {
    const { result, reading } = read("close");
    const { leading, runnerUp } = result.diagnosis;
    expect(leading!.p).toBeGreaterThanOrEqual(model.abstainBelow);
    expect(leading!.p - runnerUp!.p).toBeLessThan(model.minMargin);
    expect(reading.headline).toBe("I cannot tell yet. “Something else” is ahead, and “Inputs add up” is too close behind it for me to choose.");
    expect(reading.detail).toEqual([`“Something else” is ${likelihood(leading!.p)} and “Inputs add up” is ${likelihood(runnerUp!.p)}.`]);
  });

  it("says the evidence fits none of its explanations when the catch-all is clearly ahead", () => {
    const { result, reading } = read("unfit");
    const lead = model.hypotheses.find((h) => h.id === result.diagnosis.leading!.id)!;
    expect(lead.kind).toBe("uncertain");
    expect(reading.abstains).toBe(true);
    expect(reading.headline).toBe("What I saw does not fit any of the explanations I track.");
    expect(reading.detail).toEqual([lead.plain, `That is ${likelihood(result.diagnosis.leading!.p)}.`]);
  });

  it("leans towards a misconception with the authored description, how sure it is, and a limit on the claim", () => {
    const { result, reading } = read("equal");
    const { leading, runnerUp } = result.diagnosis;
    expect(reading.headline).toBe("My reading leans towards one explanation: “Equal shares seem fair”.");
    expect(reading.detail).toEqual([
      "Giving every field the same amount may have seemed fairest, even though their needs differ.",
      `That is ${likelihood(leading!.p)}. The next explanation, “More water always helps”, is ${likelihood(runnerUp!.p)}.`,
      "This reading rests on what I saw in this crisis. More evidence can change it.",
    ]);
  });

  it.each(["unclear", "friction"] as const)("%s: puts a barrier on the game's side", (name) => {
    const { result, reading } = read(name);
    expect(model.hypotheses.find((h) => h.id === result.diagnosis.leading!.id)!.kind).toBe("barrier");
    expect(reading.stance).toBe("leaning");
    expect(reading.detail).toContain("If that is what happened, the problem is on the game's side.");
  });

  it("says so when the evidence fits sound reasoning", () => {
    const { result, reading } = read("sound");
    expect(result.proceed).toBe(true);
    expect(reading.abstains).toBe(false);
    expect(reading.headline).toBe("What I saw fits “Sound reasoning”.");
    expect(reading.detail).toEqual([model.hypotheses.find((h) => h.kind === "sound")!.plain, `That is ${likelihood(result.diagnosis.leading!.p)}.`]);
  });

  it("stays whole for a diagnosis the engine cannot produce from content: no runner-up, or no hypotheses", () => {
    const only = diagnose({ ...model, hypotheses: [model.hypotheses[1]!] }, HARVEST.id, { "h.equal-fair": 1 }, 3);
    expect(readDiagnosis(only, model, 3).detail).toContain(`That is ${likelihood(1)}.`);
    const empty = diagnose({ ...model, hypotheses: [] }, HARVEST.id, {}, 3);
    expect(readDiagnosis(empty, model, 3).headline).toBe("I cannot tell yet. I have no explanations to weigh for this crisis.");
    // Without a runner-up there is nothing to be close to, so the stance is never "close".
    expect(stanceOf({ ...read("close").result.diagnosis, runnerUp: null }, model, 6)).toBe("unfit");
  });

  it("uses the same count the engine uses for too little evidence", () => {
    const post = posteriorFor(content, cases.equal.learner, HARVEST).post;
    expect(diagnose(model, HARVEST.id, post, MIN_EVIDENCE - 1).reason).toBe(ENGINE_REASON.thin);
    expect(diagnose(model, HARVEST.id, post, MIN_EVIDENCE).abstain).toBe(false);
  });
});

describe("the explanations Archive is weighing", () => {
  it("lists every authored explanation, most likely first, in words with the number beside them", () => {
    const { result } = read("equal");
    const lines = weigh(result.diagnosis, model);
    expect(lines.map((l) => l.id)).toEqual(result.diagnosis.ranked.map((r) => r.id));
    expect(lines.map((l) => l.label).sort()).toEqual(model.hypotheses.map((h) => h.label).sort());
    const top = lines[0]!;
    expect(top.line).toBe("“Equal shares seem fair”: more likely than not.");
    expect(top.lineWithNumber).toBe(`“Equal shares seem fair”: ${likelihood(result.diagnosis.leading!.p)}.`);
    expect(top.plain).toBe(model.hypotheses.find((h) => h.id === top.id)!.plain);
    expect(top.kind).toBe("misconception");
  });

  it("shows an explanation it has no label for by its id, so nothing is hidden", () => {
    const d = diagnose(model, HARVEST.id, { "h.sound": 0.6, "h.new": 0.4 }, 2);
    expect(weigh(d, model)[1]).toMatchObject({ id: "h.new", label: "h.new", plain: "", kind: null, line: "“h.new”: less likely than not." });
  });

  it("states its rule with the content's own thresholds", () => {
    const rule = abstainRule(model);
    expect(rule).toContain(`One explanation is at least ${Math.round(model.abstainBelow * 100)}% likely.`);
    expect(rule).toContain(`It is at least ${Math.round(model.minMargin * 100)} points ahead of the next one.`);
    expect(rule).toContain(`I suggest at most ${model.maxProbes} labs or check questions in one crisis.`);
    expect(abstainRule({ ...model, maxProbes: 1 })).toContain("I suggest at most 1 lab or check question in one crisis.");
  });

  it("says whether new evidence changed the reading", () => {
    const equal = read("equal").reading;
    // A prediction is added: the number moves, the reading does not.
    const withPrediction = new Log().season(HARVEST, [...PLANS.equal, ...COMPOST.spread, predict("totalYield", 1900)]);
    const same = readDiagnosis(withPrediction.director().diagnosis, model, withPrediction.evidence);
    expect(same.detail).not.toEqual(equal.detail);
    expect(shiftLine(equal, same)).toBe("My reading is the same.");
    // From no reading to a leaning, and from one leaning to another.
    expect(shiftLine(read("nothing").reading, equal)).toBe(`My reading has changed. ${equal.headline}`);
    expect(shiftLine(read("unclear").reading, read("friction").reading)).toBe("My reading has changed. My reading leans towards one explanation: “Interaction friction”.");
  });
});

describe("why a step is suggested", () => {
  const everyRanking = (Object.keys(cases) as Case[]).flatMap((name) => {
    const { result } = read(name);
    return result.ranked.map((r) => ({ name, r, all: result.ranked, why: suggestionReason(r, step(r.interventionId), result.ranked, model) }));
  });

  it("gives the reason for the engine's own recommendation in ordinary words", () => {
    const { result } = read("equal");
    const r = result.ranked.find((x) => x.interventionId === result.recommended)!;
    expect(result.recommended).toBe("lab.ratio-blocks");
    expect(suggestionReason(r, step(r.interventionId), result.ranked, model).lines).toEqual([
      "It bears directly on what I am weighing: “Equal shares seem fair”.",
      "The result would tell me a good deal about which explanation fits. No other open step would tell me more.",
      "It asks a moderate effort: a lab with one prediction, then the experiment.",
    ]);
  });

  it("puts first whichever of information and relevance weighs more in the score, and effort last", () => {
    for (const { r, why } of everyRanking) {
      expect(why.lines).toHaveLength(3);
      expect(why.lines[0]!.startsWith("The result would tell me")).toBe(r.expectedInfoGainBits >= W_REL * r.relevance);
      expect(why.lines[2]).toMatch(/^It asks /);
      expect(why.lines[2]).toContain(en.intervention.kindLong[step(r.interventionId).kind]);
    }
  });

  it("chooses each phrase from the director's numbers, and real rankings reach every phrase", () => {
    const text = (why: { lines: string[] }) => why.lines.join(" ");
    for (const { r, why } of everyRanking) {
      const ig = r.expectedInfoGainBits;
      expect(text(why)).toContain(`tell me ${ig >= INFO_STEPS.much ? "a good deal" : ig >= INFO_STEPS.some ? "something" : "little"} about`);
      const aimed = step(r.interventionId).hypothesisIds.length > 0;
      const bears = !aimed ? "It is not aimed at any one explanation." : r.relevance >= RELEVANCE_STEPS.direct ? "It bears directly on" : r.relevance >= RELEVANCE_STEPS.partly ? "It bears partly on" : "It bears little on";
      expect(text(why)).toContain(bears);
      expect(text(why)).toContain(r.burden <= BURDEN_STEPS.little ? "It asks little:" : r.burden <= BURDEN_STEPS.moderate ? "It asks a moderate effort:" : "It asks more than most steps:");
    }
    const all = everyRanking.map(({ why }) => text(why)).join("\n");
    for (const phrase of [
      "a good deal about", "tell me something about", "tell me little about",
      "It bears directly on", "It bears partly on", "It bears little on", "It is not aimed at any one explanation.",
      "It asks little:", "It asks a moderate effort:", "It asks more than most steps:",
    ]) {
      expect(all).toContain(phrase);
    }
  });

  it("says no other open step would tell it more only when that is true of the ranking", () => {
    for (const { r, all, why } of everyRanking) {
      const others = all.filter((x) => x.eligible && x.interventionId !== r.interventionId);
      const most = r.eligible && r.expectedInfoGainBits >= INFO_STEPS.some && others.length > 0 && others.every((x) => x.expectedInfoGainBits <= r.expectedInfoGainBits);
      expect(why.lines.join(" ").includes("No other open step would tell me more.")).toBe(most);
    }
  });

  it("offers the director's own numbers, rounded, with its weights", () => {
    const { result } = read("equal");
    const r = result.ranked[0]!;
    const numbers = suggestionReason(r, step(r.interventionId), result.ranked, model).numbers;
    expect(numbers).toEqual([
      `Expected information: ${r.expectedInfoGainBits.toFixed(2)} bits.`,
      `Relevance: ${r.relevance.toFixed(2)} on a scale of 0 to 1.`,
      `Effort: ${r.burden.toFixed(2)} on a scale of 0 to 1.`,
      `Score ${r.score.toFixed(2)}: information ${r.expectedInfoGainBits.toFixed(2)}, plus ${W_REL} times relevance ${r.relevance.toFixed(2)}, minus ${W_BURDEN} times effort ${r.burden.toFixed(2)}.`,
      "The values are rounded to two places. The weights and the effort value were set by hand.",
    ]);
  });

  it("says why it suggests nothing: sound reasoning, nothing worth the effort, or nothing left", () => {
    const sound = read("sound").result;
    expect(sound.recommended).toBeNull();
    expect(noSuggestionLine(sound)).toBe("I have nothing to suggest, because what I saw fits sound reasoning. The retry season is open.");

    const allSetAside = cases.equal.director("structured", HARVEST.interventionIds);
    expect(allSetAside.recommended).toBeNull();
    expect(noSuggestionLine(allSetAside)).toBe("I have nothing left to suggest. Every step here is done, set aside or not available in this view.");

    // The authored burdens never outweigh the benefit for this evidence, so the content is altered here: every step costs the maximum.
    const heavy: ContentBundle = { ...content, interventions: content.interventions.map((i) => ({ ...i, burden: 1 })) };
    const notWorthIt = rankInterventions(heavy, cases.unfit.learner, HARVEST, { renderer: "structured" });
    expect(notWorthIt.recommended).toBeNull();
    expect(notWorthIt.proceed).toBe(false);
    expect(notWorthIt.ranked.some((r) => r.eligible)).toBe(true);
    expect(noSuggestionLine(notWorthIt)).toBe("I have nothing to suggest. On what I know now, no open step would tell me enough to be worth the effort.");
  });

  it("says what skipping costs, and what it would suggest instead", () => {
    const next = cases.equal.director("structured", ["lab.ratio-blocks"]).recommended;
    expect(next).toBe("worked.proportional");
    expect(skipLine(step(next!))).toBe(
      "If you skip it, nothing is recorded and my reading stays as it is. The step stays in the list. I would suggest “Worked example: proportional shares” instead.",
    );
    expect(skipLine(null)).toBe("If you skip it, nothing is recorded and my reading stays as it is. The step stays in the list. I have nothing else to suggest.");
  });
});

describe("why a step is listed but not suggested", () => {
  const excluded = (ranked: readonly RankedIntervention[], id: string) => ranked.find((r) => r.interventionId === id)!;

  it("has nothing to say about a step the director would suggest", () => {
    const r = read("equal").result.ranked[0]!;
    expect(r.eligible).toBe(true);
    expect(exclusionLine(r)).toBeNull();
  });

  it("a step that is done", () => {
    const r = excluded(new Log().season(HARVEST, PLANS.equal).lab("lab.ratio-blocks", "equal").director().ranked, "lab.ratio-blocks");
    expect(r.excludedReason).toBe("already completed");
    expect(exclusionLine(r)).toEqual({ text: "You have done this step. Opening it again records nothing new.", canStart: true });
  });

  it("a step that was set aside", () => {
    const r = excluded(cases.equal.director("structured", ["probe.saturation"]).ranked, "probe.saturation");
    expect(r.excludedReason).toBe("skipped for now");
    expect(exclusionLine(r)).toEqual({ text: "You set this step aside. It stays open.", canStart: true });
  });

  it("labs and check questions after the cap, with the authored cap in the line", () => {
    const result = read("unfit").result;
    expect(result.capped).toBe(true);
    const r = excluded(result.ranked, "lab.ratio-blocks");
    expect(r.excludedReason).toBe("diagnostic probe limit reached");
    expect(exclusionLine(r)).toEqual({ text: "I have stopped suggesting labs and check questions in this crisis. This one stays open to you.", canStart: true });
    expect(capLine(model)).toBe(`I suggest at most ${model.maxProbes} labs or check questions in one crisis, and that limit is reached. They stay open to you.`);
    expect(capLine({ ...model, maxProbes: 1 })).toContain("at most 1 lab or check question in one crisis");
  });

  it("a step with no form in the chosen view (content altered: one lab made scene-only)", () => {
    const sceneOnly: ContentBundle = { ...content, interventions: content.interventions.map((i) => (i.id === "lab.depletion" ? { ...i, representations: ["visual3d"] } : i)) };
    const r = excluded(rankInterventions(sceneOnly, cases.equal.learner, HARVEST, { renderer: "structured" }).ranked, "lab.depletion");
    expect(r.excludedReason).toBe("no representation for the chosen access settings");
    expect(exclusionLine(r)).toEqual({ text: "This step has no form in the view you chose.", canStart: false });
  });

  it("a step behind an earlier idea (content altered: one step given a prerequisite)", () => {
    const gated: ContentBundle = { ...content, interventions: content.interventions.map((i) => (i.id === "worked.proportional" ? { ...i, prerequisites: ["c.ratio"] } : i)) };
    const learner = new Log().answer("a.harvest.baseline-ratio", 10).learner;
    const r = excluded(rankInterventions(gated, learner, HARVEST, { renderer: "structured" }).ranked, "worked.proportional");
    expect(r.excludedReason).toBe("prerequisite c.ratio not yet demonstrated");
    expect(exclusionLine(r, conceptTitle)).toEqual({ text: "An earlier idea comes first: “Ratios and proportional shares”. You can still start this step.", canStart: true });
    expect(exclusionLine(r)).toEqual({ text: "An earlier idea comes first. You can still start this step.", canStart: true });
  });

  it("a step whose content is missing (scenario altered: one unknown step listed)", () => {
    const ghost = { ...HARVEST, interventionIds: [...HARVEST.interventionIds, "lab.ghost"] };
    const r = excluded(rankInterventions(content, cases.equal.learner, ghost, { renderer: "structured" }).ranked, "lab.ghost");
    expect(r.excludedReason).toBe("missing content");
    expect(exclusionLine(r)).toEqual({ text: "This step is missing from this build.", canStart: false });
  });

  it("a reason the engine may add later still gets a plain line", () => {
    const r: RankedIntervention = { ...read("equal").result.ranked[0]!, eligible: false, excludedReason: "a reason written after this test" };
    expect(exclusionLine(r)).toEqual({ text: "I am not suggesting this step now.", canStart: true });
  });
});

describe("voice", () => {
  /** Everything Archive can say about one body of evidence. */
  function everythingSaid(log: Log): string[] {
    const result = log.director();
    const reading = readDiagnosis(result.diagnosis, model, log.evidence);
    const out = [reading.headline, ...reading.detail, ...weigh(result.diagnosis, model).flatMap((w) => [w.line, w.lineWithNumber]), ...abstainRule(model), capLine(model), noSuggestionLine(result), shiftLine(reading, reading)];
    for (const r of result.ranked) {
      const why = suggestionReason(r, step(r.interventionId), result.ranked, model);
      out.push(...why.lines, ...why.numbers, skipLine(step(r.interventionId)), skipLine(null));
      const not = exclusionLine(r, conceptTitle);
      if (not) out.push(not.text);
    }
    return out;
  }

  it.each(Object.keys(cases) as Case[])("%s: nothing Archive says breaks a voice rule or describes the person", (name) => {
    for (const line of everythingSaid(cases[name])) expect(voiceProblems(line), line).toEqual([]);
  });

  it("the likelihood words themselves pass", () => {
    for (let p = 0; p <= 1; p += 0.01) expect(voiceProblems(likelihood(p))).toEqual([]);
  });
});

describe("the scripted learners, played through the game's own session rules", () => {
  it.each(SCRIPTED_LEARNERS.map((l) => l.id))("%s: Archive's lines hold together after a first season", (id) => {
    const script = SCRIPTED_LEARNERS.find((l) => l.id === id)!;
    let s = S.enterDistrict(S.goTo(S.newSession("test"), "world"), "fields");
    for (const action of script.firstSeason) {
      const r = S.act(s, action);
      expect(r.error).toBeNull();
      s = r.session;
    }
    if (script.says) s = S.selfReport(s, HARVEST.id, "self.clarity", script.says);
    const learner = S.learnerOf(s);
    const result = S.directorFor(s, HARVEST);
    const reading = readDiagnosis(result.diagnosis, model, posteriorFor(content, learner, HARVEST).evidence);
    expect(reading.abstains).toBe(result.diagnosis.abstain);
    expect(result.diagnosis.reason).toBe(ENGINE_REASON[reading.stance]);
    const said = [reading.headline, ...reading.detail, ...weigh(result.diagnosis, model).map((w) => w.lineWithNumber)];
    const r = result.ranked.find((x) => x.interventionId === result.recommended);
    if (r) said.push(...suggestionReason(r, step(r.interventionId), result.ranked, model).lines);
    else said.push(noSuggestionLine(result));
    for (const line of said) expect(voiceProblems(line), line).toEqual([]);
  });
});
