// One board per kind of crisis: a drawing of the district, the controls for making its plan, and the words
// for its actions and numbers.
// A new district adds a file here and one line to BOARDS; the crisis screen itself does not change.
import type { Scenario, ScenarioKind } from "@aftermath/contracts";
import type { BaseState } from "@aftermath/simulation";
import type { ComponentType } from "react";
import type { Act } from "../Thing.js";
import { exchangeBoard } from "./exchange.js";
import { foundryBoard } from "./foundry.js";
import { harvestBoard } from "./harvest.js";
import { nexusBoard } from "./nexus.js";

export interface BoardProps {
  scenario: Scenario;
  state: BaseState;
  act: Act;
  /** Tell the screen when a field holds an amount that was refused, so the season cannot run on a stale value. */
  onInvalid(id: string, invalid: boolean): void;
}

/** What a district's drawing is drawn from. It only reads: every change goes through the plan. */
export interface SceneProps {
  scenario: Scenario;
  state: BaseState;
}

export interface Board {
  /**
   * The district as a live drawing of the engine's state, beside the plan on wide screens. It is a
   * picture: every fact in it must also be in the Plan's text. While planning it may show only the
   * learner's inputs and the givens, never the model's projection.
   */
  Scene?: ComponentType<SceneProps>;
  /** The objects of the crisis with their controls. It shows the plan while planning and the same objects read-only afterwards. */
  Plan: ComponentType<BoardProps>;
  /** One object with its controls, for the 3D shell's panel. Only a crisis with a 3D scene of its own has it. */
  Detail?: ComponentType<BoardProps & { id: string }>;
  /** What one run is called, when it is not a season. */
  run?: string;
  /** Settings can be changed between steps, so running one step is the main button. */
  weekly?: boolean;
  /** The engine has a command that empties the plan and keeps the predictions. */
  canClear?: boolean;
  /** The words on the button that runs one step, when "Step one tenth of the season" does not fit the district. */
  stepLabel?(state: BaseState): string;
  /** A domain action in words for the Echo timeline, or null to use the default. */
  actionWords?(action: { type: string; [k: string]: unknown }, scenario: Scenario): string | null;
  /** A metric key in words for comparing timelines, or null to use the default. */
  metricWords?(key: string, scenario: Scenario): string | null;
}

export const BOARDS: Partial<Record<ScenarioKind, Board>> = {
  harvest: harvestBoard,
  exchange: exchangeBoard,
  blackout: foundryBoard,
  nexus: nexusBoard,
};
