import type { ContentBundle, Scenario } from "@aftermath/contracts";

type RawScenario = Partial<Scenario> & { id: string };

/** Resolve `variantOf`: a variant inherits every top-level field it does not override. */
export function resolveVariants(raw: RawScenario[]): Scenario[] {
  const byId = new Map(raw.map((s) => [s.id, s]));
  const resolve = (s: RawScenario, seen: string[] = []): Scenario => {
    if (!s.variantOf) return s as Scenario;
    if (seen.includes(s.id)) throw new Error(`variantOf cycle at ${s.id}`);
    const base = byId.get(s.variantOf);
    if (!base) throw new Error(`scenario ${s.id}: variantOf ${s.variantOf} not found`);
    return { ...resolve(base, [...seen, s.id]), ...s } as Scenario;
  };
  return raw.map((s) => resolve(s));
}

export interface RawBundle {
  concepts: ContentBundle["concepts"];
  scenarios: RawScenario[];
  misconceptions: ContentBundle["misconceptions"];
  interventions: ContentBundle["interventions"];
  assessments: ContentBundle["assessments"];
}

export const resolveBundle = (raw: RawBundle): ContentBundle => ({ ...raw, scenarios: resolveVariants(raw.scenarios) });
