// One board per kind of crisis: the controls for making its plan, and the words for its actions and numbers.
// A new district adds a file here and one line to BOARDS; the crisis screen itself does not change.
import type { Scenario, ScenarioKind } from "@aftermath/contracts";
import type { BaseState } from "@aftermath/simulation";
import type { ComponentType } from "react";
import type { Act } from "../Thing.js";
import { harvestBoard } from "./harvest.js";

export interface BoardProps {
  scenario: Scenario;
  state: BaseState;
  act: Act;
  /** Tell the screen when a field holds an amount that was refused, so the season cannot run on a stale value. */
  onInvalid(id: string, invalid: boolean): void;
}

export interface Board {
  /** The objects of the crisis with their controls. It shows the plan while planning and the same objects read-only afterwards. */
  Plan: ComponentType<BoardProps>;
  /** A domain action in words for the Echo timeline, or null to use the default. */
  actionWords?(action: { type: string; [k: string]: unknown }, scenario: Scenario): string | null;
  /** A metric key in words for comparing timelines, or null to use the default. */
  metricWords?(key: string, scenario: Scenario): string | null;
}

export const BOARDS: Partial<Record<ScenarioKind, Board>> = {
  harvest: harvestBoard,
};
