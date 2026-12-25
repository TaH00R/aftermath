// The catalogue: every string and every function in it is run through the voice rules, and the parts that
// must agree with the engine, the store and the authored content are checked against them.
import { describe, expect, it } from "vitest";
import { diffStates, moduleFor, replay, transition, type AnyAction, type RejectCode } from "@aftermath/simulation";
import { content } from "../content.js";
import { districtPlans, milestones, newSession } from "../game/session.js";
import { amount, count, crisisPhase, decisionLabel, en, HONESTY_LINE, list, LOOP_STEPS, metricName, needed, num, quote, screenOf, SCREENS, SYMBOL } from "./en.js";
import { COMPOST, HARVEST, PLANS, play, predict } from "./testkit.js";
import { capitalProblems, voiceProblems } from "./voice.js";

/**
 * Arguments for every function in the catalogue, by path. Each list is one call; functions with branches
 * get one call per branch. A function added to the catalogue without an entry here fails the test below.
 */
const SAMPLES: Record<string, unknown[][]> = {
  "app.pageTitle": [["Review with Archive"]],
  "topBar.place": [["Fields", "Harvest"]],
  "loop.position": [[2, 7, "Review"], [1, 7, "Crisis", "Plan"]],
  "goals.summary": [[2, 3]],
  "goals.summaryPending": [[3]],
  "goals.summaryRunning": [[3]],
  "goals.summaryCity": [[0, 1]],
  "goals.result": [["1,668 kg", "at least 1,800 kg"]],
  "goals.districtHeading": [["Fields"]],
  "landing.status": [[1, 4], [2, 4]],
  "landing.continueAt": [["Fields · Harvest"]],
  "settings.on": [["High contrast"]],
  "settings.off": [["High contrast"]],
  "settings.set": [["Text size", "150%"]],
  "awakening.captionOf": [[2, 6]],
  "world.intro": [[1, 4], [2, 4]],
  "world.open": [["Fields"]],
  "world.next": [["Review"]],
  "world.progress": [[1, 3]],
  "world.archive.start": [["Fields"]],
  "world.archive.progress": [["Fields", "Review"]],
  "world.archive.restored": [["Fields"]],
  "crisis.brief.describe": [["Terrace B"]],
  "crisis.plan.waterLabel": [["Terrace B"]],
  "crisis.plan.compostLabel": [["Terrace B"]],
  "crisis.plan.add": [["10 L"]],
  "crisis.plan.take": [["10 L"]],
  "crisis.plan.addTo": [["10 L", "Terrace B"]],
  "crisis.plan.takeFrom": [["1 unit", "Terrace B"]],
  "crisis.plan.waterLeft": [[400, 1000]],
  "crisis.plan.compostLeft": [[10, 15], [1, 1]],
  "crisis.plan.waterSet": [["Terrace B", 300, 400, 1000]],
  "crisis.plan.compostSet": [["Terrace B", 1, 14, 15], ["Terrace B", 15, 0, 15]],
  "crisis.predict.valueLabel": [["Total harvest", "kg"]],
  "crisis.predict.confidenceLegend": [["Total harvest"]],
  "crisis.predict.more": [[2], [1]],
  "crisis.predict.recorded": [["Total harvest", "1,900 kg", "High"], ["Total harvest", "1,900 kg", null]],
  "crisis.season.runHelp": [[10], [1]],
  "crisis.season.stepHelp": [[10]],
  "crisis.season.progress": [[3, 10]],
  "crisis.season.stepLine": [[3, 10, 300, 1000, 540]],
  "crisis.season.paused": [[3, 10]],
  "crisis.outcome.headline": [[2, 3], [1, 1]],
  "crisis.outcome.prediction": [["Total harvest", "1,900 kg", "1,468 kg"]],
  "crisis.outcome.margin": [["73 kg"]],
  "crisis.outcome.confidence": [["High"]],
  "crisis.outcome.archive.recorded": [[3], [1]],
  "crisis.outcome.archive.retry": [[3], [1]],
  "crisis.rejected.unchanged": [["Water for Terrace B", "300 L"]],
  "review.showAll": [[7]],
  "review.startNamed": [["Ratio blocks: sharing by need"]],
  "review.skipped": [["Overflow check"], [null]],
  "intervention.lab.recorded": [["2, 4 and 6: each gets what it needs"]],
  "intervention.lab.differed": [["Growth follows the scarcer input."]],
  "intervention.labs.ratio-blocks.amountLabel": [["Basin 1"]],
  "intervention.labs.ratio-blocks.left": [[4, 12]],
  "intervention.labs.ratio-blocks.basin": [["Basin 1", 2, 2], ["Basin 1", 2, 4], ["Basin 1", 2, 3], ["Basin 3", 6, 4], ["Basin 3", 6, 5]],
  "intervention.labs.ratio-blocks.summary": [[0, 0], [1, 2], [2, 1]],
  "intervention.labs.limiting-factor.result": [[100, 50], [40, 80], [70, 70], [150, 120]],
  "intervention.labs.depletion.result": [[1000, 120, 20], [1000, 20, 20], [1000, 20, 30], [100, 101, 1]],
  "intervention.labs.percent-change.result": [[80, 25, 25], [80, 0, 0]],
  "intervention.labs.supply-demand.result": [[10, 40, 30], [12, 28, 30]],
  "intervention.labs.budget-tradeoff.result": [[120, 120, 60], [240, 120, 100]],
  "intervention.labs.power-energy.result": [[60, 20], [60, 45], [60, 0]],
  "intervention.labs.dependency-trace.result": [["the mill yard", "the line from the north yard"]],
  "intervention.labs.bottleneck.result": [[40, 30], [40, 45]],
  "intervention.check.numberLabel": [["L"]],
  "intervention.check.yourAnswer": [["150 L"]],
  "echo.forkFrom": [["Water for Terrace B: 333 L"]],
  "echo.forkLabel": [[1]],
  "echo.openFork": [["Fork 1"]],
  "echo.forkState.ran": [[3, 3], [0, 1]],
  "echo.diff": [
    ["Total harvest", "1,468 kg", "2,000 kg", "Your own season", "Fork 1", 532, "kg"],
    ["Water lost to runoff", "166 L", "0 L", "Your own season", "Fork 1", -166, "L"],
    ["Terrace B: Limiting factor", "nutrients", "none", "Your own season", "Fork 1", null, ""],
    ["Compost used", "15 units", "15 units", "Your own season", "Fork 1", 0, "units"],
  ],
  "transfer.intro": [[2, 2], [1, 1]],
  "transfer.questionOf": [[1, 4]],
  "transfer.amountLabel": [["Vaccine fridge", "kW"]],
  "transfer.totalSoFar": [[80, "kW"]],
  "transfer.compareDialog.body": [[1], [3]],
  "transfer.yourAnswer": [["10, 20 and 50 kW"]],
  "restored.title": [["Fields", "restored"], ["Fields", "stabilizing"], ["Fields", "damaged"]],
  "mirror.next.step": [["Limiting factor bench"]],
  "about.explanations": [[HARVEST.diagnostics.hypotheses.map((h) => h.label)]],
  "about.licenceRow": [["Inter", "rsms.me/inter", "SIL Open Font License 1.1"]],
};

/** Names that appear in the samples and may keep their capital inside a sentence. They are authored names. */
const SAMPLE_NAMES = ["Terrace", "Lowland", "Basin", "Fork", "Review", "Harvest", "Inter", "SIL", "Open", "Font", "License", "Crisis", "Plan", "High"];

interface Leaf {
  path: string;
  text: string;
}

/** Every string in the catalogue, with the outputs of every function for its sample arguments. */
function leaves(node: unknown, path = ""): Leaf[] {
  if (typeof node === "string") return [{ path, text: node }];
  if (typeof node === "function") {
    const calls = SAMPLES[path];
    if (!calls) throw new Error(`no sample arguments for ${path}`);
    return calls.map((args) => ({ path, text: String((node as (...a: unknown[]) => unknown)(...args)) }));
  }
  if (Array.isArray(node)) return node.flatMap((x, i) => leaves(x, `${path}[${i}]`));
  if (node && typeof node === "object") return Object.entries(node).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  return [];
}

const all = leaves(en);

/** Two lines say what Archive never does, so they name the thing they rule out. Nothing else may. */
const DENIALS = new Set(["I talk about the task in front of us and what I saw there. I do not rate people, and I never guess at a disability.", "It reasons about this task only. It does not rate anyone's ability, and it never infers a disability."]);

describe("the catalogue's voice", () => {
  it("has sample arguments for every function, and no sample without a function", () => {
    const functions = new Set<string>();
    const walk = (node: unknown, path: string): void => {
      if (typeof node === "function") functions.add(path);
      else if (node && typeof node === "object" && !Array.isArray(node)) for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
    };
    walk(en, "");
    expect([...functions].sort()).toEqual(Object.keys(SAMPLES).sort());
    expect(all.length).toBeGreaterThan(300);
  });

  it("no string breaks a voice rule", () => {
    for (const { path, text } of all) {
      // A prefix the engine writes, kept for matching. It is never shown on its own.
      if (path === "crisis.outcome.modelNotePrefix") continue;
      const problems = voiceProblems(text).filter((p) => !(p === "names a disability" && DENIALS.has(text)));
      expect(problems, `${path}: ${text}`).toEqual([]);
    }
  });

  it("the two lines that name a disability are denials, and they are in the catalogue", () => {
    const texts = new Set(all.map((l) => l.text));
    for (const line of DENIALS) {
      expect(texts.has(line)).toBe(true);
      expect(line).toMatch(/never (?:guess at|infers) a disability/);
    }
  });

  it("every string is in sentence case", () => {
    for (const { path, text } of all) {
      const stray = capitalProblems(text).filter((w) => !SAMPLE_NAMES.includes(w));
      expect(stray, `${path}: ${text}`).toEqual([]);
    }
  });

  it("no heading is a question, and no heading or title ends in a full stop or a colon", () => {
    const headings = all.filter(({ path }) => /(?:^|\.)(?:title|heading|\w+Heading)$/.test(path));
    expect(headings.length).toBeGreaterThan(60);
    for (const { path, text } of headings) expect(text, path).not.toMatch(/[?.:]$/);
  });

  it("no string is empty, and no function leaves a gap for a missing value", () => {
    for (const { path, text } of all) {
      expect(text.length, path).toBeGreaterThan(0);
      expect(text, path).not.toMatch(/\s[.,]|\(\)|“”/);
    }
  });

  it("carries the honesty line word for word", () => {
    expect(HONESTY_LINE).toBe("The numbers behind the estimate were written by hand. They have not been fitted to real learners, because no learners have used this yet.");
    expect(en.mirror.honesty).toBe(HONESTY_LINE);
    expect(en.about.learner).toContain(HONESTY_LINE);
  });

  it("keeps one name for an action wherever it appears", () => {
    expect(new Set([en.crisis.predict.record, en.intervention.lab.record]).size).toBe(1);
    expect(new Set([en.intervention.check.record, en.transfer.record]).size).toBe(1);
    expect(new Set([en.crisis.hint.ask, en.transfer.hint, en.crisis.hint.dialog.title]).size).toBe(1);
    expect(new Set([en.crisis.outcome.again, en.review.again, en.restored.again]).size).toBe(1);
    expect(new Set([en.crisis.outcome.toEcho, en.review.toEcho]).size).toBe(1);
    expect(new Set([en.review.toRetry, en.milestones.retry.action]).size).toBe(1);
    expect(new Set([en.crisis.outcome.toTransfer, en.milestones.transfer.action, en.echo.leave.transfer]).size).toBe(1);
    expect(new Set([en.review.account.submit, en.intervention.clarify.submit]).size).toBe(1);
    expect(new Set([en.review.start, en.mirror.start]).size).toBe(1);
    expect(new Set([en.crisis.season.reset, en.crisis.season.resetDialog.title, en.crisis.season.resetDialog.yes]).size).toBe(1);
    expect(new Set([en.review.mirror, en.restored.mirror]).size).toBe(1);
    expect(new Set([en.crisis.outcome.city, en.restored.city, en.crisis.none.action, en.review.empty.action, en.echo.empty.action]).size).toBe(1);
    expect(new Set([en.intervention.back, en.echo.leave.review, en.intervention.missing.action]).size).toBe(1);
  });
});

describe("small formatters", () => {
  it("writes numbers, amounts, counts and lists the way the content does", () => {
    expect(num(1368)).toBe("1,368");
    expect(num(999)).toBe("999");
    expect(num(1234567)).toBe("1,234,567");
    expect(amount(1368, "kg")).toBe("1,368 kg");
    expect(amount(75, "%")).toBe("75%");
    expect(amount(3, "")).toBe("3");
    expect(count(1, "goal")).toBe("1 goal");
    expect(count(3, "goal")).toBe("3 goals");
    expect(count(2, "basin is", "basins are")).toBe("2 basins are");
    expect(list([])).toBe("");
    expect(list(["a"])).toBe("a");
    expect(list(["a", "b"])).toBe("a and b");
    expect(list(["a", "b", "c"])).toBe("a, b and c");
    expect(quote("Echo")).toBe("“Echo”");
  });

  it("puts a goal's threshold in words, from the authored goals", () => {
    const unit = (metric: string) => metricName(metric, HARVEST)!.unit;
    expect(HARVEST.objectives.map((o) => needed(o.op, o.value, unit(o.metric)))).toEqual(["at least 1,800 kg", "at least 75%", "none"]);
    expect(needed("<=", 40, "L")).toBe("at most 40 L");
    expect(needed("==", 80, "kW")).toBe("exactly 80 kW");
  });
});

describe("where the learner is", () => {
  it("maps every store phase to a screen of the design", () => {
    for (const phase of ["landing", "access", "awakening", "world", "review", "intervention", "echo", "transfer", "restored"] as const) expect(screenOf(phase)).toBe(phase);
    expect(screenOf("crisis")).toBe("crisis");
    expect(screenOf("crisis", null)).toBe("crisis");
    expect(screenOf("crisis", { independent: true })).toBe("retry");
    expect(screenOf("crisis", { whatIf: true, independent: true })).toBe("echo");
    expect(screenOf("review", { whatIf: true })).toBe("review");
    for (const step of LOOP_STEPS) {
      expect(SCREENS).toContain(step);
      expect(en.loop.steps[step]).toBeTruthy();
    }
  });

  it("names the part of the crisis from the engine's status", () => {
    expect(crisisPhase("planning", false)).toBe("brief");
    expect(crisisPhase("planning", true)).toBe("plan");
    expect(crisisPhase("running", true)).toBe("season");
    expect(crisisPhase("complete", true)).toBe("outcome");
    for (const phase of ["brief", "plan", "season", "outcome"] as const) expect(en.loop.phases[phase]).toBeTruthy();
  });
});

describe("agreement with the engine, the store and the content", () => {
  const mod = moduleFor(HARVEST);
  const equal = play(HARVEST, [...PLANS.equal, ...COMPOST.spread, predict("totalYield", 1900, "high")]);
  const sound = play(HARVEST, [...PLANS.proportional, ...COMPOST.limitingField]);
  const labels = Object.fromEntries(mod.entities(equal, HARVEST).map((e) => [e.id, e.label]));

  it("names every metric the Harvest engine reports, and hides the projections", () => {
    const named = Object.keys(mod.metrics(equal)).map((key) => [key, metricName(key, HARVEST, labels)] as const);
    expect(named.filter(([, m]) => m === null).map(([key]) => key).sort()).toEqual(["field:A:projectedYield", "field:B:projectedYield", "field:C:projectedYield", "projectedRunoff", "projectedYield"]);
    for (const [key, m] of named) if (m) expect(m.label, key).not.toBe(key);
    expect(metricName("totalYield", HARVEST)).toEqual({ label: "Total harvest", unit: "kg" });
    expect(metricName("field:C:yield", HARVEST, labels)).toEqual({ label: "Lowland C harvest", unit: "kg" });
    expect(metricName("field:C:yield", HARVEST)).toEqual({ label: "C harvest", unit: "kg" });
    expect(metricName("minFieldPct", HARVEST)).toEqual({ label: "Lowest terrace, as a share of its full harvest", unit: "%" });
    expect(metricName("somethingNew", HARVEST)).toEqual({ label: "somethingNew", unit: "" });
    for (const [, m] of named) if (m) expect(voiceProblems(m.label)).toEqual([]);
  });

  it("puts the engine's diff of two finished seasons into lines a learner can read", () => {
    const lines = diffStates(mod, HARVEST, equal, sound).flatMap((d) => {
      // Metric keys are named here; entity facts already carry the entity's label.
      const m = d.delta === null ? { label: d.label, unit: "" } : metricName(d.label, HARVEST, labels);
      return m ? [en.echo.diff(m.label, d.delta === null ? d.a : amount(Number(d.a), m.unit), d.delta === null ? d.b : amount(Number(d.b), m.unit), en.echo.own, en.echo.forkLabel(1), d.delta, m.unit)] : [];
    });
    expect(lines).toContain("Total harvest. Your own season: 1,468 kg. Fork 1: 2,000 kg, 532 kg more.");
    expect(lines).toContain("Water lost to runoff. Your own season: 166 L. Fork 1: 0 L, 166 L less.");
    expect(lines).toContain("Terrace B: Limiting factor. Your own season: nutrients. Fork 1: none.");
    expect(lines.join("\n")).not.toMatch(/projected/i);
    for (const line of lines) expect(voiceProblems(line), line).toEqual([]);
  });

  it("labels every decision in a real action log, and nothing that is not a decision", () => {
    const actions = [...PLANS.equal, ...COMPOST.limitingField.slice(1, 2), predict("totalYield", 1900, "high"), predict("runoff", 0), { type: "clear" }, { type: "inspect", target: "B" }, { type: "step" }, { type: "pause" }, { type: "run" }];
    expect(replay(mod, HARVEST, actions).rejected).toEqual([]);
    expect(actions.map((a) => decisionLabel(a as AnyAction, HARVEST, labels))).toEqual([
      "Water for Terrace A: 333 L",
      "Water for Terrace B: 333 L",
      "Water for Lowland C: 334 L",
      "Compost for Terrace B: 15 units",
      "Prediction: Total harvest 1,900 kg, confidence high",
      "Prediction: Water lost to runoff 0 L",
      "Plan cleared",
      null,
      null,
      null,
      null,
    ]);
    expect(decisionLabel({ type: "reset" }, HARVEST)).toBeNull();
    expect(decisionLabel({ type: "explain" }, HARVEST)).toBeNull();
    expect(decisionLabel({ type: "compost", fieldId: "B", units: 1 }, HARVEST)).toBe("Compost for B: 1 unit");
    expect(decisionLabel({ type: "predict", metric: "unknown", value: 5 }, HARVEST)).toBe("Prediction: unknown 5");
  });

  it("says what to do next for every rejection the engine can make", () => {
    const planning = mod.init(HARVEST);
    const running = transition(mod, HARVEST, planning, { type: "step" }).state;
    const codes = [
      transition(mod, HARVEST, planning, { type: "allocate", fieldId: "A", liters: 5000 }),
      transition(mod, HARVEST, planning, { type: "allocate", fieldId: "A", liters: -1 }),
      transition(mod, HARVEST, planning, { type: "allocate", fieldId: "Z", liters: 1 }),
      transition(mod, HARVEST, running, { type: "allocate", fieldId: "A", liters: 1 }),
      transition(mod, HARVEST, planning, { type: "dance" }),
    ].map((r) => (r.ok ? "accepted" : r.error.code));
    expect(codes).toEqual(["insufficient-resource", "bad-params", "unknown-target", "wrong-phase", "unknown-action"]);
    const every: RejectCode["code"][] = ["unknown-action", "bad-params", "wrong-phase", "out-of-bounds", "unknown-target", "insufficient-resource"];
    expect(Object.keys(en.crisis.rejected.next).sort()).toEqual([...every].sort());
  });

  it("splits the engine's explanation on the same prefix the engine writes", () => {
    const notes = mod.explain(equal, HARVEST).filter((l) => l.startsWith(en.crisis.outcome.modelNotePrefix));
    expect(notes.map((l) => l.slice(en.crisis.outcome.modelNotePrefix.length))).toEqual(HARVEST.simplifications);
  });

  it("uses the engine's status symbols", () => {
    const symbols = new Set(mod.entities(equal, HARVEST).concat(mod.entities(mod.init(HARVEST), HARVEST)).map((e) => e.statusText.split(" ")[0]));
    for (const s of symbols) expect(Object.values(SYMBOL)).toContain(s);
  });

  it("has words for every lab type, step kind and self-report choice in the content", () => {
    for (const i of content.interventions) {
      expect(en.intervention.kind[i.kind]).toBeTruthy();
      expect(en.intervention.kindLong[i.kind]).toBeTruthy();
      if (i.lab) expect(Object.keys(en.intervention.labs)).toContain(i.lab.type);
    }
  });

  it("describes every district the store can open, and each of its milestones", () => {
    const plans = districtPlans();
    expect(plans.length).toBeGreaterThan(0);
    for (const plan of plans) {
      // A district that can be opened has its own words for each state of recovery.
      const copy: { name: string; states?: Readonly<Record<string, string>> } = en.world.districts[plan.district];
      expect(Object.keys(copy.states ?? {}).sort(), plan.district).toEqual(["damaged", "restored", "stabilizing"]);
      for (const m of milestones(newSession("test"), plan.district)) expect(en.milestones[m.id].label).toBeTruthy();
    }
    expect(en.world.intro(plans.length, Object.keys(en.world.districts).length)).toBe("The city has 4 districts. 3 are built so far.");
    expect(en.landing.status(plans.length, 4)).toBe("Work in progress. 3 districts of 4 can be played. The rest is designed and not yet built.");
  });

  it("has a label and help for every access setting, and a label for each of its values", () => {
    const prefs = newSession("test").prefs;
    for (const [key, value] of Object.entries(prefs)) {
      const copy: { label: string; help: string; options?: Readonly<Record<string, string>> } = en.access.prefs[key as keyof typeof prefs];
      expect(copy.label, key).toBeTruthy();
      expect(copy.help, key).toBeTruthy();
      if (typeof value !== "boolean") expect(copy.options?.[String(value)], key).toBeTruthy();
    }
  });
});

describe("computed sentences", () => {
  it("lab results follow the lab's own arithmetic", () => {
    const labs = en.intervention.labs;
    expect(labs["ratio-blocks"].basin("Basin 1", 2, 4)).toBe("Basin 1 needs 2 and gets 4. It is full and 2 blocks spill over.");
    expect(labs["ratio-blocks"].basin("Basin 1", 2, 3)).toBe("Basin 1 needs 2 and gets 3. It is full and 1 block spills over.");
    expect(labs["ratio-blocks"].basin("Basin 3", 6, 4)).toBe("Basin 3 needs 6 and gets 4. It is 2 blocks short.");
    expect(labs["ratio-blocks"].basin("Basin 2", 4, 4)).toBe("Basin 2 needs 4 and gets 4. It is full and nothing spills.");
    expect(labs["ratio-blocks"].summary(0, 0)).toBe("Every basin is full and nothing spills.");
    expect(labs["ratio-blocks"].summary(1, 2)).toBe("1 basin is short and 2 blocks spill over.");
    expect(labs["limiting-factor"].result(100, 50)).toBe("Water covers 100% of need and nutrients cover 50%. Growth reaches 50% of full growth, set by the nutrients.");
    expect(labs["limiting-factor"].result(40, 80)).toBe("Water covers 40% of need and nutrients cover 80%. Growth reaches 40% of full growth, set by the water.");
    expect(labs["limiting-factor"].result(150, 120)).toBe("Water and nutrients both cover 100% of need, so growth reaches 100% of full growth.");
    // The authored depletion lab: 1,000 L, 120 L out and 20 L in each day. Its correct option says 10 days.
    const lab = content.interventions.find((i) => i.id === "lab.depletion")!.lab!;
    const { stock, draw, inflow } = lab.params as { stock: number; draw: number; inflow: number };
    expect(labs.depletion.result(stock, draw, inflow)).toBe("Each day 120 L goes out and 20 L comes in, so the reservoir falls by 100 L a day. 1,000 L is gone after 10 days.");
    expect(lab.prediction.options.find((o) => o.id === lab.prediction.correct)!.label).toContain("10 days");
    expect(labs.depletion.result(1000, 20, 30)).toBe("Each day 20 L goes out and 30 L comes in. The reservoir does not fall, so it does not empty.");
    expect(labs.depletion.result(100, 101, 1)).toBe("Each day 101 L goes out and 1 L comes in, so the reservoir falls by 100 L a day. 100 L is gone after 1 day.");
  });

  it("the plan summary lines carry the numbers they are given", () => {
    expect(en.crisis.plan.waterSet("Terrace B", 300, 400, 1000)).toBe("Terrace B: water set to 300 L. Water left to allocate: 400 of 1,000 L.");
    expect(en.crisis.plan.compostSet("Terrace B", 1, 14, 15)).toBe("Terrace B: compost set to 1 unit. Compost left: 14 of 15 units.");
    expect(en.crisis.season.stepLine(3, 10, 300, 1000, 540)).toBe("Step 3 of 10. 300 of 1,000 L delivered. 540 kg grown so far.");
    expect(en.crisis.season.runHelp(1)).toBe("Runs the 1 step that is left.");
    expect(en.crisis.season.runHelp(7)).toBe("Runs the 7 steps that are left.");
    expect(en.crisis.outcome.headline(2, 3)).toBe("Season complete. 2 of 3 goals met.");
    expect(en.crisis.predict.recorded("Total harvest", "1,900 kg", "High")).toBe("Prediction recorded: Total harvest 1,900 kg, confidence high. You can change it until the season starts.");
    expect(en.loop.position(1, 7, "Crisis", "Plan")).toBe("Step 1 of 7: Crisis · Plan");
    expect(en.transfer.compareDialog.body(1)).toBe("1 question is not answered. It stays open. An answer given after this is recorded as assisted, because the worked answers are on the page.");
    expect(en.transfer.compareDialog.body(3)).toContain("3 questions are not answered. They stay open.");
    expect(en.review.skipped(null)).toBe("Skipped. I have nothing else to suggest.");
    expect(en.restored.title("Fields", "restored")).toBe("Fields is restored");
    expect(en.restored.title("Fields", "stabilizing")).toBe("Fields is not restored yet");
  });
});
