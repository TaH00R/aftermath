import type { Cause, ContentBundle, Scenario } from "@aftermath/contracts";
import { cityScenario, makeVariant, nexus, registerModule, resolveBundle, type BaseState, type RawBundle, type ScenarioModule } from "@aftermath/simulation";
import { rawCauses, rawContent } from "@content";

/** The authored curriculum, bundled with the app so play never depends on a server. */
export const content: ContentBundle = resolveBundle(rawContent as unknown as RawBundle);

/** What a learner can claim is holding an object back. */
export const causes = rawCauses as Cause[];

// The finale runs in the app only: see the note at the top of its module.
registerModule(nexus as unknown as ScenarioModule<BaseState>);

const made = new Map<string, Scenario>();
/** A crisis by id: an authored one, a practice one made from its seed (`harvest~7`), or the finale with its start (`city~900~45~110`). */
export function scenarioById(id: string): Scenario {
  const authored = content.scenarios.find((x) => x.id === id);
  if (authored) return authored;
  let s = made.get(id) ?? cityScenario(id);
  const [baseId, seed] = id.split("~");
  const base = content.scenarios.find((x) => x.id === baseId && !x.variantOf);
  if (!s && base && /^[1-9]\d{0,5}$/.test(seed ?? "") && id === `${baseId}~${seed}`) s = makeVariant(base, Number(seed)).scenario;
  if (!s) throw new Error(`unknown scenario ${id}`);
  made.set(id, s);
  return s;
}
