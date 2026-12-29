import { describe, expect, it } from "vitest";
import { checkpoints, hashState, moduleFor, type Branch } from "@aftermath/simulation";
import { scenarioById } from "../content.js";
import { SCRIPTED_LEARNERS } from "./scripts.js";
import v1 from "./fixtures/session-v1.json";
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

  it("an unaided transfer answer stays shown after the item is checked again for practice", () => {
    const once = S.answer(fresh(), "a.harvest.transfer-bakery", 120).session;
    const concept = "c.limiting-factor";
    expect(S.conceptState(once, concept)).toBe("transfer");
    expect(S.conceptState(S.answer(once, "a.harvest.transfer-bakery", 120).session, concept)).toBe("transfer");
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

describe("readings and claims", () => {
  const RUN = { type: "run" };
  const value = (s: S.Session, label: string) => S.readingsOf(s).filter((r) => r.label === label).map((r) => r.value);

  it("notes what an object shows, once per change, and never touches the simulation", () => {
    const start = S.enterDistrict(fresh(), "fields");
    let s = S.takeReadings(start, "B");
    expect(value(s, "Nutrients")).toEqual(["15 / 30 units"]);
    expect(S.readingsOf(s).some((r) => r.label === "Limiting factor")).toBe(false); // no outcome while planning
    expect(S.takeReadings(s, "B")).toBe(s);
    expect(S.takeReadings(s, "nowhere")).toBe(s);
    s = S.takeReadings(playAll(s, [{ type: "compost", fieldId: "B", units: 15 }]), "B");
    expect(value(s, "Nutrients")).toEqual(["15 / 30 units", "30 / 30 units"]);
    expect(new Set(s.readings.map((r) => r.id)).size).toBe(s.readings.length);
    expect(S.takeReadings(start, "A").attempts).toBe(start.attempts);
    expect(s.observations).toEqual([]);
  });

  it("keeps every version of a claim and refuses one that cannot be made", () => {
    let s = S.takeReadings(S.enterDistrict(fresh(), "fields"), "B");
    const ids = s.readings.map((r) => r.id);
    const guess = { causeId: "harvest.water-short", readingIds: [] };
    s = S.claim(s, "B", guess);
    expect(S.claim(s, "B", guess)).toBe(s);
    s = S.claim(s, "B", { causeId: "harvest.nutrients-short", readingIds: ids, confidence: "high" });
    expect(S.claimFor(s, "B")!.versions.map((v) => [v.causeId, v.readingIds.length, v.confidence])).toEqual([["harvest.water-short", 0, null], ["harvest.nutrients-short", 4, "high"]]);
    expect(S.claim(s, "reservoir", guess)).toBe(s); // not a thing that can be held back
    expect(S.claim(s, "B", { causeId: "blackout.cut-off", readingIds: [] })).toBe(s);
    expect(S.claim(s, "A", { ...guess, readingIds: ["harvest#9/r1"] })).toBe(s);
  });

  it("the object in focus is one the crisis has, and is cleared by a new attempt", () => {
    const s = S.select(S.enterDistrict(fresh(), "foundry"), "L2");
    expect(s.selectedId).toBe("L2");
    expect(S.select(s, "Terrace")).toBe(s);
    expect(S.select(s, null).selectedId).toBeNull();
    expect(S.tryAgain(s).selectedId).toBeNull();
  });

  // The gate of step 1: a whole crisis with notes, a claim and a fork, saved, loaded and continued.
  const PLANS = {
    fields: { first: script("equal-shares").firstSeason.slice(0, -1), fix: [{ type: "allocate", fieldId: "A", liters: 200 }], object: "C", causeId: "harvest.water-short" },
    foundry: { first: [{ type: "bridge", lineId: "L3" }], fix: [{ type: "bridge", lineId: "L2" }], object: "clinic", causeId: "blackout.cut-off" },
    exchange: { first: [{ type: "produce", goodId: "bread", units: 20 }], fix: [{ type: "produce", goodId: "bread", units: 60 }], object: "bread", causeId: "exchange.too-few" },
  } as const;
  for (const [district, p] of Object.entries(PLANS) as [keyof typeof PLANS, (typeof PLANS)[keyof typeof PLANS]][]) {
    it(`${district}: a crisis with readings, a claim and a fork survives a save and goes on the same`, () => {
      const plain = playAll(S.enterDistrict(fresh(), district), [...p.first, RUN]);
      let s = S.takeReadings(S.enterDistrict(fresh(), district), p.object);
      s = S.takeReadings(playAll(s, [...p.first, RUN]), p.object);
      s = S.claim(s, p.object, { causeId: p.causeId, readingIds: S.readingsOf(s).map((r) => r.id), confidence: "medium" });
      expect(S.activeAttempt(s)!.hash).toBe(S.activeAttempt(plain)!.hash);
      expect(s.observations).toEqual(plain.observations);
      const own = S.activeAttempt(s)!.hash;
      s = S.takeReadings(playAll(S.forkAt(s, p.first.length, "what if"), [...p.fix]), p.object);
      const back = S.restore(JSON.parse(JSON.stringify(s)))!;
      expect(back).toEqual(s);
      const [a, b] = [s, back].map((x) => S.activeAttempt(playAll(x, [RUN]))!);
      expect(b).toEqual(a);
      expect(a!.hash).toBe(own);
      expect(a!.forkHashes["echo-1"]).not.toBe(own);
    });
  }
});

describe("older and damaged saves", () => {
  it("a version 1 save is brought up to date with nothing lost", () => {
    const s = S.restore(v1)!;
    expect(s.version).toBe(2);
    expect([s.readings, s.claims, s.selectedId]).toEqual([[], [], null]);
    expect(s.observations).toEqual(v1.observations);
    expect(s.attempts[0]!.hash).toBe("8a24c0092baee20d");
    expect(Object.keys(s.attempts[0]!.forkHashes)).toEqual(["echo-1"]);
    expect(S.restore(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it("a fork that does not replay is dropped alone, and a new fork does not take its id's place wrongly", () => {
    let s = S.takeReadings(S.restore(v1)!, "A");
    s = S.takeReadings(S.forkAt(s, 0, "second"), "A");
    const main = s.readings.filter((r) => r.branchId !== "echo-2").length;
    const bad = JSON.parse(JSON.stringify(s)) as S.Session;
    bad.attempts[0]!.forkHashes["echo-2"] = "0000000000000000";
    const back = S.restore(bad)!;
    expect(back.attempts[0]!.branches.map((b) => b.id)).toEqual(["main", "echo-1"]);
    expect(back.attempts[0]!.activeBranchId).toBe("main");
    expect(back.readings).toHaveLength(main);
    expect(S.activeAttempt(S.forkAt(back, 0, "again"))!.branches.map((b) => b.id)).toEqual(["main", "echo-1", "echo-2"]);
  });
});

describe("a season in Echo", () => {
  it("is one entry after the decisions, whether it was run at once or stepped", () => {
    const plan = [{ type: "allocate", fieldId: "A", liters: 160 }, { type: "allocate", fieldId: "B", liters: 240 }];
    const line = (season: unknown[]) => S.decisions(S.echoCheckpoints(S.activeAttempt(playAll(S.enterDistrict(fresh(), "fields"), [...plan, ...season]))!));
    const once = line([{ type: "run" }]);
    const stepped = line(Array.from({ length: 10 }, () => ({ type: "step" })));
    expect(stepped.map((p) => [p.status, p.hash])).toEqual(once.map((p) => [p.status, p.hash]));
    expect(once.map((p) => p.status)).toEqual(["planning", "planning", "planning", "complete"]);
    expect(line([{ type: "step" }, { type: "step" }]).at(-1)).toMatchObject({ status: "running", tick: 2 });
  });
});

describe("claims as evidence", () => {
  const plan = [{ type: "allocate", fieldId: "C", liters: 100 }];
  const cite = (s: S.Session): S.Session => {
    const r = S.takeReadings(s, "C");
    const ids = S.latestReadings(r).filter((x) => /^Water (allocated|demand)$/.test(x.label)).map((x) => x.id);
    return S.claim(r, "C", { causeId: "harvest.water-short", readingIds: ids });
  };
  const claimsIn = (s: S.Session) => s.observations.filter((o) => o.signalId === "harvest.claim").map((o) => o.outcome);

  it("a claim made before the season is one piece of evidence, by its readings", () => {
    const s = cite(playAll(S.enterDistrict(fresh(), "fields"), plan));
    expect(claimsIn(s)).toEqual([]);
    expect(claimsIn(playAll(s, [{ type: "run" }]))).toEqual(["supported"]);
  });
  it("a claim made after a step was seen is not, and neither is no claim", () => {
    const seen = cite(playAll(S.enterDistrict(fresh(), "fields"), [...plan, { type: "step" }]));
    expect(claimsIn(playAll(seen, [{ type: "run" }]))).toEqual([]);
    expect(claimsIn(playAll(S.enterDistrict(fresh(), "fields"), [...plan, { type: "run" }]))).toEqual([]);
  });
});

describe("Echo in the world", () => {
  const plan = [{ type: "allocate", fieldId: "A", liters: 333 }, { type: "allocate", fieldId: "B", liters: 333 }, { type: "allocate", fieldId: "C", liters: 334 }];
  const scenario = scenarioById("harvest");
  /** The season, then a what-if from its second decision that gives C the rest of the water. */
  const forked = (): { before: S.Session; after: S.Session } => {
    const before = playAll(S.enterDistrict(fresh(), "fields"), [...plan, { type: "step" }, { type: "run" }]);
    const after = playAll(S.forkAt(before, 2, "What-if"), [{ type: "allocate", fieldId: "B", liters: 200 }, { type: "allocate", fieldId: "C", liters: 400 }, { type: "run" }]);
    return { before, after };
  };

  it("both lines match up to the fork and differ after it, and the original is untouched", () => {
    const { before, after } = forked();
    const [own, whatIf] = after.attempts[0]!.branches as [Branch, Branch];
    const hashes = (b: Branch): string[] => checkpoints(moduleFor(scenario), scenario, b.actions).map((p) => p.hash);
    expect(hashes(whatIf).slice(0, 3)).toEqual(hashes(own).slice(0, 3));
    expect(hashes(whatIf)[3]).not.toBe(hashes(own)[3]);
    expect(after.attempts[0]!.hash).toBe(before.attempts[0]!.hash);
    expect(own).toEqual(before.attempts[0]!.branches[0]);
  });

  it("shows any step of either line, ending where the line ended", () => {
    const { after } = forked();
    for (const b of after.attempts[0]!.branches) {
      expect(S.seasonAt(scenario, b, 0)).toMatchObject({ status: "planning", tick: 0 });
      expect(S.seasonAt(scenario, b, 4).tick).toBe(4);
      expect(hashState(S.seasonAt(scenario, b, 10))).toBe(hashState(S.branchState(scenario, b)));
    }
    const [own, whatIf] = after.attempts[0]!.branches as [Branch, Branch];
    const diffs = S.objectDiffs(scenario, S.seasonAt(scenario, own, 0), S.seasonAt(scenario, whatIf, 0));
    expect(diffs.filter((d) => d.label === "Water allocated").map((d) => [d.objectId, d.a, d.b])).toEqual([["B", "333 L", "200 L"], ["C", "334 L", "400 L"]]);
  });

  it("both lines survive a reload", () => {
    const { after } = forked();
    expect(S.restore(JSON.parse(JSON.stringify(after)))).toEqual(after);
  });
});

describe("practice and the finale", () => {
  const solve: Record<string, unknown[]> = {
    fields: [["A", 200], ["B", 300], ["C", 500]].map(([fieldId, liters]) => ({ type: "allocate", fieldId, liters })).concat([{ type: "compost", fieldId: "B", units: 15 } as never]),
  };
  const play = (s: S.Session, actions: readonly unknown[]): S.Session => [...actions, { type: "run" }].reduce<S.Session>((x, a) => {
    const r = S.act(x, a);
    expect(r.error).toBeNull();
    return r.session;
  }, s);
  it("takes no evidence and no milestone from practice, and survives a reload", () => {
    let s = S.startPractice(S.newSession("t"), "fields");
    expect(S.currentPlay(s)!.scenario.id).toBe("harvest~1");
    s = play(s, []);
    expect(s.observations).toEqual([]);
    expect(S.milestones(s, "fields").every((m) => !m.done)).toBe(true);
    expect(S.restore(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(S.leaveOutcome(s).phase).toBe("world");
    expect(S.currentPlay(S.startPractice(s, "fields"))!.scenario.id).toBe("harvest~2");
  });
  it("keeps the finale closed until the three crises are solved, with practice open", () => {
    const s = S.newSession("t");
    expect([...S.beforeFinale(s)].sort()).toEqual(["exchange", "fields", "foundry"]);
    expect(S.startFinale(s)).toBe(s);
    expect(S.beforeFinale(play(S.enterDistrict(s, "fields"), solve.fields!)).sort()).toEqual(["exchange", "foundry"]);
    const practice = S.startPractice(s, "nexus");
    expect(S.currentPlay(practice)!.scenario.id).toBe("city~600~40~50~practice");
    expect(S.finaleSolved(practice)).toBe(false);
  });
  it("replays a run whose settings changed between weeks", () => {
    let s = S.startPractice(S.newSession("t"), "nexus");
    for (const a of [{ type: "share", to: "pump", kw: 30 }, { type: "step" }, { type: "share", to: "pump", kw: 10 }, { type: "step" }]) s = S.act(s, a).session;
    const { scenario, branch, state } = S.currentPlay(s)!;
    expect(S.seasonAt(scenario, branch, 2)).toEqual(state);
    expect(S.seasonAt(scenario, branch, 1)).toMatchObject({ tick: 1, waterL: 1700 });
    expect(S.restore(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});
