// Parity fixtures for the Python port in apps/api. This script runs the real engine and writes deterministic
// JSON into content/fixtures/parity. Every sequence is authored here or generated from a fixed seed:
// nothing in these files is data about a learner.
//   pnpm exec tsx scripts/export-parity.ts            write the files
//   pnpm exec tsx scripts/export-parity.ts --check    exit 1 when the files on disk are stale
// Math.log2 may differ in its last digit between versions of Node, so --check accepts a fraction that is equal
// within rounding. Integers, strings, hashes and the shape of the data must match exactly.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { Assessment, BktParams, ContentBundle, DiagnosticModel, Intervention, LearnerState, Observation, Scenario, Signal } from "@aftermath/contracts";
import { loadContent } from "../src/content/node-loader.js";
import {
  answerObservation,
  applyObservation,
  bktPosterior,
  bktUpdate,
  canonicalJson,
  checkAnswer,
  checkpoints,
  describeAction,
  diagnose,
  diffStates,
  emptyLearner,
  entropyBits,
  evaluateObjectives,
  expectedInfoGain,
  fixedBaseline,
  fnv1a64,
  fork,
  harvest,
  hashState,
  initialMastery,
  labObservation,
  learnerFromLog,
  masteryOf,
  mulberry32,
  outcomeDistribution,
  posteriorFor,
  predictCorrect,
  predictionSignal,
  priorOf,
  randInt,
  rankInterventions,
  replay,
  resolveVariants,
  rootBranch,
  runObservations,
  selfReportObservation,
  totalAllocated,
  totalCompost,
  transition,
  updatePosterior,
  validateContent,
  type Branch,
  type DomainEvent,
  type EvidenceContext,
  type HarvestState,
  type Posterior,
} from "../src/index.js";

const CONTENT_DIR = resolve(import.meta.dirname, "../../../content");
const OUT_DIR = join(CONTENT_DIR, "fixtures", "parity");
const GENERATOR = "packages/simulation/scripts/export-parity.ts";

const loaded = loadContent(CONTENT_DIR);
if (loaded.errors.length) throw new Error(`content is invalid:\n${loaded.errors.join("\n")}`);
const content = loaded.bundle;

function scenarioOf(id: string, c: ContentBundle = content): Scenario {
  const s = c.scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}`);
  return s;
}
function assessmentOf(id: string): Assessment {
  const a = content.assessments.find((x) => x.id === id);
  if (!a) throw new Error(`no assessment ${id}`);
  return a;
}
function interventionOf(id: string): Intervention {
  const i = content.interventions.find((x) => x.id === id);
  if (!i) throw new Error(`no intervention ${id}`);
  return i;
}
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const errorOf = (f: () => unknown): string => {
  try {
    f();
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("expected an error");
};

// ---------------------------------------------------------------- output

const WIDTH = 150;

/** One-line JSON with spaces. Refuses anything JSON cannot carry exactly. */
function inline(v: unknown): string {
  if (v === undefined) throw new Error("undefined in a fixture");
  if (typeof v === "number" && !Number.isFinite(v)) throw new Error("non-finite number in a fixture");
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return v.length ? `[${v.map(inline).join(", ")}]` : "[]";
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  return entries.length ? `{ ${entries.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ")} }` : "{}";
}

/** Readable JSON: a value stays on one line when it fits, otherwise one child per line. */
function pretty(v: unknown, indent = ""): string {
  const one = inline(v);
  if (v === null || typeof v !== "object" || indent.length + one.length <= WIDTH) return one;
  const inner = `${indent}  `;
  if (Array.isArray(v)) return `[\n${v.map((x) => inner + pretty(x, inner)).join(",\n")}\n${indent}]`;
  const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  return `{\n${entries.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pretty(x, inner)}`).join(",\n")}\n${indent}}`;
}

const files = new Map<string, string>();
/** Invisible and look-alike characters only occur inside strings, so they are written as escapes to keep the files readable. */
const HIDDEN = new Set([0xa0, 0x1680, 0x180e, 0x2028, 0x2029, 0x202f, 0x205f, 0x212a, 0x3000, 0xfeff, 0xffff]);
function emit(name: string, description: string, body: Record<string, unknown>): void {
  const text = pretty({ generatedBy: GENERATOR, description, ...body });
  const escaped = text.replace(/[^\x00-\x7e]/g, (c) => {
    const n = c.charCodeAt(0);
    return n <= 0x9f || (n >= 0x2000 && n <= 0x200f) || HIDDEN.has(n) ? `\\u${n.toString(16).padStart(4, "0")}` : c;
  });
  files.set(name, `${escaped}\n`);
}

// ---------------------------------------------------------------- patches (shared with the Python tests)

/** A path step: an object key, an array index, or the array item with this id. */
type Step = string | number | { id: string };
type PatchOp =
  | { op: "set"; path: Step[]; value: unknown }
  | { op: "delete"; path: Step[] }
  | { op: "push"; path: Step[]; value: unknown }
  | { op: "remove"; path: Step[]; value: unknown };

function locate(root: unknown, path: readonly Step[]): unknown {
  let node = root;
  for (const step of path) {
    node = typeof step === "object" ? (node as { id: string }[]).find((x) => x.id === step.id) : (node as Record<string | number, unknown>)[step];
    if (node === undefined) throw new Error(`patch path not found: ${JSON.stringify(path)}`);
  }
  return node;
}

/** Apply edits to a deep copy. "remove" drops every array item equal to a primitive value. */
function applyPatch<T>(root: T, ops: readonly PatchOp[]): T {
  const copy = structuredClone(root);
  for (const o of ops) {
    if (o.op === "push") (locate(copy, o.path) as unknown[]).push(structuredClone(o.value));
    else if (o.op === "remove") {
      const list = locate(copy, o.path) as unknown[];
      list.splice(0, list.length, ...list.filter((x) => x !== o.value));
    } else {
      const parent = locate(copy, o.path.slice(0, -1));
      const last = o.path[o.path.length - 1];
      if (last === undefined) throw new Error("empty patch path");
      if (typeof last === "object") {
        const list = parent as { id: string }[];
        const at = list.findIndex((x) => x.id === last.id);
        if (at < 0) throw new Error(`patch path not found: ${JSON.stringify(o.path)}`);
        if (o.op === "delete") list.splice(at, 1);
        else list[at] = structuredClone(o.value) as { id: string };
      } else if (o.op === "set") (parent as Record<string | number, unknown>)[last] = structuredClone(o.value);
      else if (Array.isArray(parent)) parent.splice(Number(last), 1);
      else delete (parent as Record<string, unknown>)[last];
    }
  }
  return copy;
}

// ---------------------------------------------------------------- canonical JSON, hashing, random numbers

function canonicalFile(): void {
  const values: [string, unknown][] = [
    ["null", null],
    ["true", true],
    ["false", false],
    ["zero", 0],
    ["negative integer", -17],
    ["largest safe integer", Number.MAX_SAFE_INTEGER],
    ["smallest safe integer", Number.MIN_SAFE_INTEGER],
    ["empty string", ""],
    ["plain string", "Terrace A"],
    ["quotes and backslash", 'say "hi" \\ there'],
    ["control characters", "tab\tnewline\ncr\rbs\bff\fnul\u0000esc\u001bdel\u007f"],
    ["non-ASCII text", "é ü ₹ 水 ●◆▲○ “quoted”"],
    ["characters outside the basic plane", "😀 𝒳"],
    ["line and paragraph separators", "a\u2028b\u2029c"],
    ["lone surrogates", "x\ud800y\udc00z"],
    ["empty array", []],
    ["empty object", {}],
    ["nested empties", { a: [], b: {}, c: [[], {}] }],
    ["key order", { b: 1, a: [true, null, "x"], C: 2, _: 3, "10": 4, "9": 5, "": 6 }],
    ["key order by UTF-16 code unit", { "\uffff": 1, "😀": 2, z: 3, é: 4 }],
    ["keys that need escapes", { 'q"k': 1, "new\nline": 2, "back\\slash": 3 }],
    ["deep nesting", { a: { b: { c: { d: [1, { e: [2, [3, [4]]] }] } } } }],
    ["mixed array", [0, -1, "0", false, null, [1, 2], { k: "v" }]],
    ["harvest initial state", harvest.init(scenarioOf("harvest"))],
  ];
  const rejected: [string, unknown][] = [
    ["one half", 0.5],
    ["negative fraction", -1.5],
    ["two to the power 53", 2 ** 53],
    ["1e21", 1e21],
    ["smallest positive number", 5e-324],
    ["fraction inside a structure", { x: [1, 2.25] }],
  ];
  const texts = ["", "a", "foobar", "é", "水", "😀", "The same plan always gives the same hash.", canonicalJson(harvest.init(scenarioOf("harvest-retry")))];
  const seeds = [0, 1, 42, 1729, 2718, 123456789, 2 ** 31, 4294967295, 4294967296 + 5, -1];
  const ranges: [number, number][] = [
    [0, 1000],
    [3, 9],
    [-5, 5],
    [0, 0],
    [1, 2],
  ];
  emit("canonical.json", "Canonical JSON strings, FNV-1a 64-bit hashes and mulberry32 outputs.", {
    canonical: values.map(([name, value]) => ({ name, value, canonical: canonicalJson(value), hash: hashState(value) })),
    rejected: rejected.map(([name, value]) => ({ name, value, error: errorOf(() => canonicalJson(value)) })),
    fnv1a64: texts.map((text) => ({ text, hash: fnv1a64(text) })),
    mulberry32: seeds.map((seed) => {
      const next = mulberry32(seed);
      const floats = Array.from({ length: 8 }, () => next());
      return { seed, uint32: floats.map((x) => x * 4294967296), floats };
    }),
    randInt: ranges.map(([lo, hi]) => {
      const next = mulberry32(1729);
      return { seed: 1729, lo, hi, values: Array.from({ length: 24 }, () => randInt(next, lo, hi)) };
    }),
  });
}

/** JavaScript built-ins the engine relies on, pinned so the port can reproduce them exactly. */
function jsSemanticsFile(): void {
  const toString: unknown[] = [
    null, true, false, 0, 7, -7, 1.5, -0.25, 0.1, 100, 1e21, 1e-7, 1.5e-7, 0.000001, 123456789012345680000, 1e300, 5e-324, 2 ** 53,
    0.30000000000000004, 1234.5678, 1e20, 123456.789e3, "", "x", [], [1, 2], [null], [1, [2, [3, null]], "a", true], {}, { a: 1 }, [{}], ["a", {}], [[]], [[], []],
  ];
  const toNumber: unknown[] = [
    null, true, false, 0, 12, 1.5, "", " ", "150", " 150 ", "\t\n150\r", "1e2", "1E2", "1e+2", "1.5e-3", ".5", "5.", "+7", "-7", "- 7", "--7", "0x10", "0X1f", "-0x10",
    "0b101", "0B2", "0o17", "0O8", "Infinity", "-Infinity", "+Infinity", "infinity", "inf", "nan", "NaN", "1_000", "1,5", "150 L", "१५०", "１５０",
    "\u00a0150\ufeff", "\u2028150\u2029", "\u0085150", "\u180e150", "1e", "e5", ".", "+", "-", "0x", "00012", "-0", "1e400", "-1e400", "1e-400", "0.1", "9007199254740993",
    "1 2", "12abc", "0x1g", "1.2.3", [], [5], ["5"], [1, 2], [[7]], [null], [[]], ["0x10"], {}, [{}], { valueOf: 1 },
  ];
  const fixed = [1, 0.999999, 1.05, 0.0078125, 1.0078125, -0.0078125, 0.30000000000000004, 0.5, 2 / 3, 1e-7, 0.0000005, 1.9999995, 0.9999995, 123.4567895, 0, 0.95, 1.0000001];
  const rounds = [0, 0.4, 0.5, 0.6, 1.5, 2.5, -0.4, -0.5, -0.6, -1.5, -2.5, 54.99999999999999, 55.00000000000001, 0.49999999999999994, 100.5, 79.5, 80, 33.333333333333336];
  const sorted = ["b", "a", "B", "_", "é", "😀", "\uffff", "10", "9", "", "a\u0000", "aa", "Z", "z", "field:B:yield", "field:A:yield", "totalYield", "runoff"];
  const keys = ["b", "10", "a", "9", "01", "4294967294", "4294967295", "-1", "1.5", "0", "", "1e3", " 1"];
  emit("js-semantics.json", "JavaScript built-ins the engine relies on: String(), Number(), toFixed(6), Math.round, default sort order and object key order.", {
    toString: toString.map((value) => ({ value, string: String(value) })),
    toNumber: toNumber.map((value) => ({ value, string: String(Number(value)) })),
    toFixed6: fixed.map((value) => ({ value, string: value.toFixed(6) })),
    round: rounds.map((value) => ({ value, rounded: Math.round(value) + 0 })),
    sort: { input: sorted, sorted: [...sorted].sort() },
    keyOrder: { inserted: keys, enumerated: Object.keys(Object.fromEntries(keys.map((k) => [k, 1]))) },
  });
}

// ---------------------------------------------------------------- engine

interface StepRecord {
  ok: boolean;
  code?: string;
  message?: string;
  hash: string;
  events?: number;
  eventsHash?: string;
}

function play(s: Scenario, actions: readonly unknown[]): { state: HarvestState; steps: StepRecord[]; committed: string[][]; events: DomainEvent[][] } {
  let state = harvest.init(s);
  const committed: string[][] = [];
  const events: DomainEvent[][] = [];
  const steps = actions.map((action): StepRecord => {
    const r = transition(harvest, s, state, action);
    state = r.state;
    if (!r.ok) {
      events.push([]);
      return { ok: false, code: r.error.code, message: r.error.message, hash: hashState(state) };
    }
    events.push(r.events);
    for (const e of r.events) if (e.type === "plan-committed") committed.push(e.data.signals as string[]);
    return { ok: true, hash: hashState(state), events: r.events.length, eventsHash: hashState(r.events) };
  });
  return { state, steps, committed, events };
}

function describeState(s: Scenario, state: HarvestState, withText = true): Record<string, unknown> {
  const explanation = harvest.explain(state, s);
  return {
    hash: hashState(state),
    status: state.status,
    tick: state.tick,
    paused: state.paused,
    metrics: harvest.metrics(state),
    objectives: evaluateObjectives(harvest, s, state).map((o) => ({ id: o.id, actual: o.actual, met: o.met })),
    signals: harvest.signals(state, s),
    predictionSignal: predictionSignal(s, state),
    ...(withText ? { explanation } : {}),
    explanationHash: hashState(explanation),
    invariants: harvest.invariants(state, s),
    entitiesHash: hashState(harvest.entities(state, s)),
  };
}

function engineCase(s: Scenario, name: string, actions: unknown[], withState: boolean): Record<string, unknown> {
  const r = play(s, actions);
  return { name, actions, steps: r.steps, final: { ...describeState(s, r.state, withState), committedSignals: r.committed, ...(withState ? { state: r.state } : {}) } };
}

interface Kit {
  ids: [string, string, string];
  short: string;
  volume: number;
  compostUnits: number;
  ticks: number;
  byNeed: number[];
  equal: number[];
  demand: number[];
  water: (xs: readonly number[]) => unknown[];
  compost: (fieldId: unknown, units: unknown) => unknown;
  predict: (metric: unknown, value: unknown, confidence?: unknown) => unknown;
  sound: unknown[];
}

const RUN = { type: "run" };
const STEP = { type: "step" };
const PAUSE = { type: "pause" };
const RESET = { type: "reset" };
const CLEAR = { type: "clear" };
const steps = (n: number): unknown[] => Array.from({ length: n }, () => STEP);
const inspect = (target: unknown): unknown => ({ type: "inspect", target });
const explain = (topic: unknown): unknown => ({ type: "explain", topic });

function kitFor(s: Scenario): Kit {
  const init = harvest.init(s);
  const ids = init.fields.map((f) => f.id) as [string, string, string];
  const demand = init.fields.map((f) => f.waterDemand);
  const volume = init.reservoir.volume;
  const usable = Math.min(volume, sum(demand));
  const third = Math.floor(volume / 3);
  const water = (xs: readonly number[]): unknown[] => ids.map((fieldId, i) => ({ type: "allocate", fieldId, liters: xs[i] ?? 0 }));
  const compost = (fieldId: unknown, units: unknown): unknown => ({ type: "compost", fieldId, units });
  const short = init.fields.find((f) => f.nutrientBase < f.nutrientNeed)?.id ?? ids[1];
  const byNeed = demand.map((d) => Math.floor((d * usable) / sum(demand)));
  return {
    ids,
    short,
    volume,
    compostUnits: init.compost.initial,
    ticks: init.maxTicks,
    byNeed,
    equal: [third, third, volume - 2 * third],
    demand,
    water,
    compost,
    predict: (metric, value, confidence) => (confidence === undefined ? { type: "predict", metric, value } : { type: "predict", metric, value, confidence }),
    sound: [...water(byNeed), compost(short, init.compost.initial)],
  };
}

function handCases(s: Scenario): [string, unknown[]][] {
  const k = kitFor(s);
  const [a, b, c] = k.ids;
  const { water, compost, predict, volume: V, compostUnits: K } = k;
  const [n0, n1, n2] = k.byNeed as [number, number, number];
  const [d0, d1] = k.demand as [number, number, number];
  const third = Math.floor(V / 3);
  const yieldTarget = `field:${k.short}:yield`;
  const actual = (plan: unknown[], metric: string): number => harvest.metrics(play(s, [...plan, RUN]).state)[metric] ?? 0;
  const tolerance = (metric: string, value: number): number => {
    const t = s.predictionTargets.find((x) => x.metric === metric);
    if (!t) throw new Error(`no prediction target ${metric}`);
    return Math.floor(Math.max(t.absTolerance * 100, Math.abs(value) * t.tolerancePct) / 100);
  };
  const needPlan = water(k.byNeed);
  const equalPlan = water(k.equal);
  const y = actual(needPlan, "totalYield");
  const yTol = tolerance("totalYield", y);
  const r = actual(equalPlan, "runoff");
  const rTol = tolerance("runoff", r);
  const edge = (plan: unknown[], metric: string, value: number): unknown[] => [...plan, predict(metric, value), RUN];

  return [
    ["no actions", []],
    ["equal shares, run", [...equalPlan, RUN]],
    ["shares by need, no compost, run", [...needPlan, RUN]],
    ["shares by need, all compost on the short field, run", [...k.sound, RUN]],
    ["shares by need, a third of the compost on the short field, run", [...needPlan, compost(k.short, Math.floor(K / 3)), RUN]],
    ["extra water on the short field", [...water([n0 - 100, n1 + 100, n2]), RUN]],
    ["one tick at a time", [...water([150, 350, V - 500]), compost(k.short, 7), ...steps(k.ticks)]],
    ["the same plan in one run", [...water([150, 350, V - 500]), compost(k.short, 7), RUN]],
    ["step, pause twice, step resumes, run", [...equalPlan, STEP, STEP, STEP, PAUSE, PAUSE, STEP, RUN]],
    ["left paused part of the way through", [...k.sound, predict("totalYield", 1700, "medium"), STEP, STEP, STEP, PAUSE]],
    ["left running with runoff", [...water([d0 + 90, d1, 0]), STEP, STEP, STEP, STEP, inspect(a)]],
    ["reset in the middle of a season, new plan, run", [...equalPlan, predict("totalYield", 1234, "low"), STEP, STEP, RESET, ...k.sound, RUN]],
    ["reset after the season, back in planning", [...equalPlan, RUN, RESET, ...needPlan]],
    ["two seasons in one line", [...equalPlan, predict("totalYield", 2000), RUN, RESET, ...k.sound, predict("totalYield", y, "high"), RUN]],
    ["compost then clear returns the compost to the store", [compost(k.short, 5), CLEAR]],
    ["water and compost on two fields, then clear, is the starting state again", [...equalPlan, compost(a, 5), compost(k.short, K - 5), CLEAR]],
    ["compost, clear, compost again", [compost(k.short, 5), compost(a, 3), CLEAR, compost(c, 2)]],
    ["clear water and compost, then run", [...equalPlan, compost(k.short, 4), CLEAR, RUN]],
    ["run with no plan", [RUN]],
    [
      "predictions: every target, confidence levels, overwrite, run",
      [...k.sound, predict("totalYield", 1500, "low"), predict("runoff", 0, "high"), predict(yieldTarget, 600), predict("totalYield", 2000, "medium"), predict("runoff", 0, null), RUN],
    ],
    ["prediction at the lower tolerance edge", edge(needPlan, "totalYield", y - yTol)],
    ["prediction just under the tolerance", edge(needPlan, "totalYield", y - yTol - 1)],
    ["prediction at the upper tolerance edge", edge(needPlan, "totalYield", y + yTol)],
    ["prediction just over the tolerance", edge(needPlan, "totalYield", y + yTol + 1)],
    ["runoff prediction at the absolute tolerance edge", edge(equalPlan, "runoff", r + rTol)],
    ["runoff prediction just over the absolute tolerance", edge(equalPlan, "runoff", r + rTol + 1)],
    ["secondary prediction only: no prediction signal", [...needPlan, predict(yieldTarget, 300), RUN]],
    [
      "predictions refused",
      [
        predict("nonsense", 1), predict("nonsense", 1.5), predict("totalYield", 1.5), predict("totalYield", "1800"), predict("totalYield", null), { type: "predict", metric: "totalYield" },
        predict("totalYield", true), predict("totalYield", 1_000_000_001), predict("totalYield", -1_000_000_001), predict("totalYield", 1e21), predict("totalYield", [5]),
        predict("totalYield", 5, "certain"), predict("totalYield", 5, 3), predict("totalYield", 5, ""), predict("totalYield", 5, ["low"]), predict(7, 5), predict(null, 5),
        predict(["totalYield"], 5), predict({}, 5), { type: "predict", value: 5 },
      ],
    ],
    ["prediction limits accepted", [predict("totalYield", 1_000_000_000), predict("runoff", -1_000_000_000, "high"), predict("totalYield", 0, null), RUN]],
    [
      "allocations refused",
      [
        { type: "allocate", fieldId: a, liters: -1 }, { type: "allocate", fieldId: a, liters: 10.5 }, { type: "allocate", fieldId: a, liters: "100" }, { type: "allocate", fieldId: a, liters: null },
        { type: "allocate", fieldId: a }, { type: "allocate", fieldId: a, liters: true }, { type: "allocate", fieldId: a, liters: [5] }, { type: "allocate", fieldId: a, liters: 2 ** 53 },
        { type: "allocate", fieldId: a, liters: Number.MAX_SAFE_INTEGER }, { type: "allocate", fieldId: a, liters: V + 1 }, { type: "allocate", fieldId: "Z", liters: 10 },
        { type: "allocate", liters: 10 }, { type: "allocate", fieldId: 5, liters: 10 }, { type: "allocate", fieldId: null, liters: 10 }, { type: "allocate", fieldId: [a], liters: 10 },
        { type: "allocate", fieldId: {}, liters: 10 }, { type: "allocate", fieldId: true, liters: 10 }, { type: "allocate", fieldId: "Z", liters: -1 }, { type: "allocate" },
      ],
    ],
    [
      "allocations at the limit",
      [
        { type: "allocate", fieldId: a, liters: 0 }, { type: "allocate", fieldId: a, liters: V }, { type: "allocate", fieldId: a, liters: V }, { type: "allocate", fieldId: b, liters: 1 },
        { type: "allocate", fieldId: b, liters: 0 }, { type: "allocate", fieldId: a, liters: V - 1 }, { type: "allocate", fieldId: b, liters: 1 }, { type: "allocate", fieldId: c, liters: 1 },
      ],
    ],
    [
      "compost refused and reassigned",
      [
        compost(k.short, K + 1), compost(k.short, -1), compost(k.short, 1.5), compost(k.short, "3"), { type: "compost", fieldId: k.short }, compost("Z", 1), compost(null, 1),
        compost(k.short, K), compost(a, 1), compost(k.short, 0), compost(a, K), compost(a, K), compost(c, 0), compost(k.short, 1),
      ],
    ],
    [
      "inspect in every phase",
      [
        inspect("reservoir"), inspect("compost"), inspect(a), inspect(b), inspect(c), inspect(a), inspect("nowhere"), { type: "inspect" }, inspect(5), inspect(null), inspect([a]), inspect({}),
        ...equalPlan, compost(k.short, 2), inspect(a), inspect(b), inspect("compost"), STEP, inspect(a), inspect(b), inspect("reservoir"), ...steps(4), inspect("reservoir"), RUN, inspect(a),
        inspect(b), inspect(c), inspect("reservoir"), inspect("compost"),
      ],
    ],
    ["explain", [{ type: "explain" }, explain(b), explain("Z"), explain(""), explain(7), explain(null), explain([b]), ...equalPlan, { type: "explain" }, explain(a), STEP, explain(b), RUN, { type: "explain" }]],
    [
      "malformed actions",
      [null, "run", 42, true, [], ["run"], {}, { type: 5 }, { type: null }, { type: "" }, { type: "teleport" }, { type: "constructor" }, { type: "RUN" }, { type: " run" }, { type: ["run"] }, { type: {} }, { type: "run", extra: 1 }],
    ],
    [
      "the plan is locked once the season starts",
      [
        ...needPlan, STEP, { type: "allocate", fieldId: a, liters: 1 }, compost(k.short, 1), CLEAR, predict("totalYield", 1), { type: "allocate", fieldId: "Z", liters: 1 }, PAUSE, RUN, RUN, STEP, PAUSE,
        { type: "allocate", fieldId: a, liters: 1 }, CLEAR, inspect(a), { type: "explain" }, RESET, { type: "allocate", fieldId: a, liters: 1 }, PAUSE,
      ],
    ],
    ["runoff starts part of the way through", [{ type: "allocate", fieldId: a, liters: d0 * 2 }, { type: "allocate", fieldId: b, liters: d1 + 7 }, ...steps(k.ticks)]],
    ["whole litres: small and awkward amounts", [...water([1, 7, 9]), ...steps(k.ticks)]],
    ["the whole reservoir on one field", [...water([V, 0, 0]), RUN]],
    ["over demand on one field", [...water([d0, d1 + 150, V - d0 - d1 - 150]), RUN]],
    ["half of every demand", [...water(k.demand.map((d) => Math.floor(d / 2))), RUN]],
    ["close to need but short on one field", [...water([n0 - 20, n1 - 10, n2 - 70]), RUN]],
    ["the same small amount everywhere", [...water([100, 100, 100]), RUN]],
    ["equal within five litres", [...water([100, 100, 106]), RUN]],
    ["equal outside five litres", [...water([100, 100, 116]), RUN]],
    ["equal at the three percent edge", [...water([third - 9, third, third + 9]), RUN]],
    ["equal just outside the three percent edge", [...water([third - 10, third, third + 10]), RUN]],
    ["by need at the five percent edge", [...water([n0 - 10, n1, n2]), RUN]],
    ["by need just outside the five percent edge", [...water([n0 - 11, n1, n2]), RUN]],
    ["compost spread across every field", [...needPlan, compost(a, Math.floor(K / 3)), compost(b, Math.floor(K / 3)), compost(c, Math.floor(K / 3)), RUN]],
    ["compost on a field that does not need it", [...needPlan, compost(c, 9), RUN]],
    ["compost: eight tenths on the short field", [...needPlan, compost(k.short, 8), compost(a, 2), RUN]],
    ["compost: seven tenths on the short field", [...needPlan, compost(k.short, 7), compost(a, 3), RUN]],
    [
      "extra and oddly typed parameters on accepted actions",
      [
        { type: "allocate", fieldId: a, liters: 5, note: null, flag: true, ratio: 1.5, big: 1e21, small: 1e-7, list: [1, [2, null], "x"], obj: { k: 1 }, "10": "ten", "2": "two", "": "empty" },
        { type: "compost", fieldId: k.short, units: 1, why: "é 水 😀" },
        { type: "predict", metric: "totalYield", value: 9, confidence: "low", liters: 3 },
        { type: "inspect", target: a, target2: b },
        { type: "run", fieldId: "Z" },
      ],
    ],
  ];
}

/** A sequence of mostly sensible actions with some refused ones, drawn from a seeded generator. */
function seededActions(s: Scenario, rand: () => number): unknown[] {
  const actions: unknown[] = [];
  let state = harvest.init(s);
  const metrics = s.predictionTargets.map((t) => t.metric);
  const pick = <T>(xs: readonly T[]): T => xs[randInt(rand, 0, xs.length - 1)] as T;
  const push = (action: unknown): void => {
    actions.push(action);
    state = transition(harvest, s, state, action).state;
  };
  const junk: unknown[] = [null, "run", 7, [], {}, { type: 3 }, { type: "teleport" }, { type: "allocate" }, { type: "compost", fieldId: "A" }, { type: "predict", metric: "totalYield" }, { type: "inspect" }];
  const targets = ["reservoir", "compost", ...state.fields.map((f) => f.id), "nowhere"];
  const wanted = randInt(rand, 5, 22);
  while (actions.length < wanted) {
    const roll = rand();
    if (roll < 0.04) push(pick(junk));
    else if (roll < 0.1) push(inspect(pick(targets)));
    else if (roll < 0.14) push(rand() < 0.5 ? { type: "explain" } : explain(pick(targets)));
    else if (state.status === "planning") {
      if (roll < 0.5) {
        const f = pick(state.fields);
        const left = state.reservoir.volume - (totalAllocated(state) - f.waterAllocated);
        const style = rand();
        const liters =
          style < 0.3 ? randInt(rand, 0, left)
          : style < 0.55 ? Math.min(left, f.waterDemand)
          : style < 0.7 ? Math.max(0, Math.min(left, Math.floor(state.reservoir.volume / state.fields.length) + randInt(rand, -4, 4)))
          : style < 0.88 ? Math.min(left, f.waterDemand + randInt(rand, 1, 200))
          : left + randInt(rand, 1, 60);
        push({ type: "allocate", fieldId: f.id, liters });
      } else if (roll < 0.66) {
        const f = pick(state.fields);
        const left = state.compost.initial - (totalCompost(state) - f.compostAllocated);
        push({ type: "compost", fieldId: f.id, units: rand() < 0.85 ? randInt(rand, 0, left) : left + randInt(rand, 1, 5) });
      } else if (roll < 0.78) {
        const metric = rand() < 0.9 ? pick(metrics) : "happiness";
        const value = rand() < 0.9 ? randInt(rand, 0, 2200) : rand() < 0.5 ? 1.5 : -3;
        push(rand() < 0.5 ? { type: "predict", metric, value } : { type: "predict", metric, value, confidence: pick(["low", "medium", "high", "sure"]) });
      } else if (roll < 0.81) push(CLEAR);
      else if (roll < 0.9) push(STEP);
      else if (roll < 0.96) push(RUN);
      else if (roll < 0.98) push(PAUSE);
      else push(RESET);
    } else if (state.status === "running") {
      if (roll < 0.55) push(STEP);
      else if (roll < 0.72) push(RUN);
      else if (roll < 0.82) push(PAUSE);
      else if (roll < 0.9) push(pick([{ type: "allocate", fieldId: "A", liters: 1 }, { type: "compost", fieldId: "B", units: 1 }, CLEAR, { type: "predict", metric: "totalYield", value: 1 }]));
      else push(RESET);
    } else if (roll < 0.5) push(RESET);
    else push(pick([RUN, STEP, PAUSE, CLEAR, { type: "allocate", fieldId: "C", liters: 2 }]));
  }
  if (state.status !== "complete" && rand() < 0.6) push(RUN);
  return actions;
}

function engineFile(scenarioId: string, seededCount: number): void {
  const s = scenarioOf(scenarioId);
  const k = kitFor(s);
  const init = harvest.init(s);
  const hand = handCases(s);
  const named = (name: string): unknown[] => {
    const found = hand.find(([n]) => n === name);
    if (!found) throw new Error(`no case ${name}`);
    return found[1];
  };
  const rand = mulberry32(s.seed);
  const seeded = Array.from({ length: seededCount }, (_, i) => engineCase(s, `seeded ${String(i + 1).padStart(2, "0")}`, seededActions(s, rand), false));

  const equalRun = named("equal shares, run");
  const soundRun = named("shares by need, all compost on the short field, run");
  const twoSeasons = named("two seasons in one line");
  const odd = named("extra and oddly typed parameters on accepted actions");
  const stateOf = (actions: readonly unknown[]): HarvestState => replay(harvest, s, actions).state;

  const replayOf = (name: string, actions: unknown[]): Record<string, unknown> => {
    const r = replay(harvest, s, actions);
    return { name, actions, rejected: r.rejected, hashes: r.hashes, events: r.events.length, eventsHash: hashState(r.events), finalHash: hashState(r.state) };
  };

  const main: Branch = { ...rootBranch(), actions: equalRun };
  const forkOf = (name: string, parent: Branch, atIndex: number, id: string, label: string, extra: unknown[]): Record<string, unknown> => {
    const branch = fork(parent, atIndex, id, label);
    const inherited = [...branch.actions];
    branch.actions.push(...extra);
    return {
      name, parent: { id: parent.id, actions: parent.actions }, atIndex, id, label, extra,
      branch: { ...branch, actions: undefined }, inherited: inherited.length,
      hashAtFork: hashState(stateOf(inherited)), hash: hashState(stateOf(branch.actions)), parentHash: hashState(stateOf(parent.actions)),
    };
  };
  const whatIf: Branch = { ...fork(main, 0, "echo-1", "By need instead"), actions: soundRun };

  emit(`engine-${scenarioId}.json`, `Engine behaviour for the ${scenarioId} scenario: every action's result and state hash, then the final metrics, objectives, signals and explanation.`, {
    scenarioId,
    scenarioVersion: s.version,
    seed: s.seed,
    initial: { ...describeState(s, init), state: init, entities: harvest.entities(init, s) },
    cases: [...hand.map(([name, actions]) => engineCase(s, name, actions, true)), ...seeded],
    events: [
      "equal shares, run",
      "predictions: every target, confidence levels, overwrite, run",
      "runoff starts part of the way through",
      "inspect in every phase",
      "explain",
    ].map((name) => ({ name, events: play(s, named(name)).events })),
    entities: (
      [
        ["a plan before the season", equalRun.slice(0, 3)],
        ["part of the way through", [...soundRun.slice(0, -1), STEP, STEP, STEP]],
        ["after the season", soundRun],
        ["after the season, with runoff", named("over demand on one field")],
      ] as [string, unknown[]][]
    ).map(([name, actions]) => ({ name, actions, entities: harvest.entities(stateOf(actions), s) })),
    describeAction: [...odd, RUN, { type: "explain", topic: null }, { type: "allocate", liters: 5, fieldId: k.ids[0] }].map((action) => ({ action, label: describeAction(action) })),
    replays: [
      replayOf("clean log", equalRun),
      replayOf("refused actions are skipped", [{ type: "allocate", fieldId: k.ids[0], liters: 99999 }, ...equalRun, RUN, null, { type: "teleport" }]),
      replayOf("two seasons in one line", twoSeasons),
      replayOf("empty log", []),
    ],
    branches: {
      root: rootBranch(),
      namedRoot: rootBranch("line-2"),
      forks: [
        forkOf("fork at the start with a different plan", main, 0, "echo-1", "By need instead", soundRun),
        forkOf("fork after the water plan, same ending", main, 3, "echo-2", "Same plan", equalRun.slice(3)),
        forkOf("fork after the water plan, add compost", main, 3, "echo-3", "With compost", [k.compost(k.short, k.compostUnits), RUN]),
        forkOf("fork at the end", main, equalRun.length, "echo-4", "Nothing more", []),
        forkOf("fork of a fork", whatIf, 2, "echo-5", "Second thoughts", [RUN]),
      ],
      refused: [-1, equalRun.length + 1, 1.5].map((atIndex) => ({ parentActions: equalRun.length, atIndex, error: errorOf(() => fork(main, atIndex, "x", "bad")) })),
    },
    checkpoints: [equalRun, twoSeasons, named("inspect in every phase"), named("compost, clear, compost again"), named("the plan is locked once the season starts"), odd, []].map((actions) => ({
      actions,
      checkpoints: checkpoints(harvest, s, actions),
    })),
    diffs: (
      [
        ["equal shares against shares by need with compost", equalRun, soundRun],
        ["the same line twice", equalRun, equalRun],
        ["planning against complete", equalRun.slice(0, 3), equalRun],
        ["planning against running", equalRun.slice(0, 3), [...equalRun.slice(0, 3), STEP, STEP]],
        ["start against a compost plan", [], [k.compost(k.short, 4)]],
      ] as [string, unknown[], unknown[]][]
    ).map(([name, a, b]) => ({ name, a, b, diff: diffStates(harvest, s, stateOf(a), stateOf(b)) })),
  });
}

// ---------------------------------------------------------------- evidence

const HARVEST = scenarioOf("harvest");
const RETRY = scenarioOf("harvest-retry");
const lines: Record<string, { scenarioId: string; actions: unknown[] }> = (() => {
  const h = kitFor(HARVEST);
  const r = kitFor(RETRY);
  const every = (k: Kit): unknown[] => [k.predict("totalYield", 1800, "medium"), k.predict(`field:${k.short}:yield`, 300), k.predict("runoff", 0, "high")];
  return {
    "equal shares, compost on the short field, high prediction": { scenarioId: "harvest", actions: [...h.water(h.equal), h.compost(h.short, h.compostUnits), h.predict("totalYield", 2000), RUN] },
    "sound plan, accurate prediction": { scenarioId: "harvest", actions: [...h.sound, h.predict("totalYield", 2000), RUN] },
    "ambiguous plan, no prediction": { scenarioId: "harvest", actions: [...h.water([150, 300, 500]), RUN] },
    "over demand, no compost, every prediction": { scenarioId: "harvest", actions: [...h.water([200, 500, 300]), ...every(h), RUN] },
    "equal shares, compost spread, low prediction": { scenarioId: "harvest", actions: [...h.water(h.equal), h.compost("A", 5), h.compost("B", 5), h.compost("C", 5), h.predict("totalYield", 900), RUN] },
    "little water, secondary prediction only": { scenarioId: "harvest", actions: [...h.water([20, 30, 50]), h.predict("runoff", 0), RUN] },
    "plan made but not run": { scenarioId: "harvest", actions: [...h.water(h.equal), h.predict("totalYield", 2000)] },
    "season started but not finished": { scenarioId: "harvest", actions: [...h.water(h.equal), h.predict("totalYield", 2000), STEP, STEP] },
    "second season after a reset": { scenarioId: "harvest", actions: [...h.water(h.equal), RUN, RESET, ...h.sound, h.predict("totalYield", 2000), RUN] },
    "retry: sound plan": { scenarioId: "harvest-retry", actions: [...r.sound, r.predict("totalYield", 1600), RUN] },
    "retry: starve one field": { scenarioId: "harvest-retry", actions: [...r.water([200, 100, 500]), r.compost(r.short, r.compostUnits), r.predict("totalYield", 1200), RUN] },
    "retry: equal shares, no compost": { scenarioId: "harvest-retry", actions: [...r.water(r.equal), RUN] },
  };
})();
function finished(name: string): { scenario: Scenario; state: HarvestState } {
  const line = lines[name];
  if (!line) throw new Error(`no line ${name}`);
  const scenario = scenarioOf(line.scenarioId);
  return { scenario, state: replay(harvest, scenario, line.actions).state };
}
const runObs = (name: string, attemptId: string, ctx: EvidenceContext): Observation[] => {
  const { scenario, state } = finished(name);
  return runObservations(content, scenario, state, attemptId, ctx);
};

const COMMON_ANSWERS: unknown[] = [
  null, true, false, 0, 1, -1, 1.5, "", " ", "abc", "0", "1e2", "Infinity", "NaN", [], [null], [0], {}, { answer: 1 }, [[]], "cap", "min", "B", "correct", "incorrect", "constructor",
];
function answersFor(a: Assessment): unknown[] {
  const v = a.answerValidator;
  if (v.type === "numeric") {
    const t = v.target;
    const e = v.tolerance;
    return [
      t, t - e, t + e, t - e - 1, t + e + 1, t + e + 0.001, t - e - 0.001, t + 0.5, String(t), ` ${t} `, `\t${t}\n`, `${t}.0`, `+${t}`, `${t}e0`, `0x${t.toString(16)}`, `0b${t.toString(2)}`,
      `${t} ${v.unit}`, `${t},0`, `${t}_`, [t], [String(t)], { value: t }, String(t + e), String(t + e + 1),
    ];
  }
  if (v.type === "choice") {
    const ids = v.options.map((o) => o.id);
    return [...ids, ` ${v.correct}`, `${v.correct} `, v.correct.toUpperCase(), v.correct.toLowerCase(), 0, 1, [v.correct], { id: v.correct }, ids.join(",")];
  }
  const t = v.target;
  const e = v.tolerance;
  const [first = 0, ...rest] = t;
  return [
    t, t.map((x) => x + e), t.map((x) => x - e), [first + e, ...rest], [first - e, ...rest], [first + e + 1, ...rest], [first - e - 1, ...rest.map((x) => x + e)], t.map(String), t.map((x) => ` ${x} `),
    [null, ...rest], [true, ...rest], ["", ...rest], [[first], ...rest], [{}, ...rest], [`0x${first.toString(16)}`, ...rest], t.slice(0, -1), [...t, 0], [...t].reverse(), t.join(","), t.map(() => 0),
    t.map((x) => x + 0.5), { 0: first }, [first, ...rest.map((x) => `${x}kW`)],
  ];
}

function evidenceFile(): void {
  const contexts: EvidenceContext[] = [{ seq: 0 }, { seq: 7, assisted: true }, { seq: 3, assisted: false }];
  const runs = Object.entries(lines).flatMap(([name, line]) =>
    contexts.map((ctx, i) => {
      const attemptId = `${line.scenarioId}#${i + 1}`;
      return { name, scenarioId: line.scenarioId, actions: line.actions, attemptId, ctx, observations: runObs(name, attemptId, ctx) };
    }),
  );
  const answerContexts: EvidenceContext[] = [{ seq: 0 }, { seq: 5, assisted: true }, { seq: 2, scenarioId: "harvest" }, { seq: 9, assisted: true, scenarioId: "harvest-retry" }];
  const answers = content.assessments.flatMap((a) =>
    answersFor(a)
      .slice(0, 7)
      .concat([null, "abc", {}])
      .flatMap((answer, i) => {
        const ctx = answerContexts[i % answerContexts.length] as EvidenceContext;
        return [{ assessmentId: a.id, answer, ctx, ...answerObservation(a, answer, ctx) }];
      }),
  );
  const labContexts: EvidenceContext[] = [{ seq: 0 }, { seq: 4, scenarioId: "harvest" }, { seq: 6, scenarioId: "harvest-retry", assisted: true }];
  const labs = content.interventions.flatMap((i) =>
    [...(i.lab?.prediction.options.map((o) => o.id) ?? []), ...i.expectedObservations.outcomes, "nonsense", ""].map((optionId, n) => {
      const ctx = labContexts[n % labContexts.length] as EvidenceContext;
      return { interventionId: i.id, optionId, ctx, observation: labObservation(i, optionId, ctx) };
    }),
  );
  const reports = (
    [
      ["harvest", "self.clarity", "controls-hard", { seq: 0, scenarioId: "harvest" }],
      ["harvest-retry", "self.clarity", "clear", { seq: 12, scenarioId: "harvest" }],
      ["clarify.controls", "self.controls", "easier", { seq: 3, scenarioId: "harvest", assisted: true }],
      ["anything", "no.such-signal", "whatever", { seq: 1, scenarioId: "nowhere" }],
    ] as [string, string, string, EvidenceContext & { scenarioId: string }][]
  ).map(([refId, signalId, outcome, ctx]) => ({ refId, signalId, outcome, ctx, observation: selfReportObservation(refId, signalId, outcome, ctx) }));
  emit("evidence.json", "How play becomes observations: completed runs, answers, lab predictions and self-reports, with their deterministic ids.", { runs, answers, labs, selfReports: reports });
}

// ---------------------------------------------------------------- learner

function snapshot(c: ContentBundle, s: LearnerState): Record<string, unknown> {
  return {
    mastery: Object.fromEntries(
      c.concepts.map((x) => {
        const m = masteryOf(c, s, x.id);
        return [x.id, { p: m.p, n: m.n, nIndependent: m.nIndependent, nAssisted: m.nAssisted, nCorrect: m.nCorrect }];
      }),
    ),
    hypotheses: Object.fromEntries(
      c.scenarios.map((x) => {
        const h = posteriorFor(c, s, x);
        return [x.id, { posterior: h.post, evidence: h.evidence, probesUsed: h.probes }];
      }),
    ),
    exposures: s.exposures,
    processed: s.processed.length,
  };
}

const answerObs = (assessmentId: string, answer: unknown, ctx: EvidenceContext): Observation => answerObservation(assessmentOf(assessmentId), answer, ctx).observation;
const labObs = (interventionId: string, optionId: string, ctx: EvidenceContext): Observation => {
  const o = labObservation(interventionOf(interventionId), optionId, ctx);
  if (!o) throw new Error(`no lab observation for ${interventionId}/${optionId}`);
  return o;
};
const signalObs = (id: string, scenarioId: string, signalId: string, outcome: string, seq: number): Observation => ({
  id, source: "gameplay-signal", refId: scenarioId, scenarioId, conceptIds: [], signalId, outcome, assisted: false, independent: false, seq,
});
const plainObs = (id: string, conceptIds: string[], correct: boolean, seq: number, extra: Partial<Observation> = {}): Observation => ({
  id, source: "assessment", refId: "a.harvest.baseline-limiting", conceptIds, correct, assisted: false, independent: true, seq, ...extra,
});

function scriptedLogs(): [string, Observation[]][] {
  const crisis = { scenarioId: "harvest" };
  const first = runObs("equal shares, compost on the short field, high prediction", "harvest#1", { seq: 0 });
  const wholeLoop: Observation[] = [
    ...first,
    selfReportObservation("harvest", "self.clarity", "clear", { seq: 3, ...crisis }),
    labObs("lab.ratio-blocks", "equal", { seq: 4, ...crisis }),
    answerObs("a.harvest.saturation-probe", "cap", { seq: 5, ...crisis }),
    answerObs("a.harvest.worked-check", 200, { seq: 6, assisted: true, ...crisis }),
    ...runObs("retry: sound plan", "harvest-retry#1", { seq: 7 }),
    answerObs("a.harvest.transfer-power", [10, 20, 50], { seq: 10 }),
    answerObs("a.harvest.transfer-bakery", 120, { seq: 11 }),
  ];
  const repeated = Array.from({ length: 24 }, (_, i) => plainObs(`up-${i}`, ["c.ratio"], true, i));
  const falling = Array.from({ length: 24 }, (_, i) => plainObs(`down-${i}`, ["c.ratio"], false, 24 + i));
  return [
    ["a whole loop: first season, self-report, lab, probe, worked example, independent retry, transfer", wholeLoop],
    ["the same run submitted twice changes nothing", [...first, ...first]],
    ["a second attempt at the same crisis is assisted", [...first, ...runObs("sound plan, accurate prediction", "harvest#2", { seq: 3, assisted: true })]],
    [
      "only the first answer to an item counts",
      [
        answerObs("a.harvest.baseline-ratio", 100, { seq: 0 }),
        answerObs("a.harvest.baseline-ratio", 150, { seq: 1 }),
        answerObs("a.harvest.baseline-limiting", "min", { seq: 2, assisted: true }),
        answerObs("a.harvest.baseline-limiting", "max", { seq: 3 }),
      ],
    ],
    [
      "probes report their outcome and close their intervention",
      [
        answerObs("a.harvest.saturation-probe", "more", { seq: 0, ...crisis }),
        answerObs("a.harvest.table-check", "B", { seq: 1, ...crisis }),
        answerObs("a.harvest.worked-check", "199", { seq: 2, assisted: true, ...crisis }),
      ],
    ],
    [
      "three labs reach the probe limit",
      [labObs("lab.ratio-blocks", "equal", { seq: 0, ...crisis }), labObs("lab.limiting-factor", "min", { seq: 1, ...crisis }), labObs("lab.depletion", "net-flow", { seq: 2, ...crisis })],
    ],
    ["a lab without a crisis updates mastery only", [labObs("lab.limiting-factor", "average", { seq: 0 }), labObs("lab.depletion", "ignores-inflow", { seq: 1 })]],
    [
      "self-reports inform the hypotheses and never mastery",
      [
        selfReportObservation("harvest", "self.clarity", "controls-hard", { seq: 0, ...crisis }),
        selfReportObservation("clarify.controls", "self.controls", "easier", { seq: 1, ...crisis }),
        selfReportObservation("harvest", "self.clarity", "clear", { seq: 2, ...crisis }),
      ],
    ],
    [
      "evidence that names nothing known is recorded and ignored",
      [
        signalObs("x1", "nowhere", "harvest.allocation", "equal", 0),
        signalObs("x2", "harvest", "no.such-signal", "equal", 1),
        signalObs("x3", "harvest", "harvest.allocation", "sideways", 2),
        signalObs("x4", "harvest", "harvest.allocation", "", 3),
        plainObs("x5", ["c.nope", "c.ratio"], true, 4),
        { id: "x6", source: "lab", refId: "lab.nope", scenarioId: "harvest", conceptIds: [], signalId: "lab.ratio", outcome: "equal", assisted: false, independent: false, seq: 5 },
        { id: "x7", source: "gameplay-signal", refId: "harvest", conceptIds: [], signalId: "harvest.allocation", outcome: "equal", assisted: false, independent: false, seq: 6 },
        { id: "x8", source: "assessment", refId: "a.harvest.baseline-ratio", conceptIds: ["c.ratio"], correct: "true", assisted: false, independent: true, seq: 7 } as unknown as Observation,
        { id: "x9", source: "assessment", refId: "a.harvest.baseline-ratio", conceptIds: ["c.ratio"], correct: 1, assisted: false, independent: true, seq: 8 } as unknown as Observation,
      ],
    ],
    ["the retry keeps its own hypotheses", [...runObs("retry: starve one field", "harvest-retry#1", { seq: 0 }), signalObs("g1", "harvest", "harvest.allocation", "proportional", 3)]],
    ["one observation naming a concept twice updates it twice", [plainObs("d1", ["c.ratio", "c.ratio", "c.saturation"], true, 0), plainObs("d2", ["c.ratio"], false, 1)]],
    ["out of order: the log is replayed by sequence number", [plainObs("o3", ["c.limiting-factor"], true, 3), plainObs("o1", ["c.limiting-factor"], true, 1), plainObs("o2", ["c.limiting-factor"], false, 2), plainObs("o1", ["c.limiting-factor"], false, 9)]],
    ["many correct answers then many incorrect ones stay inside the bounds", [...repeated, ...falling]],
    ["assisted and independent evidence are counted apart", [plainObs("m1", ["c.limiting-factor"], true, 0), plainObs("m2", ["c.limiting-factor"], true, 1, { assisted: true, independent: false }), plainObs("m3", ["c.limiting-factor"], true, 2, { independent: false })]],
  ];
}

/** A mixed log from the same evidence rules, drawn from a seeded generator. Ids repeat on purpose. */
function seededLog(rand: () => number, length: number): Observation[] {
  const pick = <T>(xs: readonly T[]): T => xs[randInt(rand, 0, xs.length - 1)] as T;
  const log: Observation[] = [];
  const names = Object.keys(lines);
  for (let n = 0; n < length; n++) {
    const seq = rand() < 0.85 ? n : randInt(rand, 0, length);
    const roll = rand();
    const crisis = rand() < 0.8 ? { scenarioId: pick(["harvest", "harvest-retry"]) } : {};
    if (log.length && roll < 0.1) log.push({ ...pick(log) });
    else if (roll < 0.3) {
      const name = pick(names);
      log.push(...runObs(name, `${(lines[name] as { scenarioId: string }).scenarioId}#${randInt(rand, 1, 2)}`, { seq, assisted: rand() < 0.3 }));
    } else if (roll < 0.6) {
      const a = pick(content.assessments);
      log.push(answerObservation(a, pick(answersFor(a).slice(0, 5)), { seq, assisted: rand() < 0.25, ...crisis }).observation);
    } else if (roll < 0.8) {
      const i = pick(content.interventions.filter((x) => x.lab));
      log.push(labObs(i.id, pick(i.expectedObservations.outcomes), { seq, ...crisis }));
    } else if (roll < 0.9) {
      const g = pick(HARVEST.diagnostics.signals);
      log.push(signalObs(`s${n}`, pick(["harvest", "harvest-retry"]), g.id, pick(g.outcomes), seq));
    } else log.push(selfReportObservation(pick(["harvest", "clarify.controls"]), pick(["self.clarity", "self.controls"]), pick(["clear", "controls-hard", "easier", "same"]), { seq, scenarioId: "harvest" }));
  }
  return log;
}

function learnerFile(): void {
  const rand = mulberry32(20261225);
  const logs: [string, Observation[]][] = [...scriptedLogs(), ...Array.from({ length: 10 }, (_, i): [string, Observation[]] => [`seeded ${String(i + 1).padStart(2, "0")}`, seededLog(rand, randInt(rand, 8, 14))])];
  emit("learner.json", "Observation logs with the mastery of every concept and every hypothesis posterior after each observation.", {
    logs: logs.map(([name, observations]) => {
      let state = emptyLearner();
      const stepsOut = observations.map((o) => {
        const next = applyObservation(content, state, o);
        const changed = next !== state;
        state = next;
        return { changed, ...snapshot(content, state) };
      });
      return { name, observations, steps: stepsOut, fromLog: learnerFromLog(content, observations) };
    }),
    bkt: bktVectors(),
    errors: [{ call: "initialMastery", conceptId: "c.nope", error: errorOf(() => initialMastery(content, "c.nope")) }],
  });
}

/** Knowledge tracing on a grid, with two authored parameter sets and two that reach the clamps. */
function bktVectors(): unknown[] {
  const authored = (id: string): BktParams => {
    const c = content.concepts.find((x) => x.id === id);
    if (!c) throw new Error(`no concept ${id}`);
    return c.bkt;
  };
  const params: BktParams[] = [
    authored("c.ratio"),
    authored("c.saturation"),
    { prior: 0.5, slip: 1e-12, guess: 1 - 1e-12, transit: 1e-12 },
    { prior: 0.5, slip: 0.49, guess: 0.49, transit: 0.999 },
  ];
  const out: unknown[] = [];
  for (const p of params)
    for (const before of [0, 0.0005, 0.001, 0.3, 0.5, 0.999, 1])
      for (const correct of [true, false])
        for (const assisted of [false, true])
          out.push({
            params: p, p: before, correct, assisted,
            posterior: bktPosterior(before, correct, p.slip, p.guess), updated: bktUpdate(before, correct, p, assisted), predictCorrect: predictCorrect(before, p),
          });
  return out;
}

// ---------------------------------------------------------------- director

interface DirectorCase {
  name: string;
  scenarioId: string;
  renderer: "3d" | "structured";
  observations: Observation[];
  skipped?: string[];
  patch?: PatchOp[];
}

/** Every signal a scenario can receive, read from its prior: outcome distribution, information gain and each update. */
function signalTables(): unknown[] {
  const out: unknown[] = [];
  for (const s of content.scenarios) {
    const prior = priorOf(s.diagnostics.hypotheses);
    const after = updatePosterior(updatePosterior(prior, HARVEST.diagnostics.signals[0] as Signal, "equal"), HARVEST.diagnostics.signals[1] as Signal, "spread");
    for (const [from, post] of [["prior", prior], ["after equal shares and spread compost", after]] as [string, Posterior][])
      for (const signal of [...s.diagnostics.signals, ...content.interventions.map((i) => i.expectedObservations)])
        out.push({
          scenarioId: s.id, signalId: signal.id, from, posterior: post, entropyBits: entropyBits(post),
          outcomeDistribution: outcomeDistribution(post, signal), expectedInfoGainBits: expectedInfoGain(post, signal),
          updates: signal.outcomes.map((outcome) => {
            const next = updatePosterior(post, signal, outcome);
            return { outcome, posterior: next, entropyBits: entropyBits(next) };
          }),
        });
  }
  const prior = priorOf(HARVEST.diagnostics.hypotheses);
  const partial: Signal = { id: "x.partial", description: "x", outcomes: ["a", "b", "c"], likelihoods: { "h.sound": [0.5, 0.5], "h.equal-fair": [0.2, 0.3, 0.5] } };
  const impossible: Signal = { id: "x.impossible", description: "x", outcomes: ["a", "b"], likelihoods: Object.fromEntries(Object.keys(prior).map((h) => [h, [0, 1]])) };
  out.push(
    { name: "a table with missing rows and a short row", signal: partial, posterior: prior, outcomeDistribution: outcomeDistribution(prior, partial), expectedInfoGainBits: expectedInfoGain(prior, partial), updates: partial.outcomes.map((outcome) => ({ outcome, posterior: updatePosterior(prior, partial, outcome) })) },
    { name: "an outcome impossible under every hypothesis keeps the posterior", signal: impossible, posterior: prior, outcomeDistribution: outcomeDistribution(prior, impossible), expectedInfoGainBits: expectedInfoGain(prior, impossible), updates: impossible.outcomes.map((outcome) => ({ outcome, posterior: updatePosterior(prior, impossible, outcome) })) },
    { name: "an unknown outcome is an error", signal: partial, posterior: prior, outcome: "z", error: errorOf(() => updatePosterior(prior, partial, "z")) },
  );
  return out;
}

/** Posteriors that reach every branch of the abstain rule. */
function diagnosisCases(): unknown[] {
  const d = HARVEST.diagnostics;
  const ids = d.hypotheses.map((h) => h.id);
  const spread = (weights: number[]): Posterior => Object.fromEntries(ids.map((id, i) => [id, weights[i] ?? 0]));
  const cases: [string, Posterior, number, Partial<DiagnosticModel>][] = [
    ["the prior with no evidence", priorOf(d.hypotheses), 0, {}],
    ["a clear leader with one piece of evidence", spread([0.05, 0.8, 0.05, 0.04, 0.03, 0.02, 0.01]), 1, {}],
    ["a clear leader with two pieces of evidence", spread([0.05, 0.8, 0.05, 0.04, 0.03, 0.02, 0.01]), 2, {}],
    ["sound reasoning leads", spread([0.9, 0.02, 0.02, 0.02, 0.02, 0.01, 0.01]), 3, {}],
    ["nothing reaches the threshold", spread([0.2, 0.2, 0.15, 0.15, 0.1, 0.1, 0.1]), 4, {}],
    ["an exact tie is ordered by id", spread([0.1, 0.35, 0.35, 0.05, 0.05, 0.05, 0.05]), 4, { abstainBelow: 0.3 }],
    ["a narrow margin", spread([0.05, 0.47, 0.4, 0.02, 0.02, 0.02, 0.02]), 4, {}],
    ["the uncertain hypothesis leads", spread([0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.7]), 4, {}],
    ["a barrier leads", spread([0.05, 0.05, 0.05, 0.05, 0.1, 0.65, 0.05]), 2, {}],
    ["threshold shown as a rounded percentage", spread([0.2, 0.2, 0.15, 0.15, 0.1, 0.1, 0.1]), 2, { abstainBelow: 0.555 }],
    ["threshold below one percent", spread([0, 0, 0, 0, 0, 0, 0]), 2, { abstainBelow: 0.004 }],
    ["no hypotheses at all", {}, 5, {}],
    ["one hypothesis only", { "h.sound": 1 }, 2, {}],
  ];
  return cases.map(([name, posterior, evidence, model]) => ({ name, posterior, evidence, model, diagnosis: diagnose({ ...d, ...model }, "harvest", posterior, evidence) }));
}

function directorFile(): void {
  const g = (pairs: [string, string][], scenarioId = "harvest"): Observation[] => pairs.map(([signalId, outcome], i) => signalObs(`g${i}`, scenarioId, signalId, outcome, i));
  const crisis = { scenarioId: "harvest" };
  const equalFair = g([["harvest.allocation", "equal"], ["harvest.compost", "spread"]]);
  const tied = g([["harvest.allocation", "over-demand"], ["harvest.compost", "none"], ["harvest.prediction", "over"]]);
  const sound = g([["harvest.allocation", "proportional"], ["harvest.compost", "limiting-field"], ["harvest.prediction", "accurate"]]);
  const prerequisite: PatchOp[] = [{ op: "set", path: ["interventions", { id: "lab.ratio-blocks" }, "prerequisites"], value: ["c.stock-flow"] }];
  const visualOnly: PatchOp[] = [{ op: "set", path: ["interventions", { id: "lab.ratio-blocks" }, "representations"], value: ["visual3d"] }];
  const cases: DirectorCase[] = [
    { name: "no evidence", scenarioId: "harvest", renderer: "3d", observations: [] },
    { name: "no evidence, retry scenario, structured view", scenarioId: "harvest-retry", renderer: "structured", observations: [] },
    { name: "equal shares seem fair", scenarioId: "harvest", renderer: "3d", observations: equalFair },
    { name: "equal shares seem fair, structured view", scenarioId: "harvest", renderer: "structured", observations: equalFair },
    { name: "two misconceptions tied", scenarioId: "harvest", renderer: "3d", observations: tied },
    { name: "interaction friction", scenarioId: "harvest", renderer: "3d", observations: g([["harvest.allocation", "under-total"], ["harvest.compost", "none"], ["self.clarity", "controls-hard"]]) },
    { name: "unclear instructions", scenarioId: "harvest", renderer: "3d", observations: g([["harvest.allocation", "under-total"], ["harvest.compost", "none"], ["self.clarity", "instructions-unclear"]]) },
    { name: "sound reasoning: proceed", scenarioId: "harvest", renderer: "3d", observations: sound },
    { name: "one piece of evidence: abstain", scenarioId: "harvest", renderer: "3d", observations: g([["harvest.allocation", "equal"]]) },
    { name: "ambiguous evidence: abstain", scenarioId: "harvest", renderer: "3d", observations: g([["harvest.allocation", "other"], ["harvest.compost", "other"]]) },
    { name: "nothing fits: uncertain leads", scenarioId: "harvest", renderer: "3d", observations: g([["harvest.allocation", "other"], ["harvest.compost", "other"], ["harvest.prediction", "under"], ["self.clarity", "unsure"]]) },
    { name: "tie broken by the lab: average", scenarioId: "harvest", renderer: "3d", observations: [...tied, labObs("lab.limiting-factor", "average", { seq: 3, ...crisis })] },
    { name: "tie broken by the lab: max", scenarioId: "harvest", renderer: "3d", observations: [...tied, labObs("lab.limiting-factor", "max", { seq: 3, ...crisis })] },
    { name: "a completed lab is not offered again", scenarioId: "harvest", renderer: "3d", observations: [...equalFair, labObs("lab.ratio-blocks", "equal", { seq: 2, ...crisis })] },
    {
      name: "probe limit reached",
      scenarioId: "harvest",
      renderer: "3d",
      observations: [...equalFair, labObs("lab.ratio-blocks", "equal", { seq: 2, ...crisis }), labObs("lab.limiting-factor", "min", { seq: 3, ...crisis }), labObs("lab.depletion", "net-flow", { seq: 4, ...crisis })],
    },
    { name: "the recommended lab was skipped", scenarioId: "harvest", renderer: "3d", observations: equalFair, skipped: ["lab.ratio-blocks"] },
    { name: "several skipped, one unknown id", scenarioId: "harvest", renderer: "3d", observations: equalFair, skipped: ["lab.ratio-blocks", "worked.proportional", "lab.nope"] },
    { name: "everything skipped", scenarioId: "harvest", renderer: "3d", observations: equalFair, skipped: [...HARVEST.interventionIds] },
    { name: "a whole first season from the evidence rules", scenarioId: "harvest", renderer: "3d", observations: runObs("equal shares, compost spread, low prediction", "harvest#1", { seq: 0 }) },
    { name: "mastery lowers the need for a lab", scenarioId: "harvest", renderer: "3d", observations: [...equalFair, ...Array.from({ length: 6 }, (_, i) => plainObs(`k${i}`, ["c.ratio", "c.proportional-allocation", "c.equity-equality"], true, 10 + i))] },
    { name: "the retry scenario reads its own evidence", scenarioId: "harvest-retry", renderer: "3d", observations: [...equalFair, ...runObs("retry: equal shares, no compost", "harvest-retry#1", { seq: 5 })] },
    { name: "a prerequisite with no evidence does not block", scenarioId: "harvest", renderer: "3d", observations: equalFair, patch: prerequisite },
    { name: "a prerequisite shown to be weak blocks", scenarioId: "harvest", renderer: "3d", observations: [...equalFair, plainObs("weak", ["c.stock-flow"], false, 5)], patch: prerequisite },
    { name: "visual-only lab in the 3D view", scenarioId: "harvest", renderer: "3d", observations: equalFair, patch: visualOnly },
    { name: "visual-only lab in the structured view", scenarioId: "harvest", renderer: "structured", observations: equalFair, patch: visualOnly },
    { name: "an intervention id with no content", scenarioId: "harvest", renderer: "3d", observations: equalFair, patch: [{ op: "push", path: ["scenarios", { id: "harvest" }, "interventionIds"], value: "lab.ghost" }] },
  ];
  const rand = mulberry32(1729);
  for (let i = 0; i < 24; i++) {
    const observations = seededLog(rand, randInt(rand, 3, 10));
    const skipped = rand() < 0.3 ? [HARVEST.interventionIds[randInt(rand, 0, HARVEST.interventionIds.length - 1)] as string] : undefined;
    cases.push({ name: `seeded ${String(i + 1).padStart(2, "0")}`, scenarioId: rand() < 0.75 ? "harvest" : "harvest-retry", renderer: rand() < 0.5 ? "3d" : "structured", observations, skipped });
  }
  emit("director.json", "Learner states with the director's full ranking, its recommendation and the abstain, proceed and capped flags.", {
    signals: signalTables(),
    diagnoses: diagnosisCases(),
    cases: cases.map((c) => {
      const bundle = c.patch ? applyPatch(content, c.patch) : content;
      const scenario = scenarioOf(c.scenarioId, bundle);
      const learner = learnerFromLog(bundle, c.observations);
      const r = c.skipped ? rankInterventions(bundle, learner, scenario, { renderer: c.renderer }, c.skipped) : rankInterventions(bundle, learner, scenario, { renderer: c.renderer });
      return {
        ...c,
        result: { ...r, ranked: r.ranked.map((x) => ({ ...x, score: Number.isFinite(x.score) ? x.score : String(x.score) })) },
        fixedBaseline: fixedBaseline(scenario, learner),
      };
    }),
  });
}

// ---------------------------------------------------------------- answers

function answersFile(): void {
  emit("answers.json", "Answer checking for every authored assessment: correct, incorrect and malformed answers.", {
    assessments: content.assessments.map((a) => ({
      assessmentId: a.id,
      type: a.answerValidator.type,
      checks: [...answersFor(a), ...COMMON_ANSWERS].map((answer) => ({ answer, ...checkAnswer(a, answer) })),
    })),
  });
}

// ---------------------------------------------------------------- content validation

const SCHEMA_FOR = { concepts: "concept", scenarios: "scenario", misconceptions: "misconception", interventions: "intervention", assessments: "assessment" } as const;
type Folder = keyof typeof SCHEMA_FOR;

function contentFile(): void {
  const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
  const schemaDir = join(CONTENT_DIR, "schemas");
  for (const file of readdirSync(schemaDir).filter((f) => f.endsWith(".schema.json")).sort()) ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, file), "utf8")) as object);
  /** Items the JSON Schemas refuse, as folder[index]. Messages differ between validators, so only the verdict is pinned. */
  const schemaFailures = (b: ContentBundle): string[] => {
    const out: string[] = [];
    for (const folder of Object.keys(SCHEMA_FOR) as Folder[]) {
      const validate = ajv.getSchema(`https://aftermath.local/schemas/${SCHEMA_FOR[folder]}.schema.json`);
      if (!validate) throw new Error(`missing schema for ${folder}`);
      (b[folder] as unknown[]).forEach((item, index) => {
        if (!validate(item)) out.push(`${folder}[${index}]`);
      });
    }
    return out;
  };

  const H: Step[] = ["scenarios", { id: "harvest" }];
  const D: Step[] = [...H, "diagnostics"];
  const allocation: Step[] = [...D, "signals", { id: "harvest.allocation" }];
  const ratioLab: Step[] = ["interventions", { id: "lab.ratio-blocks" }];
  const probe: Step[] = ["assessments", { id: "a.harvest.saturation-probe" }];
  const power: Step[] = ["assessments", { id: "a.harvest.transfer-power" }];
  const set = (path: Step[], value: unknown): PatchOp => ({ op: "set", path, value });
  const del = (path: Step[]): PatchOp => ({ op: "delete", path });
  const push = (path: Step[], value: unknown): PatchOp => ({ op: "push", path, value });
  const remove = (path: Step[], value: unknown): PatchOp => ({ op: "remove", path, value });
  const everywhere = (key: string, value: string): PatchOp[] => content.scenarios.map((s) => remove(["scenarios", { id: s.id }, key], value));

  const semantic: [string, PatchOp[]][] = [
    ["nothing changed", []],
    ["prerequisite cycle", [set(["concepts", { id: "c.ratio" }, "prerequisites"], ["c.equity-equality"])]],
    ["a concept that requires itself", [set(["concepts", { id: "c.ratio" }, "prerequisites"], ["c.ratio"])]],
    ["unknown prerequisite", [push(["concepts", { id: "c.ratio" }, "prerequisites"], "c.nope")]],
    ["guess plus slip too high", [set(["concepts", 0, "bkt"], { prior: 0.3, slip: 0.5, guess: 0.5, transit: 0.1 })]],
    ["duplicate ids", [push(["concepts"], content.concepts[0]), push(["assessments"], content.assessments[0])]],
    ["unknown intervention in a scenario", [push([...H, "interventionIds"], "lab.nope")]],
    ["unknown concept in an assessment", [push(["assessments", 0, "conceptIds"], "c.nope")]],
    ["misconception evidence that matches nothing", [push(["misconceptions", 0, "evidence"], "harvest.allocation:sideways"), push(["misconceptions", 0, "evidence"], "nocolon"), push(["misconceptions", 0, "evidence"], "harvest.allocation:equal:extra")]],
    ["misconception with unknown references", [set(["misconceptions", 0, "conceptId"], "c.nope"), push(["misconceptions", 0, "competingHypotheses"], "h.nope"), push(["misconceptions", 0, "probes"], "lab.nope")]],
    ["likelihood row that does not sum to one", [set([...allocation, "likelihoods", "h.sound"], [0.7, 0.05, 0.05, 0.05, 0.2])]],
    ["likelihood row sum at a rounding tie", [set([...allocation, "likelihoods", "h.sound"], [0.5, 0.25, 0.125, 0.125, 0.0078125])]],
    ["likelihood row of the wrong length, with a bound value", [set([...allocation, "likelihoods", "h.sound"], [0.5, 0.5, 0, 1])]],
    ["missing likelihood row", [del([...ratioLab, "expectedObservations", "likelihoods", "h.friction"])]],
    ["likelihood row for an unknown hypothesis", [set([...allocation, "likelihoods", "h.ghost"], [0.2, 0.2, 0.2, 0.2, 0.2])]],
    ["duplicate outcomes", [set([...allocation, "outcomes"], ["proportional", "equal", "equal", "under-total", "other"])]],
    ["mastery evidence for an unknown outcome and concept", [set([...allocation, "mastery"], { sideways: { conceptIds: ["c.ratio"], correct: true }, equal: { conceptIds: ["c.nope"], correct: false } })]],
    ["priors that do not sum to one", [set([...D, "hypotheses", 0, "prior"], 0.5)]],
    ["hypothesis kinds", [set([...D, "hypotheses", { id: "h.unclear" }, "kind"], "sound"), set([...D, "hypotheses", { id: "h.friction" }, "kind"], "uncertain")]],
    ["misconception links", [del([...D, "hypotheses", { id: "h.additive" }, "misconceptionId"]), set([...D, "hypotheses", { id: "h.sound" }, "misconceptionId"], "m.additive"), set([...D, "hypotheses", { id: "h.more-water" }, "misconceptionId"], "m.nope")]],
    ["duplicate hypothesis and signal ids", [push([...D, "hypotheses"], HARVEST.diagnostics.hypotheses[0]), push([...D, "signals"], HARVEST.diagnostics.signals[0])]],
    ["orphaned intervention", everywhere("interventionIds", "lab.depletion")],
    ["no transfer assessment", [set([...H, "transferAssessmentIds"], [])]],
    ["transfer list with the wrong role and an unknown id", [set([...H, "transferAssessmentIds"], ["a.harvest.baseline-ratio", "a.nope"])]],
    ["unknown assessment and concept in a scenario", [push([...H, "assessmentIds"], "a.nope"), push([...H, "conceptIds"], "c.nope")]],
    ["objective and prediction with unknown metrics", [set([...H, "objectives", 0, "metric"], "happiness"), set([...H, "predictionTargets", 1, "metric"], "sunshine")]],
    ["objective outside the scenario's concepts, duplicate objective ids", [push([...H, "objectives", 0, "conceptIds"], "c.nope"), set([...H, "objectives", 1, "id"], "o.feed")]],
    ["signal outcomes that drift from the reducer", [set([...D, "signals", { id: "harvest.compost" }, "outcomes"], ["limiting-field", "spread", "none", "elsewhere"])]],
    ["a reducer signal with no table", [del([...D, "signals", { id: "harvest.prediction" }])]],
    ["no text representation", [set([...ratioLab, "representations"], ["visual3d"])]],
    ["lab without a spec", [del([...ratioLab, "lab"])]],
    ["lab prediction that is not an option, options that differ from the outcomes", [set([...ratioLab, "lab", "prediction", "correct"], "nope"), set([...ratioLab, "lab", "prediction", "options", 0, "id"], "same")]],
    ["probe without an assessment, clarification without a body", [del(["interventions", { id: "probe.saturation" }, "assessmentId"]), del(["interventions", { id: "clarify.controls" }, "body"])]],
    ["intervention pointing at the wrong assessment", [set(["interventions", { id: "probe.saturation" }, "assessmentId"], "a.harvest.table-check"), set(["interventions", { id: "clarify.table-view" }, "assessmentId"], "a.harvest.baseline-ratio"), set(["interventions", { id: "worked.proportional" }, "assessmentId"], "a.nope")]],
    ["intervention with unknown concepts and hypothesis", [push([...ratioLab, "targetConcepts"], "c.nope"), push([...ratioLab, "prerequisites"], "c.nope2"), push([...ratioLab, "hypothesisIds"], "h.nope")]],
    ["a hypothesis no intervention addresses", [set(["interventions", { id: "clarify.controls" }, "hypothesisIds"], [])]],
    ["choice answers", [set([...probe, "answerValidator", "correct"], "nope"), set([...probe, "answerValidator", "options", 0, "id"], "cap")]],
    ["diagnostic mapping", [del([...probe, "diagnostic", "outcomes", "less"]), set([...probe, "diagnostic", "outcomes", "sideways"], "more")]],
    ["numeric diagnostic without an incorrect outcome", [del(["assessments", { id: "a.harvest.worked-check" }, "diagnostic", "outcomes", "incorrect"])]],
    ["vector answers", [set([...power, "answerValidator", "labels"], ["One", "Two"]), set([...power, "answerValidator", "total"], 79), set([...power, "independent"], false)]],
    ["unpaired parallel form", [del(["assessments", { id: "a.harvest.post-ratio" }])]],
    ["parallel forms that differ", [set(["assessments", { id: "a.harvest.post-ratio" }, "conceptIds"], ["c.ratio"]), set(["assessments", { id: "a.harvest.post-limiting" }, "form"], "harvest-ratio:C")]],
    ["an assessment nothing refers to", [push(["assessments"], { ...content.assessments[0], id: "a.orphan", form: undefined })]],
    ["a concept and a misconception nothing uses", [push(["concepts"], { ...content.concepts[0], id: "c.orphan" }), push(["misconceptions"], { ...content.misconceptions[0], id: "m.orphan" })]],
    ["initial state: zero demand", [set([...H, "initialState", "fields", 0, "waterDemand"], 0)]],
    ["initial state: negative need", [set([...H, "initialState", "fields", 1, "nutrientNeed"], -5)]],
    ["initial state: fractional yield", [set([...H, "initialState", "fields", 2, "potentialYield"], 1.5)]],
    ["rules: zero ticks", [set([...H, "rules", "ticksPerSeason"], 0)]],
    ["rules: ticks missing", [del([...H, "rules", "ticksPerSeason"])]],
    ["rules: ticks as text are accepted", [set([...H, "rules", "ticksPerSeason"], " 10 ")]],
    ["rules: ticks as text that is not a number", [set([...H, "rules", "ticksPerSeason"], "ten")]],
    ["a kind with no simulation module", [set([...H, "kind"], "nexus")]],
    ["executable markup", [set(["concepts", 0, "summary"], '<script>alert("x")</script>'), set([...H, "accessibleDescriptions", "onload ="], "x"), set([...ratioLab, "lab", "prediction", "options", 1, "label"], "JAVASCRIPT:alert(1)"), set(["misconceptions", 0, "title"], "< IFRAME src=x>")]],
    ["text that only looks like markup", [set(["concepts", 0, "summary"], "Scripts and iframes are fine as words; so is on = off and 2 < 3."), set(["concepts", 1, "summary"], "on\u017f=1 and on\u212a=1 and on\u0085x =1 and Konly = 1")]],
    ["an event handler after a letter that is not ASCII", [set(["concepts", 1, "summary"], "\u00e9onclick=1")]],
    ["an event handler followed by a zero-width no-break space", [set(["concepts", 2, "summary"], "onward\ufeff=")]],
    ["markup with other blank characters inside", [set(["concepts", 3, "summary"], "<\u00a0\u2028SCRIPT>"), set(["concepts", 4, "summary"], "ONLOAD\u3000\t=x")]],
  ];
  const schema: [string, PatchOp[]][] = [
    ["nothing changed", []],
    ["id that starts with a capital", [set(["concepts", 0, "id"], "C.ratio")]],
    ["id that ends with a line break", [set(["concepts", 0, "id"], "c.ratio\n")]],
    ["id longer than 64 characters", [set(["concepts", 1, "id"], `c.${"x".repeat(63)}`)]],
    ["missing required field", [del(["assessments", 0, "prompt"])]],
    ["unknown field", [set(["interventions", 0, "surprise"], true)]],
    ["probability of one", [set(["concepts", 2, "bkt", "slip"], 1)]],
    ["probability above one in a likelihood row", [set([...allocation, "likelihoods", "h.sound"], [1.5, 0.05, 0.05, 0.05, 0.15])]],
    ["seed above the 32-bit range", [set([...H, "seed"], 4294967296)]],
    ["fractional version", [set([...H, "version"], 1.5)]],
    ["unknown district", [set(["concepts", 3, "district"], "harbour")]],
    ["form that does not match the pattern", [set(["assessments", 0, "form"], "harvest-ratio:a")]],
    ["text longer than 1200 characters", [set(["concepts", 4, "summary"], "x".repeat(1201))]],
    ["text of exactly 1200 characters", [set(["concepts", 4, "summary"], "x".repeat(1200))]],
    ["unit longer than 16 characters", [set(["assessments", 0, "answerValidator", "unit"], "x".repeat(17))]],
    ["answer validator of two kinds at once", [set(["assessments", 0, "answerValidator"], { type: "numeric", target: 1, tolerance: 0, unit: "L", options: [] })]],
    ["rule with a fractional value", [set([...H, "rules", "harvestTarget"], 1800.5)]],
    ["mastery evidence without concepts", [set([...allocation, "mastery"], { equal: { conceptIds: [], correct: false } })]],
    ["likelihood key that is not a hypothesis id", [set([...allocation, "likelihoods", "sound"], [0.2, 0.2, 0.2, 0.2, 0.2])]],
    ["repeated concept id in a scenario", [push([...H, "conceptIds"], "c.ratio")]],
    ["lab parameter of a mixed type", [set([...ratioLab, "lab", "params", "mixed"], [1, "two"])]],
    ["only one outcome", [set([...allocation, "outcomes"], ["proportional"])]],
  ];
  const variantCases: [string, Parameters<typeof resolveVariants>[0]][] = [
    ["a variant overrides top-level fields only", [{ id: "base", seed: 1, title: "Base", rules: { a: 1, b: 2 } }, { id: "v", variantOf: "base", seed: 2, rules: { b: 3 } }]],
    ["a variant of a variant, listed before its base", [{ id: "v2", variantOf: "v1", title: "Second" }, { id: "v1", variantOf: "base", seed: 5 }, { id: "base", seed: 1, title: "Base", version: 1 }]],
    ["a missing base", [{ id: "v", variantOf: "nowhere" }]],
    ["a cycle", [{ id: "a", variantOf: "b" }, { id: "b", variantOf: "a" }]],
    ["a scenario that is its own variant", [{ id: "a", variantOf: "a" }]],
  ];
  emit("content.json", "Content validation: the semantic checks' exact messages for defective bundles, and which items the JSON Schemas refuse.", {
    counts: Object.fromEntries((Object.keys(SCHEMA_FOR) as Folder[]).map((f) => [f, content[f].length])),
    semantic: semantic.map(([name, patch]) => ({ name, patch, errors: validateContent(applyPatch(content, patch)) })),
    schema: schema.map(([name, patch]) => ({ name, patch, refused: schemaFailures(applyPatch(content, patch)) })),
    variants: {
      resolved: Object.fromEntries(content.scenarios.map((s) => [s.id, { variantOf: s.variantOf ?? null, independent: s.independent ?? null, keys: Object.keys(s), initialHash: s.kind === "harvest" ? hashState(harvest.init(s)) : null }])),
      cases: variantCases.map(([name, raw]) => {
        try {
          return { name, raw, resolved: resolveVariants(raw) };
        } catch (e) {
          return { name, raw, error: (e as Error).message };
        }
      }),
    },
  });
}

// ---------------------------------------------------------------- main

canonicalFile();
jsSemanticsFile();
engineFile("harvest", 48);
engineFile("harvest-retry", 48);
evidenceFile();
learnerFile();
directorFile();
answersFile();
contentFile();

/** Equal, but for the last digits of a fraction. */
function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return a === b || (!(Number.isInteger(a) && Number.isInteger(b)) && Math.abs(a - b) <= 1e-12);
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [Object.entries(a), Object.entries(b)];
  return x.length === y.length && x.every(([k, v], i) => k === y[i]![0] && sameValue(v, y[i]![1]));
}
const current = (path: string, text: string): boolean => {
  if (!existsSync(path)) return false;
  const onDisk = readFileSync(path, "utf8");
  return onDisk === text || sameValue(JSON.parse(onDisk), JSON.parse(text));
};

const check = process.argv.includes("--check");
mkdirSync(OUT_DIR, { recursive: true });
const stale: string[] = [];
for (const [name, text] of files) {
  const path = join(OUT_DIR, name);
  if (!check) writeFileSync(path, text);
  else if (!current(path, text)) stale.push(name);
}
for (const name of existsSync(OUT_DIR) ? readdirSync(OUT_DIR) : []) if (!files.has(name)) stale.push(`${name} (not generated by this script)`);
if (stale.length) {
  console.error(`Parity fixtures are stale: ${stale.join(", ")}. Run: pnpm exec tsx scripts/export-parity.ts`);
  process.exit(1);
}
for (const [name, text] of files) console.log(`${check ? "current" : "wrote"} ${name} (${Buffer.byteLength(text)} bytes)`);
