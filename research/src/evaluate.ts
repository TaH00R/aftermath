/**
 * The whole synthetic evaluation as one deterministic function: the same content, cases, seed and sizes
 * always give the same result. Timing is measured elsewhere (engineering.ts) and kept in its own block.
 */
import { join } from "node:path";
import type { ContentBundle } from "@aftermath/contracts";
import { W_BURDEN, W_REL, fnv1a64 } from "@aftermath/simulation";
import { loadContent } from "@aftermath/simulation/node";
import { authoredStudy } from "./authored.js";
import { crisisOf, interventionOf, loadCases, observe, type Case } from "./cases.js";
import { engineeringChecks, type timing } from "./engineering.js";
import { countBy } from "./metrics.js";
import { BKT_SCALES, GROUPS, LEVELS, bktTrajectories, sensitivityStudy, signalInformation } from "./sensitivity.js";
import { simulatedStudy } from "./simulated.js";

export const SEED = 20261225;

export interface Sizes {
  /** Simulated learners in study 2. */
  learners: number;
  /** Perturbed copies of the parameters per group and level. */
  replicates: number;
  /** Seeded random plans per scenario in the engineering checks. */
  plansPerScenario: number;
}
export const FULL: Sizes = { learners: 20000, replicates: 200, plansPerScenario: 500 };

export function load(root: string): { content: ContentBundle; cases: Case[] } {
  const { bundle: content, errors } = loadContent(join(root, "content"));
  if (errors.length) throw new Error(`content is invalid:\n${errors.join("\n")}`);
  return { content, cases: loadCases(join(root, "research/cases"), content) };
}

export function evaluate(content: ContentBundle, cases: readonly Case[], sizes: Sizes = FULL) {
  const crisis = crisisOf(content);
  const versions = (xs: readonly { id: string; version: number }[]) => Object.fromEntries(xs.map((x) => [x.id, x.version]));
  const results = {
    meta: {
      kind: "Synthetic engineering evaluation. No learner took part. The model's parameters are authored, not fitted.",
      seed: SEED,
      node: process.version,
      content: {
        fingerprint: fnv1a64(JSON.stringify(content)),
        scenarios: versions(content.scenarios),
        concepts: versions(content.concepts),
        interventions: versions(content.interventions),
        assessments: versions(content.assessments),
      },
      cases: { fingerprint: fnv1a64(JSON.stringify(cases)), total: cases.length, byCategory: countBy(cases, (c) => c.category) },
      sizes,
      model: {
        crisis: crisis.id,
        hypotheses: crisis.diagnostics.hypotheses.map((h) => ({ id: h.id, kind: h.kind, label: h.label, prior: h.prior })),
        abstainBelow: crisis.diagnostics.abstainBelow,
        minMargin: crisis.diagnostics.minMargin,
        maxProbes: crisis.diagnostics.maxProbes,
        weights: { relevance: W_REL, burden: W_BURDEN },
        interventions: crisis.interventionIds.map((id) => {
          const i = interventionOf(content, id);
          return { id, kind: i.kind, addresses: i.hypothesisIds, burden: i.burden };
        }),
      },
      perturbation: { groups: GROUPS, levels: LEVELS, bktScales: BKT_SCALES },
    },
    signals: signalInformation(content),
    authored: authoredStudy(content, cases),
    simulated: simulatedStudy(content, SEED, sizes.learners),
    sensitivity: { ...sensitivityStudy(content, cases, SEED, sizes.replicates), bkt: bktTrajectories(content) },
    engineering: engineeringChecks(content, cases.map((c) => observe(content, c.steps)), SEED, sizes.plansPerScenario),
  };
  // One short value to compare two runs by: it covers everything above and nothing in the timing block.
  return { fingerprint: fnv1a64(JSON.stringify(results)), ...results };
}

export type Results = ReturnType<typeof evaluate> & { timing: ReturnType<typeof timing> };
