// Wording that depends on values. Everything here is composed from the model's output and the authored
// content: no sentence is generated, and none of them describes the person, only this task and this evidence.
import type { MasteryEntry, Observation, RankedIntervention, Scenario } from "@aftermath/contracts";
import { moduleFor, type ObjectiveStatus } from "@aftermath/simulation";
import { content } from "../content.js";
import { assessmentById, interventionById } from "../game/session.js";
import { BOARDS } from "./boards/index.js";

export const percent = (p: number): string => `${Math.round(p * 100)}%`;

/** A probability in plain words first. The rounded number is shown beside it and is never a grade. */
export function likelihoodWords(p: number): string {
  if (p >= 0.85) return "very likely";
  if (p >= 0.6) return "more likely than not";
  if (p >= 0.4) return "about as likely as not";
  if (p >= 0.15) return "less likely";
  return "unlikely";
}

/** A coarse band for the evidence about one idea. */
export function masteryBand(m: MasteryEntry): string {
  if (m.n === 0) return "No evidence yet";
  // "Strong" needs more than a high estimate: several pieces of evidence, one of them from independent work.
  if (m.p >= 0.85 && m.n >= 3 && m.nIndependent >= 1) return "Strong evidence that you can use this";
  if (m.p >= 0.6) return "Growing evidence";
  if (m.p >= 0.35) return "Mixed evidence";
  return "Not shown yet";
}

export const countWords = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Where the evidence about one idea came from. Guided play is everything that was neither independent nor hinted. */
export function evidenceCounts(m: MasteryEntry): string {
  const guided = m.n - m.nIndependent - m.nAssisted;
  const parts = [
    m.nIndependent > 0 ? `${m.nIndependent} from work on your own` : "",
    guided > 0 ? `${guided} from the first season and its experiments` : "",
    m.nAssisted > 0 ? `${m.nAssisted} after help` : "",
  ].filter(Boolean);
  return `${countWords(m.n, "piece")} of evidence: ${parts.join(", ")}.${m.n < 3 ? " That is very little to go on." : ""}`;
}

const OP_WORDS = { ">=": "at least", "<=": "at most", "==": "exactly" } as const;
export const objectiveResult = (o: ObjectiveStatus): string => `Result ${o.actual}; the goal is ${OP_WORDS[o.op]} ${o.value}.`;

/** A shared sentence about a season, for a crisis whose run is called something else. */
export const inTerms = (scenario: Pick<Scenario, "kind">, text: string): string => {
  const run = BOARDS[scenario.kind]?.run;
  return run ? text.replace(/season/g, run).replace(/Season/g, run[0]!.toUpperCase() + run.slice(1)) : text;
};

/** One step of a season in words, for the Echo timeline. */
export function actionWords(action: unknown, scenario: Scenario): string {
  const a = action as { type: string; [k: string]: unknown };
  const own = BOARDS[scenario.kind]?.actionWords?.(a, scenario);
  if (own) return own;
  switch (a.type) {
    case "predict": {
      const t = scenario.predictionTargets.find((x) => x.metric === a.metric);
      return `Predicted ${t ? t.label.toLowerCase() : String(a.metric)}: ${String(a.value)} ${t?.unit ?? ""}`.trim();
    }
    case "inspect":
      return `Looked at ${moduleFor(scenario).entities(moduleFor(scenario).init(scenario), scenario).find((e) => e.id === a.target)?.label ?? String(a.target)}`;
    case "step":
      return inTerms(scenario, "Season moved one step");
    case "run":
      return inTerms(scenario, "Season run to the end");
    case "pause":
      return inTerms(scenario, "Season paused");
    case "reset":
      return "Started over";
    default:
      return a.type;
  }
}

/** A metric key in words, for comparing two timelines. Null for keys that repeat another one. */
export function metricWords(key: string, scenario: Scenario): string | null {
  if (/projected/i.test(key)) return null;
  const target = scenario.predictionTargets.find((t) => t.metric === key);
  if (target) return `${target.label} (${target.unit})`;
  return BOARDS[scenario.kind]?.metricWords?.(key, scenario) ?? key;
}

const signalOf = (o: Observation) => {
  for (const s of content.scenarios) {
    const hit = s.diagnostics.signals.find((x) => x.id === o.signalId);
    if (hit) return hit;
  }
  return content.interventions.find((i) => i.expectedObservations.id === o.signalId)?.expectedObservations;
};

const CLAIMED: Record<string, string> = {
  supported: "the readings you cited support them",
  ambiguous: "the readings you cited fit more than one cause",
  unsupported: "the readings you cited do not support at least one of them",
  guess: "at least one had too few readings behind it to check",
};

/** One piece of evidence as a sentence the learner can check against what they did. */
export function evidenceWords(o: Observation): string {
  const help = o.assisted ? ", with help" : "";
  if (o.source === "assessment") {
    const a = assessmentById(o.refId);
    return `${a?.context ?? "A question"}: your first answer ${o.correct ? "matched" : "did not match"} the rubric${help}.`;
  }
  if (o.source === "lab") {
    const i = interventionById(o.refId);
    return `${i?.title ?? "A lab"}: your prediction ${o.correct ? "matched" : "did not match"} what happened.`;
  }
  if (o.source === "prediction") {
    const metric = o.id.split("/prediction/")[1];
    const label = content.scenarios.find((s) => s.id === o.refId)?.predictionTargets.find((t) => t.metric === metric)?.label ?? "Your prediction";
    return `${label}: your prediction was ${o.correct ? "close to" : o.outcome === "over" ? "higher than" : o.outcome === "under" ? "lower than" : "away from"} the result${help}.`;
  }
  if (o.source === "self-report") return `You said: ${(o.outcome ?? "").replaceAll("-", " ")}.`;
  if (o.signalId?.endsWith(".claim")) return `${o.signalId.startsWith("blackout") ? "Your claims before the night" : "Your claims before the season"}: ${CLAIMED[o.outcome ?? ""] ?? "recorded"}${help}.`;
  const s = signalOf(o);
  return `${s?.description.replace(/\.$/, "") ?? "Your plan"}: ${(o.outcome ?? "").replaceAll("-", " ")}${help}.`;
}

/** Why a step is suggested, from the three numbers the director used. */
/** `named`: Archive named a leading explanation. When it abstained, no reason may lean on "the one that fits best". */
export function whySuggested(r: RankedIntervention, named = true): string {
  const tells = r.expectedInfoGainBits >= 0.15;
  const fits = r.relevance >= 0.15 && named;
  const reason =
    tells && fits
      ? "It should help tell the explanations above apart, and it works on the one that fits best so far."
      : tells
        ? "It is the step most likely to tell the explanations above apart."
        : fits
          ? "It works on the explanation that fits best so far."
          : "It is the most useful of the steps that are left.";
  // Burden is an authored relative effort, not a measured time, so no minutes are claimed.
  return `${reason} ${r.burden <= 0.2 ? "It is one of the shorter steps." : r.burden <= 0.35 ? "It is a middle-sized step." : "It is one of the longer steps."}`;
}

const EXCLUDED: Record<string, string> = {
  "already completed": "You have done this one.",
  "skipped for now": "You set this aside. You can still open it.",
  "diagnostic probe limit reached": "Archive has asked enough questions for this crisis. You can still open it.",
  "no representation for the chosen access settings": "Not available in the view you chose.",
};
export const excludedWords = (reason: string): string => EXCLUDED[reason] ?? (reason.startsWith("prerequisite") ? "An earlier idea comes first." : reason);
