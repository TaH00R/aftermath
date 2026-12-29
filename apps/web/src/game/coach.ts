// What to do next, in one line. It reads only the plan and what is given, never the model's projection, so it can say
// how the game is played but not what the answer is.
import type { Scenario } from "@aftermath/contracts";
import { hashState, moduleFor, spent, totalAllocated, type BaseState, type ExchangeState, type HarvestState } from "@aftermath/simulation";

export interface Coach {
  say: string;
  /** Where the next press is: a tool to open (with an object selected in it), or the season itself. */
  go: { label: string; panel: "objects" | "predict"; select?: string } | null;
}

/** Has the player changed anything about the plan? */
export function planned(scenario: Scenario, state: BaseState): boolean {
  if (state.status !== "planning") return true;
  const bare = (s: BaseState): string => hashState({ ...s, predictions: [], inspected: [] });
  return bare(state) !== bare(moduleFor(scenario).init(scenario));
}

export interface Todo {
  id: "plan" | "predict" | "run";
  label: string;
  done: boolean;
}
export const todoFor = (scenario: Scenario, state: BaseState): Todo[] => [
  { id: "plan", label: "Make a plan", done: planned(scenario, state) },
  { id: "predict", label: "Predict the result (optional)", done: state.predictions.length > 0 },
  { id: "run", label: scenario.kind === "blackout" ? "Run the night" : "Run the season", done: state.status === "complete" },
];

const FIRST: Partial<Record<Scenario["kind"], { say: string; label: string; select: string }>> = {
  harvest: { say: "Pick a terrace, then choose how much water it gets.", label: "Start with Terrace A", select: "A" },
  blackout: { say: "The town is dark. Pick a generator, a line or a building to switch it on or off.", label: "Look at a generator", select: "" },
  nexus: { say: "Pick the Fields, the Exchange or the Foundry to share out power and set repairs. You can change them every week.", label: "Start with the pump", select: "fields" },
  exchange: { say: "Pick a stall, then choose how many to make.", label: "Start with a stall", select: "" },
};

export function coachFor(scenario: Scenario, state: BaseState): Coach {
  const night = scenario.kind === "blackout";
  if (state.status === "complete") return { say: "It is over. Look at which goals you met, and why.", go: null };
  if (state.kind === "nexus" && (state.status === "running" || planned(scenario, state)))
    return { say: state.tick === 0 ? "Press Run one week, and see what changed." : "See what changed. You can move power or repairs now, then run the next week.", go: null };
  if (state.status === "running") return { say: `Watch what happens. You can pause at any time.`, go: null };
  const first = FIRST[scenario.kind];
  if (first && !planned(scenario, state)) {
    const objects = moduleFor(scenario).entities(state, scenario);
    const start = first.select || (state as ExchangeState).goods?.[0]?.id || (state as unknown as { generators?: { id: string }[] }).generators?.[0]?.id || objects[0]!.id;
    return { say: first.say, go: { label: first.label, panel: "objects", select: start } };
  }
  if (state.kind === "harvest") {
    const s = state as HarvestState;
    const left = s.reservoir.initial - totalAllocated(s);
    if (left > 0) return { say: `${left} litres of water are still in the reservoir. Give them out, or keep some and run the season.`, go: null };
  }
  if (state.kind === "exchange") {
    const s = state as ExchangeState;
    const left = s.budget.initial - spent(s);
    if (left > s.budget.reserve) return { say: `${left} credits are left, and the council wants ${s.budget.reserve} kept back. The Market board sets the price after the opening.`, go: null };
  }
  if (state.predictions.length === 0) return { say: `What do you think will happen? A prediction makes the result easier to learn from.`, go: { label: "Make a prediction", panel: "predict" } };
  return { say: `Your plan is ready. Press Run the ${night ? "night" : "season"} when you are.`, go: null };
}
