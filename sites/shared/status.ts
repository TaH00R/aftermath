// What is actually built. Every site variation renders this list as written.
// Maintained by the integrator from PROGRESS.md: nothing is "built" without a passing test.
export type BuildState = "built" | "in-progress" | "planned";

export interface StatusItem {
  label: string;
  state: BuildState;
  note: string;
}

export const STATUS: StatusItem[] = [
  { label: "Deterministic Harvest simulation", state: "built", note: "Seeded, integer units, replay and fork reproduce the same state hash." },
  { label: "Knowledge tracing and barrier hypotheses", state: "built", note: "Bayesian updates with authored parameters; abstains when evidence is thin." },
  { label: "Information-gain director", state: "built", note: "Ranks interventions by expected information gain, relevance and burden." },
  { label: "Playable Harvest crisis in 3D and in structured text", state: "in-progress", note: "Both views will issue the same commands to the same engine." },
  { label: "Blackout and Exchange crises", state: "planned", note: "Designed in the curriculum; not yet implemented." },
  { label: "Study with learners", state: "planned", note: "A protocol is written. No participants have been recruited and there are no results." },
  { label: "Accessibility audit", state: "planned", note: "Target is WCAG 2.2 AA. No conformance is claimed and no assistive technology has been tested yet." },
];

export const STATE_LABEL: Record<BuildState, string> = { built: "Built and tested", "in-progress": "In progress", planned: "Planned" };
/** Non-colour symbol for each state. */
export const STATE_SYMBOL: Record<BuildState, string> = { built: "●", "in-progress": "◆", planned: "○" };

