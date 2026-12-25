import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ContentBundle, Scenario } from "@aftermath/contracts";
import { loadContent } from "../src/content/node-loader.js";
import { transition } from "../src/engine.js";
import { exchange, type ExchangeState } from "../src/exchange.js";
import { registerModule } from "../src/registry.js";
import type { BaseState, ScenarioModule } from "../src/types.js";

// The registry is not edited by this pack: the module is registered here, before any content is validated.
registerModule(exchange as unknown as ScenarioModule<BaseState>);

const ROOT = resolve(import.meta.dirname, "../../..");
export const STAGED_DIR = join(ROOT, "content-staging/exchange");

/** Live content plus the staged Exchange pack, merged in a temporary folder. content/ itself is never touched. */
export const MERGED_DIR = mkdtempSync(join(tmpdir(), "aftermath-exchange-"));
cpSync(join(ROOT, "content"), MERGED_DIR, { recursive: true });
cpSync(STAGED_DIR, MERGED_DIR, { recursive: true });
process.on("exit", () => rmSync(MERGED_DIR, { recursive: true, force: true }));

const loaded = loadContent(MERGED_DIR);
export const contentErrors = loaded.errors;
export const content: ContentBundle = loaded.bundle;

export function scenario(id: string): Scenario {
  const s = content.scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}`);
  return s;
}

/** Apply actions to an Exchange state, failing loudly on any rejection. */
export function play(s: Scenario, actions: unknown[], from?: ExchangeState): ExchangeState {
  let state = from ?? exchange.init(s);
  for (const a of actions) {
    const r = transition(exchange, s, state, a);
    if (!r.ok) throw new Error(`rejected ${JSON.stringify(a)}: ${r.error.message}`);
    state = r.state;
  }
  return state;
}

/** A whole plan: the percent change after the opening, then loaves, candles and blankets to make. */
export const plan = (percent: number, bread: number, candles: number, blankets: number) => [
  { type: "reprice", percent },
  { type: "produce", goodId: "bread", units: bread },
  { type: "produce", goodId: "candles", units: candles },
  { type: "produce", goodId: "blankets", units: blankets },
];

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}
