import { describe, expect, it } from "vitest";
import { hashState } from "../src/canonical.js";
import { checkpoints, diffStates, evaluateObjectives, fork, predictionSignal, replay, rootBranch, transition } from "../src/engine.js";
import { harvest, harvestSignals, type HarvestState } from "../src/harvest.js";
import { mulberry32, randInt } from "../src/rng.js";
import { allocate, deepFreeze, play, scenario } from "./helpers.js";

const S = scenario("harvest");
const RETRY = scenario("harvest-retry");
const yieldOf = (s: HarvestState) => harvest.metrics(s).totalYield;

describe("Harvest model: authored numbers", () => {
  it("equal split wastes water and misses the target (1,368 kg, 166 L runoff)", () => {
    const s = play(S, [...allocate(333, 333, 334), { type: "run" }]);
    expect(s.fields.map((f) => f.progress)).toEqual([400, 300, 668]);
    expect(s.fields.map((f) => f.runoff)).toEqual([133, 33, 0]);
    expect(harvest.metrics(s)).toMatchObject({ totalYield: 1368, runoff: 166, reservoirRemaining: 0 });
    expect(evaluateObjectives(harvest, S, s).map((o) => o.met)).toEqual([false, false, false]);
  });
  it("proportional split without compost is limited by nutrients on Terrace B (1,700 kg)", () => {
    const s = play(S, [...allocate(200, 300, 500), { type: "run" }]);
    expect(s.fields.map((f) => f.progress)).toEqual([400, 300, 1000]);
    expect(harvest.metrics(s)).toMatchObject({ totalYield: 1700, runoff: 0 });
    // Target missed, Terrace B below 75% of its potential, nothing wasted.
    expect(evaluateObjectives(harvest, S, s).map((o) => o.met)).toEqual([false, false, true]);
  });
  it("proportional split with compost on the limiting field meets every objective", () => {
    // Five units reach the 1,800 kg target but leave Terrace B at 66% of its potential: that crop fails.
    const five = play(S, [...allocate(200, 300, 500), { type: "compost", fieldId: "B", units: 5 }, { type: "run" }]);
    expect(yieldOf(five)).toBe(1800);
    expect(evaluateObjectives(harvest, S, five).map((o) => [o.id, o.met])).toEqual([["o.feed", true], ["o.every-crop", false], ["o.no-runoff", true]]);
    const all = play(S, [...allocate(200, 300, 500), { type: "compost", fieldId: "B", units: 15 }, { type: "run" }]);
    expect(yieldOf(all)).toBe(2000);
    expect(evaluateObjectives(harvest, S, all).every((o) => o.met)).toBe(true);
  });
  it("in the drought retry, need-based sharing is what keeps every crop alive", () => {
    const R = scenario("harvest-retry");
    const met = (water: [number, number, number]) =>
      evaluateObjectives(harvest, R, play(R, [...allocate(...water), { type: "compost", fieldId: "B", units: 10 }, { type: "run" }])).map((o) => o.met);
    expect(met([160, 240, 400])).toEqual([true, true, true]); // the same 80% of need for everyone
    expect(met([200, 100, 500])).toEqual([true, false, true]); // enough food in total, but the maize fails
    expect(met([266, 267, 267])).toEqual([false, false, false]); // equal shares: runoff on A, rice at 53%
  });
  it("extra water never raises yield beyond the nutrient cap (limiting factor, not additive)", () => {
    const base = play(S, [...allocate(200, 300, 500), { type: "run" }]);
    const moreWaterOnB = play(S, [...allocate(100, 400, 500), { type: "run" }]);
    expect(moreWaterOnB.fields[1]!.progress).toBe(base.fields[1]!.progress);
    expect(moreWaterOnB.fields[1]!.runoff).toBe(100);
  });
  it("accepts more than one valid strategy for the drought retry", () => {
    const proportional = play(RETRY, [...allocate(160, 240, 400), { type: "compost", fieldId: "B", units: 10 }, { type: "run" }]);
    const alternative = play(RETRY, [...allocate(180, 240, 380), { type: "compost", fieldId: "B", units: 10 }, { type: "run" }]);
    expect(yieldOf(proportional)).toBe(1600);
    expect(yieldOf(alternative)).toBe(1600);
    for (const s of [proportional, alternative]) expect(evaluateObjectives(harvest, RETRY, s).every((o) => o.met)).toBe(true);
    const equal = play(RETRY, [...allocate(266, 267, 267), { type: "compost", fieldId: "B", units: 10 }, { type: "run" }]);
    expect(evaluateObjectives(harvest, RETRY, equal).some((o) => !o.met)).toBe(true);
    const noCompost = play(RETRY, [...allocate(160, 240, 400), { type: "run" }]);
    expect(yieldOf(noCompost)).toBe(1420);
  });
  it("delivers whole litres that add up exactly to the allocation", () => {
    let s = play(S, allocate(333, 333, 334));
    const seen: number[] = [];
    for (let t = 0; t < 10; t++) {
      s = play(S, [{ type: "step" }], s);
      seen.push(s.fields[0]!.waterDelivered);
    }
    expect(seen).toEqual([33, 66, 99, 133, 166, 199, 233, 266, 299, 333]);
    expect(s.status).toBe("complete");
  });
});

describe("Harvest reducer: determinism and invariants", () => {
  it("holds conservation and bounds for 300 seeded random plans at every tick", () => {
    const rand = mulberry32(S.seed);
    for (let n = 0; n < 300; n++) {
      let s = harvest.init(S);
      let left = s.reservoir.volume;
      let compost = s.compost.initial;
      for (const f of s.fields) {
        const liters = randInt(rand, 0, left);
        const units = randInt(rand, 0, compost);
        left -= liters;
        compost -= units;
        s = play(S, [{ type: "allocate", fieldId: f.id, liters }, { type: "compost", fieldId: f.id, units }], s);
      }
      expect(harvest.invariants(s, S)).toEqual([]);
      while (s.status !== "complete") {
        s = play(S, [{ type: "step" }], s);
        expect(harvest.invariants(s, S)).toEqual([]);
      }
      // Yield per litre is 2 kg in this scenario, so yield can never exceed 2 * water used.
      const used = s.fields.reduce((a, f) => a + f.waterUsed, 0);
      expect(yieldOf(s)).toBeLessThanOrEqual(2 * used);
    }
  });
  it("stepping ten times equals one run (same canonical hash)", () => {
    const plan = [...allocate(150, 350, 400), { type: "compost", fieldId: "B", units: 7 }];
    const run = play(S, [...plan, { type: "run" }]);
    const stepped = play(S, [...plan, ...Array.from({ length: 10 }, () => ({ type: "step" }))]);
    expect(hashState(stepped)).toBe(hashState(run));
  });
  it("never mutates its input (frozen states pass through every action)", () => {
    let s = deepFreeze(harvest.init(S));
    const actions = [
      ...allocate(200, 300, 500),
      { type: "compost", fieldId: "B", units: 5 },
      { type: "predict", metric: "totalYield", value: 1800, confidence: "medium" },
      { type: "inspect", target: "B" },
      { type: "explain" },
      { type: "step" },
      { type: "pause" },
      { type: "run" },
      { type: "reset" },
    ];
    for (const a of actions) {
      const r = transition(harvest, S, s, a);
      expect(r.ok).toBe(true);
      s = deepFreeze(r.state);
    }
    expect(hashState(s)).toBe(hashState(harvest.init(S)));
  });
  it("rejects invalid actions without changing state", () => {
    const start = play(S, allocate(200, 300, 400));
    const bad: [unknown, string][] = [
      [{ type: "allocate", fieldId: "C", liters: 501 }, "insufficient-resource"],
      [{ type: "allocate", fieldId: "A", liters: -1 }, "bad-params"],
      [{ type: "allocate", fieldId: "A", liters: 10.5 }, "bad-params"],
      [{ type: "allocate", fieldId: "A", liters: "100" }, "bad-params"],
      [{ type: "allocate", fieldId: "Z", liters: 10 }, "unknown-target"],
      [{ type: "compost", fieldId: "B", units: 16 }, "insufficient-resource"],
      [{ type: "predict", metric: "nonsense", value: 1 }, "unknown-target"],
      [{ type: "predict", metric: "totalYield", value: 1.5 }, "bad-params"],
      [{ type: "predict", metric: "totalYield", value: 5, confidence: "certain" }, "bad-params"],
      [{ type: "inspect", target: "nowhere" }, "unknown-target"],
      [{ type: "pause" }, "wrong-phase"],
      [{ type: "teleport" }, "unknown-action"],
      [null, "bad-params"],
      ["run", "bad-params"],
    ];
    const before = hashState(start);
    for (const [action, code] of bad) {
      const r = transition(harvest, S, start, action);
      expect(r.ok, JSON.stringify(action)).toBe(false);
      if (!r.ok) expect(r.error.code).toBe(code);
      expect(r.state).toBe(start);
      expect(hashState(r.state)).toBe(before);
    }
  });
  it("locks the plan once the season starts", () => {
    const running = play(S, [...allocate(200, 300, 500), { type: "step" }]);
    for (const a of [{ type: "allocate", fieldId: "A", liters: 1 }, { type: "compost", fieldId: "B", units: 1 }, { type: "clear" }, { type: "predict", metric: "totalYield", value: 1 }]) {
      const r = transition(harvest, S, running, a);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("wrong-phase");
    }
    const done = play(S, [{ type: "run" }], running);
    expect(transition(harvest, S, done, { type: "run" }).ok).toBe(false);
    expect(transition(harvest, S, done, { type: "step" }).ok).toBe(false);
  });
});

describe("Replay, fork and diff (Echo)", () => {
  const actions = [...allocate(333, 333, 334), { type: "predict", metric: "totalYield", value: 2000 }, { type: "run" }];
  it("replay reproduces the canonical hash and skips rejected actions", () => {
    const direct = play(S, actions);
    const r = replay(harvest, S, actions);
    expect(hashState(r.state)).toBe(hashState(direct));
    const withJunk = replay(harvest, S, [{ type: "allocate", fieldId: "A", liters: 99999 }, ...actions, { type: "run" }]);
    expect(hashState(withJunk.state)).toBe(hashState(direct));
    expect(withJunk.rejected.map((x) => x.index)).toEqual([0, actions.length + 1]);
    expect(r.hashes).toHaveLength(actions.length);
  });
  it("a fork that repeats the parent's actions reaches the same hash; a changed fork diverges", () => {
    const main = { ...rootBranch(), actions };
    const same = fork(main, 3, "b1", "Same plan");
    same.actions.push(...actions.slice(3));
    expect(hashState(replay(harvest, S, same.actions).state)).toBe(hashState(replay(harvest, S, main.actions).state));

    const changed = fork(main, 0, "b2", "Proportional instead");
    changed.actions.push(...allocate(200, 300, 500), { type: "compost", fieldId: "B", units: 15 }, { type: "run" });
    const a = replay(harvest, S, main.actions).state;
    const b = replay(harvest, S, changed.actions).state;
    expect(hashState(a)).not.toBe(hashState(b));
    expect(changed.parentId).toBe("main");
    const diff = diffStates(harvest, S, a, b);
    expect(diff.find((d) => d.label === "totalYield")).toMatchObject({ a: "1368", b: "2000", delta: 632 });
    expect(diff.find((d) => d.label === "runoff")).toMatchObject({ delta: -166 });
    expect(() => fork(main, 99, "x", "bad")).toThrow(RangeError);
  });
  it("lists checkpoints with a hash after every state-changing action", () => {
    const cps = checkpoints(harvest, S, actions);
    expect(cps[0]).toMatchObject({ index: 0, label: "Start", status: "planning" });
    expect(cps.at(-1)).toMatchObject({ status: "complete", tick: 10 });
    expect(new Set(cps.map((c) => c.hash)).size).toBe(cps.length);
  });
});

describe("Predictions and gameplay signals", () => {
  it("resolves predictions against the authored tolerance", () => {
    const good = play(S, [...allocate(200, 300, 500), { type: "predict", metric: "totalYield", value: 1650 }, { type: "run" }]);
    expect(good.resolved).toEqual([{ metric: "totalYield", value: 1650, confidence: null, actual: 1700, correct: true }]);
    expect(predictionSignal(S, good)).toEqual({ signalId: "harvest.prediction", outcome: "accurate" });
    const over = play(S, [...allocate(333, 333, 334), { type: "predict", metric: "totalYield", value: 2000 }, { type: "run" }]);
    expect(predictionSignal(S, over)?.outcome).toBe("over");
    const under = play(S, [...allocate(200, 300, 500), { type: "predict", metric: "totalYield", value: 900 }, { type: "run" }]);
    expect(predictionSignal(S, under)?.outcome).toBe("under");
  });
  it("treats a missing prediction as missing evidence, not as an outcome", () => {
    const none = play(S, [...allocate(200, 300, 500), { type: "run" }]);
    expect(predictionSignal(S, none)).toBeNull();
  });
  it("classifies committed plans into the authored signal outcomes", () => {
    const sig = (acts: unknown[]) => Object.fromEntries(harvestSignals(play(S, acts)).map((g) => [g.signalId, g.outcome]));
    expect(sig(allocate(333, 333, 334))["harvest.allocation"]).toBe("equal");
    expect(sig(allocate(200, 300, 500))["harvest.allocation"]).toBe("proportional");
    expect(sig(allocate(150, 450, 400))["harvest.allocation"]).toBe("over-demand");
    expect(sig(allocate(100, 100, 100))["harvest.allocation"]).toBe("equal");
    expect(sig(allocate(100, 200, 300))["harvest.allocation"]).toBe("under-total");
    expect(sig(allocate(200, 250, 550))["harvest.allocation"]).toBe("over-demand");
    expect(sig(allocate(180, 290, 430))["harvest.allocation"]).toBe("other");
    expect(sig([])["harvest.compost"]).toBe("none");
    expect(sig([{ type: "compost", fieldId: "B", units: 10 }])["harvest.compost"]).toBe("limiting-field");
    expect(sig(["A", "B", "C"].map((fieldId) => ({ type: "compost", fieldId, units: 5 })))["harvest.compost"]).toBe("spread");
    expect(sig([{ type: "compost", fieldId: "C", units: 9 }])["harvest.compost"]).toBe("other");
  });
  it("emits the plan's signals when the season starts", () => {
    const planned = play(S, allocate(333, 333, 334));
    const r = transition(harvest, S, planned, { type: "step" });
    expect(r.ok && r.events[0]).toMatchObject({ type: "plan-committed", data: { signals: ["harvest.allocation:equal", "harvest.compost:none"] } });
  });
  it("clearing the plan returns the compost to the store", () => {
    const s = play(S, [...allocate(333, 333, 334), { type: "compost", fieldId: "A", units: 5 }, { type: "compost", fieldId: "B", units: 10 }, { type: "clear" }]);
    expect(s.compost).toEqual({ initial: 15, available: 15 });
    expect(s.fields.map((f) => [f.waterAllocated, f.compostAllocated])).toEqual([[0, 0], [0, 0], [0, 0]]);
    expect(harvest.invariants(s, S)).toEqual([]);
    expect(hashState(s)).toBe(hashState(harvest.init(S)));
  });
  it("describes every entity with quantities and a non-colour status", () => {
    const planned = play(S, allocate(333, 333, 334));
    const s = play(S, [...allocate(333, 333, 334), { type: "step" }]);
    const entities = harvest.entities(s, S);
    expect(entities.map((e) => e.id)).toEqual(["reservoir", "compost", "A", "B", "C"]);
    const b = entities.find((e) => e.id === "B")!;
    expect(b.summary).toContain("limited by nutrients");
    expect(b.summary).toContain("33 L runs off");
    for (const e of [...entities, ...harvest.entities(planned, S)]) expect(e.statusText).toMatch(/^[●◆▲○] \w+/);
  });
  it("does not give the outcome away while the plan is being made", () => {
    const planned = play(S, [...allocate(333, 333, 334), { type: "compost", fieldId: "B", units: 15 }]);
    for (const e of harvest.entities(planned, S)) {
      const text = [e.summary, e.statusText, ...e.facts.map((f) => `${f.label} ${f.value}`)].join(" ");
      expect(text).not.toMatch(/limit|run off|runs off|grown|Thriving|Stressed|Failing/i);
      // No projected yield: the only kilogram figures are each field's full harvest.
      expect(text.match(/\d+ kg/g) ?? []).toEqual(e.kind === "field" ? [`${planned.fields.find((f) => f.id === e.id)!.potentialYield} kg`, `${planned.fields.find((f) => f.id === e.id)!.potentialYield} kg`] : []);
    }
    const b = harvest.entities(planned, S).find((e) => e.id === "B")!;
    expect(b.summary).toContain("333 L allocated and 30 nutrient units");
  });
  it("explains one field on request", () => {
    const s = play(S, allocate(333, 333, 334));
    const lines = harvest.explain(s, S, "B");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("50%");
  });
});
