// The objects of a crisis as both presentations see them: what each is called, what can be measured on it and
// which commands act on it. Names and measurements come from the engine, so the 3D scene, its object list and
// the text view cannot disagree. Where an object stands in a scene belongs to that scene, not to this file.
import type { Cause, Scenario, ScenarioKind } from "@aftermath/contracts";
import { transition } from "./engine.js";
import { moduleFor } from "./registry.js";
import type { BaseState, Entity } from "./types.js";

/** The commands that act on each kind of object while planning. A kind that is absent can only be inspected. */
export const OBJECT_ACTIONS: Partial<Record<ScenarioKind, Readonly<Record<string, readonly string[]>>>> = {
  harvest: { field: ["allocate", "compost"] },
  blackout: { generator: ["dispatch"], line: ["openLine", "closeLine", "bridge"], load: ["serve", "shed"] },
  exchange: { good: ["produce"], market: ["reprice"] },
  nexus: { pump: ["share"], market: ["share"], grid: ["repairs"] },
};

export interface CrisisObject extends Entity {
  /** Command types that can be sent for this object now. Empty once the run has started. */
  actions: readonly string[];
}

export const objectsOf = (scenario: Scenario, state: BaseState): CrisisObject[] =>
  moduleFor(scenario)
    .entities(state, scenario)
    .map((e) => ({ ...e, actions: state.status === "planning" ? (OBJECT_ACTIONS[scenario.kind]?.[e.kind] ?? []) : [] }));

export const causesFor = (causes: readonly Cause[], scenario: Pick<Scenario, "kind">, objectKind: string): Cause[] =>
  causes.filter((c) => c.kind === scenario.kind && c.objectKind === objectKind);

/** Checks that need the engine: every cause names objects and measurements that its crises really have. */
export function validateCauses(causes: readonly Cause[], scenarios: readonly Scenario[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const c of causes) {
    if (seen.has(c.id)) errors.push(`cause ${c.id}: duplicate id`);
    seen.add(c.id);
  }
  for (const s of scenarios) {
    const mod = moduleFor(s);
    const start = mod.init(s);
    // Some measurements exist only once the run has started.
    const entities = [start, transition(mod, s, start, { type: "run" }).state].flatMap((state) => mod.entities(state, s));
    const kinds = new Set(entities.map((e) => e.kind));
    const measured = new Set(entities.flatMap((e) => e.facts.map((f) => `${e.kind}/${f.label}`)));
    const own = causes.filter((c) => c.kind === s.kind);
    if (own.length === 0) errors.push(`scenario ${s.id}: no causes are authored for ${s.kind}`);
    for (const c of own) {
      if (!kinds.has(c.objectKind)) errors.push(`cause ${c.id}: ${s.id} has no object of kind ${c.objectKind}`);
      for (const r of c.readings) if (!measured.has(`${r.objectKind}/${r.label}`)) errors.push(`cause ${c.id}: ${s.id} has no measurement "${r.label}" on a ${r.objectKind}`);
      const used = !c.test ? [] : c.test.type === "compare" ? [c.test.left, c.test.right] : "label" in c.test ? [c.test.label] : [];
      for (const label of used) if (!c.readings.some((r) => r.objectKind === c.objectKind && r.label === label)) errors.push(`cause ${c.id}: its test uses "${label}", which is not among its readings`);
    }
  }
  return errors;
}
