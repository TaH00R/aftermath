import { join, resolve } from "node:path";
import type { ContentBundle, Scenario } from "@aftermath/contracts";
import { blackout, type BlackoutState } from "../src/blackout.js";
import { loadContent } from "../src/content/node-loader.js";
import { transition } from "../src/engine.js";

const ROOT = resolve(import.meta.dirname, "../../..");

const loaded = loadContent(join(ROOT, "content"));
export const contentErrors = loaded.errors;
export const content: ContentBundle = loaded.bundle;

export function scenario(id: string): Scenario {
  const s = content.scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}: ${contentErrors.join("; ")}`);
  return s;
}

/** Apply actions to a Blackout state, failing loudly on any rejection. */
export function play(s: Scenario, actions: readonly unknown[], from?: BlackoutState): BlackoutState {
  let state = from ?? blackout.init(s);
  for (const a of actions) {
    const r = transition(blackout, s, state, a);
    if (!r.ok) throw new Error(`rejected ${JSON.stringify(a)}: ${r.error.message}`);
    state = r.state;
  }
  return state;
}

const bridge = (lineId: string) => ({ type: "bridge", lineId });
const close = (lineId: string) => ({ type: "closeLine", lineId });
const dispatch = (generatorId: string, kw: number) => ({ type: "dispatch", generatorId, kw });
const shed = (loadId: string) => ({ type: "shed", loadId });

/**
 * One plan per way of thinking, for each scenario. Each misconception plan is the sound plan with only the
 * decision that the misconception governs changed, so its failure can be traced to that one idea:
 *   energyIsPower   the store's kWh are read as kW, so the store-limited generator runs at its full capacity
 *   symptomIsCause  the spare link goes on the intact line next to the dark critical load, not on the failed line before it
 *   moreGeneration  every generator is connected and raised to its capacity; the failed line is left as it is
 */
export const PLANS = {
  blackout: {
    sound: [bridge("L2"), close("L4"), dispatch("G2", 20), shed("homes")],
    energyIsPower: [bridge("L2"), close("L4"), dispatch("G2", 40), shed("homes")],
    symptomIsCause: [bridge("L3"), close("L4"), dispatch("G2", 20), shed("homes")],
    moreGeneration: [close("L4"), dispatch("G1", 50), dispatch("G2", 40)],
  },
  "blackout-retry": {
    sound: [bridge("L3"), close("L5"), dispatch("G2", 30), shed("homes")],
    energyIsPower: [bridge("L3"), close("L5"), dispatch("G2", 50), shed("homes")],
    symptomIsCause: [bridge("L4"), close("L5"), dispatch("G2", 30), shed("homes")],
    moreGeneration: [close("L5"), dispatch("G1", 45), dispatch("G2", 50)],
  },
} as const;
export const MISCONCEPTION_PLANS = ["energyIsPower", "symptomIsCause", "moreGeneration"] as const;

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}
