import type { Scenario, ScenarioKind } from "@aftermath/contracts";
import { blackout } from "./blackout.js";
import { exchange } from "./exchange.js";
import { harvest } from "./harvest.js";
import type { BaseState, ScenarioModule } from "./types.js";

// Each scenario kind maps to one pure reducer module. Authored content selects a kind; it cannot add code.
const modules: Partial<Record<ScenarioKind, ScenarioModule<BaseState>>> = {
  harvest: harvest as unknown as ScenarioModule<BaseState>,
  blackout: blackout as unknown as ScenarioModule<BaseState>,
  exchange: exchange as unknown as ScenarioModule<BaseState>,
};

export function registerModule(mod: ScenarioModule<BaseState>): void {
  modules[mod.kind] = mod;
}

export function moduleFor(scenario: Pick<Scenario, "kind">): ScenarioModule<BaseState> {
  const m = modules[scenario.kind];
  if (!m) throw new Error(`no simulation module for kind ${scenario.kind}`);
  return m;
}

export const supportedKinds = (): ScenarioKind[] => Object.keys(modules) as ScenarioKind[];
