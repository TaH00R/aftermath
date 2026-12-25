import { resolve } from "node:path";
import type { ContentBundle, Scenario } from "@aftermath/contracts";
import { loadContent } from "../src/content/node-loader.js";
import { harvest, type HarvestState } from "../src/harvest.js";
import { transition } from "../src/engine.js";

export const CONTENT_DIR = resolve(import.meta.dirname, "../../../content");
const loaded = loadContent(CONTENT_DIR);
export const contentErrors = loaded.errors;
export const content: ContentBundle = loaded.bundle;

export function scenario(id: string): Scenario {
  const s = content.scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}`);
  return s;
}

/** Apply actions to a Harvest state, failing loudly on any rejection. */
export function play(s: Scenario, actions: unknown[], from?: HarvestState): HarvestState {
  let state = from ?? harvest.init(s);
  for (const a of actions) {
    const r = transition(harvest, s, state, a);
    if (!r.ok) throw new Error(`rejected ${JSON.stringify(a)}: ${r.error.message}`);
    state = r.state;
  }
  return state;
}

export const allocate = (a: number, b: number, c: number) => [
  { type: "allocate", fieldId: "A", liters: a },
  { type: "allocate", fieldId: "B", liters: b },
  { type: "allocate", fieldId: "C", liters: c },
];

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}
