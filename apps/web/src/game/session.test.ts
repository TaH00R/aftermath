import { describe, expect, it } from "vitest";
import { hashState } from "@aftermath/simulation";
import { scenarioById } from "../content.js";
import { SCRIPTED_LEARNERS } from "./scripts.js";
import * as S from "./session.js";

const fresh = () => S.goTo(S.newSession("test"), "world");
const script = (id: string) => SCRIPTED_LEARNERS.find((l) => l.id === id)!;
const playAll = (s: S.Session, actions: unknown[]): S.Session =>
  actions.reduce<S.Session>((acc, a) => {
    const r = S.act(acc, a);
    if (r.error) throw new Error(`rejected ${JSON.stringify(a)}: ${r.error.message}`);
    return r.session;
  }, s);
/** Play a scripted learner's first Harvest season and arrive at Archive's review. */
function firstSeason(id: string): S.Session {
  const l = script(id);
  let s = playAll(S.enterDistrict(fresh(), "fields"), l.firstSeason);
  if (l.says) s = S.selfReport(s, "harvest", "self.clarity", l.says);
  return S.leaveOutcome(s);
}
const harvest = scenarioById("harvest");

describe("the session finds its crises in the content", () => {
  it("Fields has Harvest and its independent drought retry", () => {
    const plan = S.planFor("fields")!;
    expect([plan.main.id, plan.retry?.id]).toEqual(["harvest", "harvest-retry"]);
    expect(S.planFor("foundry")?.retry?.id).toBe("blackout-retry");
    expect(S.planFor("nexus")).toBeNull();
    expect(S.mainOf(plan.retry!).id).toBe("harvest");
  });
});

describe("playing a crisis", () => {
  it("a rejected action changes nothing and returns the engine's reason", () => {
    const s = S.enterDistrict(fresh(), "fields");
    const r = S.act(s, { type: "allocate", fieldId: "A", liters: 5000 });
    expect(r.session).toBe(s);
    expect(r.error?.message).toMatch(/1000 L/);
  });

  it("records the first run's evidence once, and nothing before the season ends", () => {
    let s = S.enterDistrict(fresh(), "fields");
    s = playAll(s, script("equal-shares").firstSeason.slice(0, -1));
    expect(s.observations).toEqual([]);
    s = playAll(s, [{ type: "step" }]);
    expect(s.observations).toEqual([]);
    s = playAll(s, [{ type: "run" }]);
    expect(s.observations.map((o) => o.id)).toEqual(["harvest#1/signal/harvest.allocation", "harvest#1/signal/harvest.compost", "harvest#1/prediction/totalYield"]);
    expect(s.observations.map((o) => o.seq)).toEqual([0, 1, 2]);
    const again = playAll(s, [{ type: "reset" }, ...script("sound").firstSeason]);
    expect(again.observations).toBe(s.observations);
  });

  it("moves from the outcome to Archive's review, and from the independent attempt to transfer", () => {
    const reviewed = firstSeason("equal-shares");
    expect(reviewed.phase).toBe("review");
    let s = S.startRetry(reviewed);
    expect(S.currentPlay(s)!.scenario.id).toBe("harvest-retry");
    expect(S.leaveOutcome(s)).toBe(s); // not finished yet
    s = playAll(s, [{ type: "allocate", fieldId: "A", liters: 160 }, { type: "allocate", fieldId: "B", liters: 240 }, { type: "allocate", fieldId: "C", liters: 400 }, { type: "compost", fieldId: "B", units: 10 }, { type: "run" }]);
    expect(S.leaveOutcome(s).phase).toBe("transfer");
    const retryEvidence = s.observations.filter((o) => o.scenarioId === "harvest-retry");
    expect(retryEvidence.every((o) => o.independent && !o.assisted)).toBe(true);
  });

  it("a second attempt at the same numbers is assisted practice", () => {
    let s = S.tryAgain(firstSeason("equal-shares"));
    expect(S.activeAttempt(s)!.id).toBe("harvest#2");
    s = playAll(s, script("sound").firstSeason);
    const second = s.observations.filter((o) => o.id.startsWith("harvest#2/"));
    expect(second.length).toBeGreaterThan(0);
    expect(second.every((o) => o.assisted && !o.independent)).toBe(true);
  });

  it("starting over after part of the run was seen marks the attempt's evidence as assisted", () => {
    const plan = script("sound").firstSeason.filter((a) => (a as { type: string }).type !== "run");
    let s = playAll(S.enterDistrict(fresh(), "fields"), [...plan, { type: "step" }, { type: "reset" }]);
    expect(S.activeAttempt(s)!.hinted).toBe(true);
    s = playAll(s, script("sound").firstSeason);
    const evidence = s.observations.filter((o) => o.id.startsWith("harvest#1/"));
    expect(evidence.length).toBeGreaterThan(0);
    expect(evidence.every((o) => o.assisted)).toBe(true);
    // Clearing a plan before anything ran shows nothing, so it changes nothing.
    expect(S.activeAttempt(playAll(S.enterDistrict(fresh(), "fields"), [...plan, { type: "reset" }]))!.hinted).toBe(false);
  });

  it("asking for help in the independent attempt marks its evidence as assisted", () => {
    let s = S.askForHelp(S.startRetry(firstSeason("sound")));
    s = playAll(s, [{ type: "allocate", fieldId: "A", liters: 160 }, { type: "allocate", fieldId: "B", liters: 240 }, { type: "allocate", fieldId: "C", liters: 400 }, { type: "run" }]);
    expect(s.observations.filter((o) => o.scenarioId === "harvest-retry").every((o) => o.assisted && !o.independent)).toBe(true);
  });
});

describe("contrasting scripted learners", () => {
  const review = (id: string) => S.directorFor(firstSeason(id), harvest);

  it("get different next steps, each aimed at the explanation that fits them", () => {
    const equal = review("equal-shares");
    expect(equal.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.equal-fair" } });
    expect(equal.recommended).toBe("lab.ratio-blocks");

    const unclear = review("unclear-briefing");
    expect(unclear.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.unclear" } });
    expect(unclear.recommended).toBe("clarify.table-view");

    const controls = review("awkward-controls");
    expect(controls.diagnosis).toMatchObject({ abstain: false, leading: { id: "h.friction" } });
    expect(controls.recommended).toBe("clarify.controls");

    for (const d of [equal, unclear, controls])
      expect(S.interventionById(d.recommended!)!.hypothesisIds).toContain(d.diagnosis.leading!.id);
  });

  it("when two explanations stay open it says so, and still picks the experiment that would separate them", () => {
    const waterOnly = review("water-only");
    expect(waterOnly.diagnosis.abstain).toBe(true);
    expect(waterOnly.diagnosis.leading!.id).toBe("h.additive");
    expect(waterOnly.recommended).toBe("lab.limiting-factor");

    const extra = review("extra-water");
    expect(extra.diagnosis.abstain).toBe(true);
    expect(extra.diagnosis.ranked.slice(0, 2).map((r) => r.id).sort()).toEqual(["h.additive", "h.more-water"]);
    expect(extra.recommended).toBe("lab.limiting-factor");
    expect(S.interventionById("lab.limiting-factor")!.hypothesisIds.sort()).toEqual(["h.additive", "h.more-water"]);
  });

  it("sound reasoning gets no remediation", () => {
    const sound = review("sound");
    expect(sound.proceed).toBe(true);
    expect(sound.recommended).toBeNull();
  });

  it("a near miss with no prediction is not explained away", () => {
    const d = review("ambiguous");
    expect(d.diagnosis.abstain).toBe(true);
    expect(d.proceed).toBe(false);
  });
});

describe("interventions, answers and Echo", () => {
  it("a lab records the prediction once and closes the intervention for the director", () => {
    let s = S.openIntervention(firstSeason("equal-shares"), "lab.ratio-blocks");
    expect(s.phase).toBe("intervention");
    s = S.predictInLab(s, "lab.ratio-blocks", "equal");
    const n = s.observations.length;
    s = S.predictInLab(s, "lab.ratio-blocks", "proportional"); // changing your mind after seeing it is not evidence
    expect(s.observations.length).toBe(n);
    s = S.closeIntervention(S.finishLab(s, "lab.ratio-blocks"));
    expect(s.phase).toBe("review");
    expect(S.directorFor(s, harvest).recommended).not.toBe("lab.ratio-blocks");
    expect(S.learnerOf(s).hypotheses.harvest!.evidence.at(-1)).toMatchObject({ signalId: "lab.ratio", outcome: "equal" });
  });

  it("a worked example shows the method first, so its check question counts as assisted", () => {
    const s = S.openIntervention(firstSeason("equal-shares"), "worked.proportional");
    expect(s.phase).toBe("intervention");
    const r = S.answer(s, "a.harvest.worked-check", 200);
    expect(r.session.answers["a.harvest.worked-check"]).toMatchObject({ correct: true, assisted: true });
    expect(r.session.observations.at(-1)).toMatchObject({ assisted: true, independent: false });
  });
  it("skipping is respected and costs nothing", () => {
    const s = firstSeason("equal-shares");
    const skipped = S.skipIntervention(s, "lab.ratio-blocks");
    expect(S.directorFor(skipped, harvest).recommended).not.toBe("lab.ratio-blocks");
    expect(skipped.observations).toBe(s.observations);
  });

  it("checks answers against the rubric; a hint first makes the answer assisted; later tries are practice", () => {
    let s = fresh();
    const first = S.answer(s, "a.harvest.baseline-ratio", 100);
    expect(first.result?.correct).toBe(false);
    const second = S.answer(first.session, "a.harvest.baseline-ratio", 150);
    expect(second.result?.correct).toBe(true);
    expect(second.session.answers["a.harvest.baseline-ratio"]).toMatchObject({ correct: false, tries: 2 });
    expect(second.session.observations).toBe(first.session.observations);
    s = S.showHint(s, "a.harvest.transfer-bakery");
    const hinted = S.answer(s, "a.harvest.transfer-bakery", 120);
    expect(hinted.session.observations[0]).toMatchObject({ correct: true, assisted: true, independent: false });
  });

  it("an Echo fork is a what-if: it can solve the crisis, and it is never evidence", () => {
    const reviewed = firstSeason("equal-shares");
    expect(S.milestones(reviewed, "fields").map((m) => m.done)).toEqual([false, false, false]);
    let s = S.forkAt(S.openEcho(reviewed), 0, "What if I share by need?");
    expect(S.currentPlay(s)!.whatIf).toBe(true);
    s = playAll(s, script("sound").firstSeason);
    expect(s.observations).toBe(reviewed.observations);
    expect(S.leaveOutcome(s).phase).toBe("echo");
    s = S.closeEcho(s);
    expect(s.phase).toBe("review");
    expect(S.currentPlay(s)!.whatIf).toBe(false);
    expect(S.milestones(s, "fields").map((m) => [m.id, m.done])).toEqual([["solved", true], ["retry", false], ["transfer", false]]);
    expect(S.recoveryOf(s, "fields")).toBe("stabilizing");
  });

  it("the district is restored when the crisis, the drought and the transfer problems are done", () => {
    let s = S.startRetry(firstSeason("sound"));
    s = playAll(s, [{ type: "allocate", fieldId: "A", liters: 160 }, { type: "allocate", fieldId: "B", liters: 240 }, { type: "allocate", fieldId: "C", liters: 400 }, { type: "compost", fieldId: "B", units: 10 }, { type: "run" }]);
    s = S.leaveOutcome(s);
    for (const id of harvest.transferAssessmentIds) s = S.answer(s, id, id.endsWith("bakery") ? 120 : [10, 20, 50]).session;
    expect(S.recoveryOf(s, "fields")).toBe("restored");
    const bakery = S.learnerOf(s).mastery["c.limiting-factor"]!;
    expect(bakery.nIndependent).toBeGreaterThan(0);
  });
});

describe("saved sessions", () => {
  it("survive a round trip and are rejected when tampered with", () => {
    const s = firstSeason("equal-shares");
    const copy = JSON.parse(JSON.stringify(s)) as S.Session;
    const back = S.restore(copy)!;
    expect(hashState(S.currentPlay(back)!.state)).toBe(hashState(S.currentPlay(s)!.state));
    expect(S.learnerOf(back)).toEqual(S.learnerOf(s));
    const tampered = JSON.parse(JSON.stringify(s)) as S.Session;
    (tampered.attempts[0]!.branches[0]!.actions[0] as { liters: number }).liters = 200;
    expect(S.restore(tampered)).toBeNull();
    expect(S.restore({ version: 99 })).toBeNull();
    expect(S.restore({ ...JSON.parse(JSON.stringify(s)), hints: undefined })).toBeNull();
    expect(S.restore({ ...JSON.parse(JSON.stringify(s)), answers: [] })).toBeNull();
    expect(S.restore(null)).toBeNull();
  });
});
