import type { Objective, Scenario } from "@aftermath/contracts";
import { hashState } from "./canonical.js";
import type {
  AnyAction,
  BaseState,
  DomainEvent,
  GameplaySignal,
  RejectCode,
  ResolvedPrediction,
  ScenarioModule,
  TransitionResult,
} from "./types.js";

const MAX_ABS_VALUE = 1_000_000_000;

export const reject = <S>(state: S, code: RejectCode["code"], message: string): TransitionResult<S> => ({
  ok: false,
  state,
  error: { code, message },
});

export const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);

export function compare(actual: number, op: Objective["op"], value: number): boolean {
  return op === ">=" ? actual >= value : op === "<=" ? actual <= value : actual === value;
}

export function predictionCorrect(scenario: Scenario, metric: string, predicted: number, actual: number): boolean {
  const t = scenario.predictionTargets.find((p) => p.metric === metric);
  if (!t) return false;
  // Integer arithmetic: |p - a| * 100 <= max(abs*100, |a| * pct).
  const err100 = Math.abs(predicted - actual) * 100;
  return err100 <= Math.max(t.absTolerance * 100, Math.abs(actual) * t.tolerancePct);
}

function finish<S extends BaseState>(mod: ScenarioModule<S>, scenario: Scenario, state: S): { state: S; events: DomainEvent[] } {
  const metrics = mod.metrics(state);
  const resolved: ResolvedPrediction[] = state.predictions.map((p) => {
    const actual = metrics[p.metric] ?? 0;
    return { ...p, actual, correct: predictionCorrect(scenario, p.metric, p.value, actual) };
  });
  const events: DomainEvent[] = resolved.map((r) => ({
    type: "prediction-resolved",
    tick: state.tick,
    data: { metric: r.metric, predicted: r.value, actual: r.actual, correct: r.correct },
  }));
  for (const o of evaluateObjectives(mod, scenario, state)) {
    events.push({ type: "objective", tick: state.tick, data: { id: o.id, met: o.met, actual: o.actual, target: o.value } });
  }
  events.push({ type: "season-complete", tick: state.tick, data: {} });
  return { state: { ...state, status: "complete", resolved }, events };
}

function stepOnce<S extends BaseState>(mod: ScenarioModule<S>, scenario: Scenario, state: S): { state: S; events: DomainEvent[] } {
  const events: DomainEvent[] = [];
  let s = state;
  if (s.status === "planning") {
    const signals = mod.signals(s, scenario);
    events.push({
      type: "plan-committed",
      tick: s.tick,
      data: { signals: signals.map((g) => `${g.signalId}:${g.outcome}`) },
    });
    s = { ...s, status: "running" };
  }
  const ticked = mod.tick({ ...s, paused: false }, scenario);
  s = { ...ticked.state, tick: s.tick + 1 };
  events.push(...ticked.events, { type: "tick", tick: s.tick, data: {} });
  if (s.tick >= s.maxTicks) {
    const done = finish(mod, scenario, s);
    return { state: done.state, events: [...events, ...done.events] };
  }
  return { state: s, events };
}

/** Pure transition: never mutates `state`; rejected actions return the input state unchanged. */
export function transition<S extends BaseState>(
  mod: ScenarioModule<S>,
  scenario: Scenario,
  state: S,
  action: unknown,
): TransitionResult<S> {
  if (typeof action !== "object" || action === null || typeof (action as AnyAction).type !== "string") {
    return reject(state, "bad-params", "Action must be an object with a type.");
  }
  const a = action as AnyAction;
  switch (a.type) {
    case "inspect": {
      const entity = mod.entities(state, scenario).find((e) => e.id === a.target);
      if (!entity) return reject(state, "unknown-target", `Nothing named ${String(a.target)} to inspect.`);
      const inspected = state.inspected.includes(entity.id) ? state.inspected : [...state.inspected, entity.id];
      return {
        ok: true,
        state: { ...state, inspected },
        events: [{ type: "inspected", tick: state.tick, data: { target: entity.id, summary: entity.summary } }],
      };
    }
    case "predict": {
      if (state.status !== "planning") return reject(state, "wrong-phase", "Predictions are made before the run starts.");
      if (!scenario.predictionTargets.some((t) => t.metric === a.metric))
        return reject(state, "unknown-target", `No prediction target ${String(a.metric)}.`);
      if (!isInt(a.value) || Math.abs(a.value) > MAX_ABS_VALUE)
        return reject(state, "bad-params", "Prediction must be a whole number.");
      const confidence = a.confidence ?? null;
      if (confidence !== null && !["low", "medium", "high"].includes(confidence as string))
        return reject(state, "bad-params", "Confidence must be low, medium or high.");
      const metric = a.metric as string;
      const predictions = [
        ...state.predictions.filter((p) => p.metric !== metric),
        { metric, value: a.value, confidence: confidence as "low" | "medium" | "high" | null },
      ].sort((x, y) => (x.metric < y.metric ? -1 : x.metric > y.metric ? 1 : 0));
      return {
        ok: true,
        state: { ...state, predictions },
        events: [{ type: "predicted", tick: state.tick, data: { metric, value: a.value } }],
      };
    }
    case "step": {
      if (state.status === "complete") return reject(state, "wrong-phase", "The season is already complete.");
      const r = stepOnce(mod, scenario, state);
      return { ok: true, ...r };
    }
    case "run": {
      if (state.status === "complete") return reject(state, "wrong-phase", "The season is already complete.");
      let s = state;
      const events: DomainEvent[] = [];
      while (s.status !== "complete") {
        const r = stepOnce(mod, scenario, s);
        s = r.state;
        events.push(...r.events);
      }
      return { ok: true, state: s, events };
    }
    case "pause": {
      if (state.status !== "running") return reject(state, "wrong-phase", "Only a running season can be paused.");
      return { ok: true, state: { ...state, paused: true }, events: [{ type: "paused", tick: state.tick, data: {} }] };
    }
    case "reset":
      return { ok: true, state: mod.init(scenario), events: [{ type: "reset", tick: 0, data: {} }] };
    case "explain": {
      const lines = mod.explain(state, scenario, typeof a.topic === "string" ? a.topic : undefined);
      return { ok: true, state, events: [{ type: "explanation", tick: state.tick, data: { lines } }] };
    }
    default: {
      const r = mod.domain(state, a, scenario);
      return r ?? reject(state, "unknown-action", `Unknown action ${a.type}.`);
    }
  }
}

export const PREDICTION_OUTCOMES = ["accurate", "over", "under"] as const;

/**
 * Diagnostic signal from the primary prediction (the scenario's first prediction target),
 * available once the run is complete. Returns null when no such prediction was made:
 * a missing prediction is missing evidence, never a failure.
 */
export function predictionSignal(scenario: Scenario, state: BaseState): GameplaySignal | null {
  const primary = scenario.predictionTargets[0];
  const r = primary && state.resolved.find((x) => x.metric === primary.metric);
  if (!r) return null;
  return { signalId: `${scenario.kind}.prediction`, outcome: r.correct ? "accurate" : r.value > r.actual ? "over" : "under" };
}

export interface ObjectiveStatus extends Objective {
  actual: number;
  met: boolean;
}

export function evaluateObjectives<S extends BaseState>(mod: ScenarioModule<S>, scenario: Scenario, state: S): ObjectiveStatus[] {
  const m = mod.metrics(state);
  return scenario.objectives.map((o) => {
    const actual = m[o.metric] ?? 0;
    return { ...o, actual, met: compare(actual, o.op, o.value) };
  });
}

export interface ReplayResult<S> {
  state: S;
  events: DomainEvent[];
  rejected: { index: number; code: string }[];
  /** Hash after each action, for checkpoints and Echo. */
  hashes: string[];
}

export function replay<S extends BaseState>(mod: ScenarioModule<S>, scenario: Scenario, actions: readonly unknown[]): ReplayResult<S> {
  let state = mod.init(scenario);
  const events: DomainEvent[] = [];
  const rejected: { index: number; code: string }[] = [];
  const hashes: string[] = [];
  actions.forEach((a, index) => {
    const r = transition(mod, scenario, state, a);
    if (r.ok) {
      state = r.state;
      events.push(...r.events);
    } else rejected.push({ index, code: r.error.code });
    hashes.push(hashState(state));
  });
  return { state, events, rejected, hashes };
}

// ---------------------------------------------------------------- Echo branches

export interface Branch {
  id: string;
  parentId: string | null;
  /** Number of parent actions inherited. */
  forkIndex: number;
  label: string;
  actions: unknown[];
}

export const rootBranch = (id = "main"): Branch => ({ id, parentId: null, forkIndex: 0, label: "Original timeline", actions: [] });

export function fork(parent: Branch, atIndex: number, id: string, label: string): Branch {
  if (!Number.isInteger(atIndex) || atIndex < 0 || atIndex > parent.actions.length) throw new RangeError("fork index out of range");
  return { id, parentId: parent.id, forkIndex: atIndex, label, actions: parent.actions.slice(0, atIndex) };
}

export interface Checkpoint {
  index: number;
  tick: number;
  status: BaseState["status"];
  hash: string;
  label: string;
}

/** Checkpoints: the state after each accepted action that changed state. Index 0 = initial state. */
export function checkpoints<S extends BaseState>(mod: ScenarioModule<S>, scenario: Scenario, actions: readonly unknown[]): Checkpoint[] {
  const init = mod.init(scenario);
  const out: Checkpoint[] = [{ index: 0, tick: 0, status: init.status, hash: hashState(init), label: "Start" }];
  let state = init;
  actions.forEach((a, i) => {
    const r = transition(mod, scenario, state, a);
    if (!r.ok) return;
    const h = hashState(r.state);
    if (h !== out[out.length - 1]!.hash) {
      out.push({ index: i + 1, tick: r.state.tick, status: r.state.status, hash: h, label: describeAction(a) });
    }
    state = r.state;
  });
  return out;
}

export function describeAction(a: unknown): string {
  const x = a as AnyAction;
  const params = Object.entries(x)
    .filter(([k]) => k !== "type")
    .map(([k, v]) => `${k} ${String(v)}`)
    .join(", ");
  return params ? `${x.type}: ${params}` : x.type;
}

export interface DiffLine {
  label: string;
  a: string;
  b: string;
  delta: number | null;
}

/** Textual diff of two states over metrics and entity facts (Echo comparison). */
export function diffStates<S extends BaseState>(mod: ScenarioModule<S>, scenario: Scenario, a: S, b: S): DiffLine[] {
  const out: DiffLine[] = [];
  const ma = mod.metrics(a);
  const mb = mod.metrics(b);
  for (const key of Object.keys({ ...ma, ...mb }).sort()) {
    const x = ma[key] ?? 0;
    const y = mb[key] ?? 0;
    if (x !== y) out.push({ label: key, a: String(x), b: String(y), delta: y - x });
  }
  const ea = new Map(mod.entities(a, scenario).map((e) => [e.id, e]));
  for (const eb of mod.entities(b, scenario)) {
    const ex = ea.get(eb.id);
    if (!ex) continue;
    for (const f of eb.facts) {
      const fx = ex.facts.find((g) => g.label === f.label);
      if (fx && fx.value !== f.value) out.push({ label: `${eb.label} — ${f.label}`, a: fx.value, b: f.value, delta: null });
    }
  }
  return out;
}
