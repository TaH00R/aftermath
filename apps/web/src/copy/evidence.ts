// Evidence in plain words. One Observation becomes a sentence the learner can check against what they did,
// and one concept's MasteryEntry becomes a coarse band with its evidence and an honest note on uncertainty.
// Pure functions over the engine's types and the authored content. No number here is invented: counts and
// estimates come from the entry, labels and units from the content.
import type { Assessment, ContentBundle, MasteryEntry, Observation, Signal } from "@aftermath/contracts";
import { aboutPercent } from "./archive.js";
import { amount, count, en, HONESTY_LINE, list, num, quote, type Band, type Support } from "./en.js";

// ------------------------------------------------------------------ one observation as a sentence

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"] as const;

/** The attempt behind a season's evidence. Its id starts `${scenarioId}#${n}/` (engine, evidence.ts). */
function attemptOf(o: Observation): { scenarioId: string; n: number } | null {
  const m = /^(.+)#(\d+)\//.exec(o.id);
  return m ? { scenarioId: m[1]!, n: Number(m[2]) } : null;
}

/** "In your first season", "In the retry season". The sentence goes on with what was done. */
function seasonPhrase(o: Observation, content: ContentBundle): string {
  const a = attemptOf(o);
  if (!a) return "In this season";
  const nth = ORDINALS[a.n - 1];
  if (content.scenarios.find((s) => s.id === a.scenarioId)?.independent) {
    return a.n === 1 ? "In the retry season" : nth ? `In your ${nth} try at the retry season` : `In try ${a.n} at the retry season`;
  }
  return nth ? `In your ${nth} season` : `In season ${a.n}`;
}

/**
 * What each outcome of a plan signal means the learner did, written to follow "In your first season".
 * Each clause restates the rule the engine used to classify the plan (harvest.ts, `harvestSignals`), so it
 * can be checked against the plan. A signal or outcome missing here falls back to the authored description.
 * The compost clauses hold while a scenario has a terrace that is short of nutrients, as both Harvest seasons do.
 */
const PLAN_CLAUSES: Record<string, string> = {
  "harvest.allocation:proportional": "you shared the water in proportion to what each terrace needs",
  "harvest.allocation:equal": "you shared the water equally",
  "harvest.allocation:over-demand": "you gave at least one terrace more water than it needs",
  "harvest.allocation:under-total": "you left more than a tenth of the usable water unallocated",
  "harvest.allocation:other": "your water plan fits none of the patterns I look for",
  "harvest.compost:limiting-field": "you put most of the compost where the soil is short of nutrients",
  "harvest.compost:spread": "you spread the compost over two or more terraces",
  "harvest.compost:none": "you used no compost",
  "harvest.compost:other": "you put all the compost on one terrace that is not short of nutrients",
};

/** What the learner said, by self-report signal and outcome. */
const SELF_REPORTS: Record<string, string> = {
  "self.clarity:clear": "You told me that nothing got in the way in that season.",
  "self.clarity:instructions-unclear": "You told me that the instructions were unclear.",
  "self.clarity:controls-hard": "You told me that the controls were hard to use.",
  "self.clarity:unsure": "You told me that you were not sure what got in the way.",
  "self.controls:easier": "You told me that entering amounts in number fields was easier.",
  "self.controls:same": "You told me that entering amounts in number fields was about the same.",
  "self.controls:harder": "You told me that entering amounts in number fields was harder.",
};

const ROLE_LEAD: Record<Assessment["role"], (context: string) => string> = {
  baseline: (c) => `Before the first season, on ${quote(c)},`,
  probe: (c) => `In the check question ${quote(c)},`,
  retry: (c) => `In the retry question ${quote(c)},`,
  transfer: (c) => `In the transfer problem ${quote(c)},`,
  post: (c) => `In the last questions, on ${quote(c)},`,
};

const key = (o: Observation): string => `${o.signalId ?? ""}:${o.outcome ?? ""}`;
const spaced = (id: string): string => id.replaceAll("-", " ");

function signalOf(o: Observation, content: ContentBundle): Signal | undefined {
  for (const s of content.scenarios) {
    const hit = s.diagnostics.signals.find((x) => x.id === o.signalId);
    if (hit) return hit;
  }
  return content.interventions.find((i) => i.expectedObservations.id === o.signalId)?.expectedObservations;
}

/** An answer as the learner gave it, with its unit or its option label. Null when it cannot be shown faithfully. */
export function answerText(a: Assessment, answer: unknown): string | null {
  const v = a.answerValidator;
  const asNumber = (x: unknown): number => (typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? Number(x) : NaN);
  if (v.type === "numeric") {
    const n = asNumber(answer);
    return Number.isFinite(n) ? amount(n, v.unit) : null;
  }
  if (v.type === "choice") {
    const option = v.options.find((x) => x.id === answer);
    return option ? quote(option.label) : null;
  }
  const xs = Array.isArray(answer) ? answer.map(asNumber) : [];
  return xs.length > 0 && xs.every(Number.isFinite) ? `${list(xs.map(num))} ${v.unit}` : null;
}

/** Why a season's evidence counts as assisted: the id shows a repeat; otherwise a hint was asked for. */
function assistedSeason(o: Observation): string {
  return (attemptOf(o)?.n ?? 1) > 1 ? " You had seen this season explained by then, so I count it as assisted." : " You had asked for a hint by then, so I count it as assisted.";
}

/**
 * One piece of evidence as a sentence the learner can check against what they did:
 * "In your first season you shared the water equally."
 * It says what was seen and nothing about the person. Whether it shows an idea in use is `evidenceLine`'s job.
 */
export function describeObservation(o: Observation, content: ContentBundle): string {
  switch (o.source) {
    case "gameplay-signal": {
      const season = seasonPhrase(o, content);
      const clause = PLAN_CLAUSES[key(o)];
      if (clause) return `${season} ${clause}.${o.assisted ? assistedSeason(o) : ""}`;
      const about = signalOf(o, content)?.description.replace(/\.$/, "");
      const seen = o.outcome ? quote(spaced(o.outcome)) : "nothing I can name";
      return `${season}, ${about ? `under ${quote(about)}, ` : ""}I recorded ${seen}.${o.assisted ? assistedSeason(o) : ""}`;
    }
    case "prediction": {
      const metric = o.id.split("/prediction/")[1];
      const label = content.scenarios.find((s) => s.id === o.refId)?.predictionTargets.find((t) => t.metric === metric)?.label;
      const how = o.correct ? "was close to the result" : o.outcome === "over" ? "was higher than the result" : o.outcome === "under" ? "was lower than the result" : "was not close to the result";
      return `${seasonPhrase(o, content)} your prediction${label ? ` for ${quote(label)}` : ""} ${how}.${o.assisted ? assistedSeason(o) : ""}`;
    }
    case "assessment": {
      const a = content.assessments.find((x) => x.id === o.refId);
      const fits = o.correct ? "consistent with the rubric" : "not consistent with the rubric yet";
      const helped = o.assisted ? " A hint or a worked example came first, so I count it as assisted." : "";
      if (!a) return `On a question that is not in this build, your first answer was ${fits}.${helped}`;
      const given = answerText(a, o.answer);
      return given
        ? `${ROLE_LEAD[a.role](a.context)} you answered ${given}. That is ${fits}.${helped}`
        : `${ROLE_LEAD[a.role](a.context)} your first answer was ${fits}.${helped}`;
    }
    case "lab": {
      const i = content.interventions.find((x) => x.id === o.refId);
      const where = i ? `In the lab ${quote(i.title)},` : "In a lab that is not in this build,";
      const option = i?.lab?.prediction.options.find((x) => x.id === o.outcome);
      return option
        ? `${where} you predicted ${quote(option.label)} before the experiment ran. ${o.correct ? "The experiment agreed." : "The experiment showed something else."}`
        : `${where} your prediction ${o.correct ? "matched" : "did not match"} what the experiment showed.`;
    }
    case "self-report":
      return SELF_REPORTS[key(o)] ?? (o.outcome ? `You told me: ${quote(spaced(o.outcome))}.` : "You told me something I have no words for.");
  }
}

/** How much support was around a piece of evidence. */
export function supportOf(o: Pick<Observation, "assisted" | "independent">): Support {
  return o.assisted ? "assisted" : o.independent ? "independent" : "available";
}

export interface EvidenceLine {
  id: string;
  sentence: string;
  support: Support;
  supportLabel: string;
  /** What it shows about an idea. Null for evidence that bears only on Archive's reading of the crisis. */
  shows: boolean | null;
  showsLabel: string | null;
}

/** One row of evidence for the review and for Mirror: the sentence, the support around it, and what it shows. */
export function evidenceLine(o: Observation, content: ContentBundle): EvidenceLine {
  const support = supportOf(o);
  const shows = typeof o.correct === "boolean" && o.conceptIds.length > 0 ? o.correct : null;
  return {
    id: o.id,
    sentence: describeObservation(o, content),
    support,
    supportLabel: en.mirror.support[support],
    shows,
    showsLabel: shows === null ? null : shows ? "Shows the idea in use" : "Does not show the idea in use",
  };
}

// ------------------------------------------------------------------ one concept's evidence as a band

/**
 * Where the bands begin, on the model's running estimate. Set by hand, like the model's own parameters.
 * "Demonstrated" needs more than a high estimate: at least one correct answer given without support.
 */
export const BAND_STEPS = { demonstrated: 0.85, developing: 0.6 } as const;

/** The entry's observations, oldest first. The log is needed because the entry does not keep `independent`. */
function evidenceOf(m: MasteryEntry, log: readonly Observation[]): Observation[] {
  const byId = new Map(log.map((o) => [o.id, o]));
  return m.history.flatMap((h) => byId.get(h.obsId) ?? []);
}

/** The coarse band for one idea. Missing evidence is "No evidence yet", never a low band. */
export function masteryBand(m: MasteryEntry, log: readonly Observation[]): Band {
  if (m.n === 0) return "none";
  const unsupported = evidenceOf(m, log).some((o) => o.correct === true && supportOf(o) === "independent");
  if (m.p >= BAND_STEPS.demonstrated && unsupported) return "demonstrated";
  return m.p >= BAND_STEPS.developing ? "developing" : "forming";
}

export interface MasterySummary {
  conceptId: string;
  /** The authored title and summary of the idea. */
  title: string;
  summary: string;
  band: Band;
  bandLabel: string;
  bandMeaning: string;
  /** "3 pieces of evidence: 1 independent, 1 with support available and 1 assisted. 2 of them show the idea in use." */
  counts: string;
  evidence: EvidenceLine[];
  /** How sure this is, in order. Always ends with the honesty line. */
  uncertainty: string[];
  /** The rounded estimate, for "Show the numbers". */
  estimate: string;
}

/** One idea for Mirror: the band, the evidence behind it, and an honest note on how little it may rest on. */
export function summariseMastery(m: MasteryEntry, log: readonly Observation[], content: ContentBundle): MasterySummary {
  const concept = content.concepts.find((c) => c.id === m.conceptId);
  const band = masteryBand(m, log);
  const seen = evidenceOf(m, log);
  const available = m.n - m.nIndependent - m.nAssisted;
  const parts = [m.nIndependent > 0 && `${m.nIndependent} independent`, available > 0 && `${available} with support available`, m.nAssisted > 0 && `${m.nAssisted} assisted`].filter(
    (x): x is string => typeof x === "string",
  );
  const showing =
    m.nCorrect === m.n
      ? m.n === 1 ? "It shows the idea in use." : "All of them show the idea in use."
      : m.nCorrect === 0
        ? m.n === 1 ? "It does not show the idea in use." : "None of them shows the idea in use."
        : `${m.nCorrect} of them ${m.nCorrect === 1 ? "shows" : "show"} the idea in use.`;

  const uncertainty: string[] = [];
  if (m.n === 0) uncertainty.push("Nothing has tested this idea yet. No evidence is not a mark against anything.");
  else if (m.n === 1) uncertainty.push("This rests on 1 piece of evidence. One piece can mislead in either direction.");
  else if (m.n === 2) uncertainty.push("This rests on 2 pieces of evidence. That is still very little.");
  else uncertainty.push(`This rests on ${count(m.n, "piece")} of evidence.`);
  if (m.n > 0 && m.nIndependent === 0) uncertainty.push("None of it comes from work without support, so it cannot show the idea in independent use yet.");
  if (m.nCorrect > 0 && m.nCorrect < m.n) uncertainty.push("The pieces do not all point the same way.");
  if (band === "developing" && m.p >= BAND_STEPS.demonstrated) {
    uncertainty.push(`The estimate is high. The band stays at ${quote(en.mirror.bands.developing)} until a correct answer comes without support.`);
  }
  uncertainty.push(HONESTY_LINE, "The cut-offs between the bands were set by hand too.");

  return {
    conceptId: m.conceptId,
    title: concept?.title ?? m.conceptId,
    summary: concept?.summary ?? "",
    band,
    bandLabel: en.mirror.bands[band],
    bandMeaning: en.mirror.bandMeaning[band],
    counts: m.n === 0 ? "No evidence yet." : `${count(m.n, "piece")} of evidence: ${list(parts)}. ${showing}`,
    evidence: seen.map((o) => evidenceLine(o, content)),
    uncertainty,
    estimate:
      m.n === 0
        ? `The model's starting estimate for this idea is ${aboutPercent(m.p)}. Nothing has moved it yet.`
        : `The model's running estimate for this idea is ${aboutPercent(m.p)}, from ${count(m.n, "piece")} of evidence.${concept ? ` It started at ${aboutPercent(concept.bkt.prior)}.` : ""}`,
  };
}
