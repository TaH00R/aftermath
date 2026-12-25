import type { Cause, ContentBundle, Scenario } from "@aftermath/contracts";
import { resolveBundle, type RawBundle } from "@aftermath/simulation";
import { rawCauses, rawContent } from "@content";

/** The authored curriculum, bundled with the app so play never depends on a server. */
export const content: ContentBundle = resolveBundle(rawContent as unknown as RawBundle);

/** What a learner can claim is holding an object back. */
export const causes = rawCauses as Cause[];

export function scenarioById(id: string): Scenario {
  const s = content.scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`unknown scenario ${id}`);
  return s;
}
