import type { Scenario, ScenarioKind } from "@aftermath/contracts";

export type Status = "planning" | "running" | "complete";
export type Confidence = "low" | "medium" | "high";

export interface Prediction {
  metric: string;
  value: number;
  confidence: Confidence | null;
}

export interface ResolvedPrediction extends Prediction {
  actual: number;
  correct: boolean;
}

/** Fields shared by every scenario state. All numbers are integers. */
export interface BaseState {
  kind: ScenarioKind;
  scenarioId: string;
  scenarioVersion: number;
  seed: number;
  tick: number;
  maxTicks: number;
  status: Status;
  paused: boolean;
  predictions: Prediction[];
  resolved: ResolvedPrediction[];
  inspected: string[];
}

export type CommonAction =
  | { type: "inspect"; target: string }
  | { type: "predict"; metric: string; value: number; confidence?: Confidence }
  | { type: "run" }
  | { type: "step" }
  | { type: "pause" }
  | { type: "reset" }
  | { type: "explain"; topic?: string };

export type AnyAction = { type: string; [k: string]: unknown };

export type EventValue = string | number | boolean | null | string[] | number[];
export interface DomainEvent {
  type: string;
  tick: number;
  data: Record<string, EventValue>;
}

export interface RejectCode {
  code:
    | "unknown-action"
    | "bad-params"
    | "wrong-phase"
    | "out-of-bounds"
    | "unknown-target"
    | "insufficient-resource";
  message: string;
}

export type TransitionResult<S> =
  | { ok: true; state: S; events: DomainEvent[] }
  | { ok: false; state: S; error: RejectCode };

export interface Entity {
  id: string;
  kind: string;
  label: string;
  /** One-sentence accessible description with quantities and relationships. */
  summary: string;
  status: "ok" | "warning" | "critical" | "inactive";
  /** Non-colour status symbol and word for text rendering. */
  statusText: string;
  facts: { label: string; value: string }[];
}

export interface GameplaySignal {
  signalId: string;
  outcome: string;
}

/**
 * A scenario kind. `domain` handles kind-specific actions; `tick` advances one
 * logical tick. Both are pure: they must not mutate their input.
 */
export interface ScenarioModule<S extends BaseState> {
  kind: ScenarioKind;
  init(scenario: Scenario): S;
  domain(state: S, action: AnyAction, scenario: Scenario): TransitionResult<S> | null;
  tick(state: S, scenario: Scenario): { state: S; events: DomainEvent[] };
  metrics(state: S): Record<string, number>;
  entities(state: S, scenario: Scenario): Entity[];
  /** Gameplay-derived diagnostic signals, extracted from the committed plan. */
  signals(state: S, scenario: Scenario): GameplaySignal[];
  /** Every signal id this module can emit with all of its possible outcomes (checked against content). */
  signalOutcomes: Record<string, readonly string[]>;
  explain(state: S, scenario: Scenario, topic?: string): string[];
  /** Invariants that must hold for every reachable state (conservation, bounds). */
  invariants(state: S, scenario: Scenario): string[];
}
