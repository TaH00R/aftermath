// What Archive says about the learner model's output. Archive is not a chatbot: nothing here generates
// language. Each function picks fixed sentences and fills them with the engine's output and the authored
// content, so the same input always gives the same words and no number is invented.
//
// Archive speaks in the first person about this task and this evidence. It never describes the person.
// Wording rules and examples: docs/design/voice.md.
import type { Diagnosis, DiagnosticModel, Hypothesis, Intervention, RankedIntervention } from "@aftermath/contracts";
import { W_BURDEN, W_REL, type DirectorResult } from "@aftermath/simulation";
import { count, en, list, quote } from "./en.js";

// ------------------------------------------------------------------ probabilities in plain words

/**
 * Where one likelihood word ends and the next begins, highest first. These cut-offs are wording choices
 * set by hand. They sit either side of the content's own thresholds (0.55 to name an explanation), so a
 * named explanation always reads "more likely than not" or stronger.
 */
export const LIKELIHOOD_STEPS = [
  [0.9, "very likely"],
  [0.75, "likely"],
  [0.55, "more likely than not"],
  [0.45, "about as likely as not"],
  [0.3, "less likely than not"],
  [0.1, "unlikely"],
] as const;

/** A probability must be a number. A sentence about a missing one would be a made-up claim, so this throws. */
function unit(p: number): number {
  if (!Number.isFinite(p)) throw new RangeError("probability is not a number");
  return Math.min(1, Math.max(0, p));
}

/** A probability as plain words. Words come first everywhere; the number is offered beside them. */
export function likelihoodWords(p: number): string {
  const x = unit(p);
  return LIKELIHOOD_STEPS.find(([from]) => x >= from)?.[1] ?? "very unlikely";
}

/** The rounded number that goes with the words: "about 72%". Never shown alone, and never as a grade. */
export function aboutPercent(p: number): string {
  const pct = Math.round(unit(p) * 100);
  return pct < 1 ? "under 1%" : pct > 99 ? "over 99%" : `about ${pct}%`;
}

/** Words with the number: "more likely than not (about 72%)". */
export const likelihood = (p: number): string => `${likelihoodWords(p)} (${aboutPercent(p)})`;

// ------------------------------------------------------------------ a line for a diagnosis

/**
 * Why Archive holds back, or what it leans towards.
 * thin: too little evidence. low: no explanation is likely enough. close: two are too near each other.
 * unfit: the catch-all explanation leads. leaning: one misconception or barrier is clearly ahead.
 * sound: the evidence fits sound reasoning.
 */
export type Stance = "thin" | "low" | "close" | "unfit" | "leaning" | "sound";

export interface Reading {
  stance: Stance;
  /** True when Archive names no explanation. Always equal to the diagnosis's own `abstain`. */
  abstains: boolean;
  /** One sentence that stands alone. Also what the live region announces. */
  headline: string;
  /** The rest of what Archive says, in order. */
  detail: string[];
}

/**
 * The engine abstains below this many pieces of evidence (hypotheses.ts, `diagnose`). The content does not
 * carry the number, so it is repeated here; a test holds the two together.
 */
export const MIN_EVIDENCE = 2;

const hypothesis = (model: DiagnosticModel, id: string | undefined): Hypothesis | undefined => model.hypotheses.find((h) => h.id === id);
/** A hypothesis by its authored label, quoted. An id the model does not know is shown as it is, so nothing is hidden. */
const named = (model: DiagnosticModel, id: string): string => quote(hypothesis(model, id)?.label ?? id);

/**
 * The stance behind a diagnosis. The diagnosis says whether the engine abstained; which of its reasons
 * applied is worked out here in the engine's own order, because the engine reports the reason only as a sentence.
 * `evidenceCount` is `posteriorFor(content, learner, scenario).evidence`.
 */
export function stanceOf(d: Diagnosis, model: DiagnosticModel, evidenceCount: number): Stance {
  const lead = d.leading;
  if (!d.abstain) return hypothesis(model, lead?.id)?.kind === "sound" ? "sound" : "leaning";
  if (evidenceCount < MIN_EVIDENCE) return "thin";
  if (!lead || lead.p < model.abstainBelow) return "low";
  if (d.runnerUp && lead.p - d.runnerUp.p < model.minMargin) return "close";
  return "unfit";
}

/** "“A” is unlikely (about 12%) and “B” is unlikely (about 11%)", or "Each is ..." when both read the same. */
function pairLine(model: DiagnosticModel, a: { id: string; p: number }, b: { id: string; p: number }): string {
  return likelihood(a.p) === likelihood(b.p)
    ? `Each is ${likelihood(a.p)}.`
    : `${named(model, a.id)} is ${likelihood(a.p)} and ${named(model, b.id)} is ${likelihood(b.p)}.`;
}

/**
 * What Archive says about a diagnosis: that it cannot tell yet, for each of the engine's reasons, or which
 * explanation it leans towards and how sure it is. Hypothesis labels and their plain descriptions are the
 * authored ones.
 */
export function readDiagnosis(d: Diagnosis, model: DiagnosticModel, evidenceCount: number): Reading {
  const stance = stanceOf(d, model, evidenceCount);
  const lead = d.leading;
  const next = d.runnerUp;
  const third = d.ranked[2];
  const leadPlain = hypothesis(model, lead?.id)?.plain;
  const say = (headline: string, ...detail: (string | undefined | false)[]): Reading => ({
    stance,
    abstains: d.abstain,
    headline,
    detail: detail.filter((x): x is string => typeof x === "string" && x.length > 0),
  });

  if (stance === "thin") {
    return evidenceCount === 0
      ? say("I have seen nothing from this crisis yet, so I have no reading of it.")
      : say(
          `I cannot tell yet. I have ${count(evidenceCount, "piece")} of evidence from this crisis, and so little can point the wrong way.`,
          "Every explanation below is still open.",
        );
  }
  // A crisis with no hypotheses at all. The content schema forbids it; saying so beats a broken sentence.
  if (!lead) return say("I cannot tell yet. I have no explanations to weigh for this crisis.");
  const kind = hypothesis(model, lead.id)?.kind;

  switch (stance) {
    case "low": {
      if (kind === "uncertain") return say("I cannot tell yet. What I saw does not fit any of the explanations well.", leadPlain);
      // Two explanations stand apart from the rest when they are near each other and the third is well behind.
      const pair = next && lead.p - next.p < model.minMargin && next.p - (third?.p ?? 0) >= model.minMargin;
      return pair
        ? say(`I cannot tell yet. Two explanations fit what I saw about equally well: ${named(model, lead.id)} and ${named(model, next.id)}.`, pairLine(model, lead, next))
        : say("I cannot tell yet. No explanation is likely enough on what I have seen.", `The nearest is ${named(model, lead.id)}, and it is ${likelihood(lead.p)}.`);
    }
    case "close":
      // `stanceOf` returns "close" only when there is a runner-up.
      return say(`I cannot tell yet. ${named(model, lead.id)} is ahead, and ${named(model, next!.id)} is too close behind it for me to choose.`, pairLine(model, lead, next!));
    case "unfit":
      return say("What I saw does not fit any of the explanations I track.", leadPlain, `That is ${likelihood(lead.p)}.`);
    case "sound":
      return say(`What I saw fits ${named(model, lead.id)}.`, leadPlain, `That is ${likelihood(lead.p)}.`);
    case "leaning":
      return say(
        `My reading leans towards one explanation: ${named(model, lead.id)}.`,
        leadPlain,
        next ? `That is ${likelihood(lead.p)}. The next explanation, ${named(model, next.id)}, is ${likelihood(next.p)}.` : `That is ${likelihood(lead.p)}.`,
        kind === "barrier" && "If that is what happened, the problem is on the game's side.",
        "This reading rests on what I saw in this crisis. More evidence can change it.",
      );
  }
}

/** One explanation Archive is weighing. */
export interface Weighed {
  id: string;
  label: string;
  /** The authored plain description. Empty when the model does not know the id. */
  plain: string;
  kind: Hypothesis["kind"] | null;
  /** "“Equal shares seem fair”: more likely than not." */
  line: string;
  /** The same with the number: "“Equal shares seem fair”: more likely than not (about 72%)." */
  lineWithNumber: string;
}

/** Every explanation in the diagnosis, most likely first, in plain words. */
export function weigh(d: Diagnosis, model: DiagnosticModel): Weighed[] {
  return d.ranked.map(({ id, p }) => {
    const h = hypothesis(model, id);
    return {
      id,
      label: h?.label ?? id,
      plain: h?.plain ?? "",
      kind: h?.kind ?? null,
      line: `${named(model, id)}: ${likelihoodWords(p)}.`,
      lineWithNumber: `${named(model, id)}: ${likelihood(p)}.`,
    };
  });
}

/** When Archive names an explanation and when it holds back, from the content's own thresholds. */
export function abstainRule(model: DiagnosticModel): string[] {
  const pct = (x: number) => `${Math.round(x * 100)}`;
  return [
    "I name an explanation only when three things hold.",
    "I have more than one piece of evidence from the crisis.",
    `One explanation is at least ${pct(model.abstainBelow)}% likely.`,
    `It is at least ${pct(model.minMargin)} points ahead of the next one.`,
    "Otherwise I say that I cannot tell.",
    `I suggest at most ${count(model.maxProbes, "lab or check question", "labs or check questions")} in one crisis.`,
    "These limits were set by hand.",
  ];
}

/** What changed after new evidence. */
export function shiftLine(before: Reading, after: Reading): string {
  return before.stance === after.stance && before.headline === after.headline ? "My reading is the same." : `My reading has changed. ${after.headline}`;
}

// ------------------------------------------------------------------ why a step is suggested

/** Expected information gain, in bits, from which Archive says "a good deal" or "something". Set by hand. */
export const INFO_STEPS = { much: 0.15, some: 0.05 } as const;
/** Relevance from which a step "bears directly" or "bears partly" on what is being weighed. Set by hand. */
export const RELEVANCE_STEPS = { direct: 0.3, partly: 0.1 } as const;
/** Authored burden up to which a step "asks little" or "asks a moderate effort". Set by hand. */
export const BURDEN_STEPS = { little: 0.2, moderate: 0.3 } as const;

export interface Reason {
  /** Ordinary sentences: what the result would tell Archive, what the step bears on, and what it asks. */
  lines: string[];
  /** The director's numbers behind them, for "Show the numbers". */
  numbers: string[];
}

/**
 * Why a step is suggested, from the three things the director scored: expected information gain,
 * relevance and burden. The information and relevance sentences come in the order of their weight in the
 * score; the effort sentence is always last.
 * `all` is the director's full ranking, used to say when no other open step would tell Archive more.
 */
export function suggestionReason(r: RankedIntervention, step: Pick<Intervention, "kind" | "hypothesisIds">, all: readonly RankedIntervention[], model: DiagnosticModel): Reason {
  const ig = r.expectedInfoGainBits;
  const others = all.filter((x) => x.eligible && x.interventionId !== r.interventionId);
  const most = r.eligible && ig >= INFO_STEPS.some && others.length > 0 && others.every((x) => x.expectedInfoGainBits <= ig);
  const info =
    `The result would tell me ${ig >= INFO_STEPS.much ? "a good deal" : ig >= INFO_STEPS.some ? "something" : "little"} about which explanation fits.` +
    (most ? " No other open step would tell me more." : "");

  const names = step.hypothesisIds.filter((id) => hypothesis(model, id)).map((id) => named(model, id));
  const bears =
    names.length === 0
      ? "It is not aimed at any one explanation."
      : r.relevance >= RELEVANCE_STEPS.direct
        ? `It bears directly on what I am weighing: ${list(names)}.`
        : r.relevance >= RELEVANCE_STEPS.partly
          ? `It bears partly on what I am weighing: ${list(names)}.`
          : `It bears little on what I am weighing most. It is aimed at ${list(names)}.`;

  const asks = en.intervention.kindLong[step.kind];
  const effort =
    r.burden <= BURDEN_STEPS.little ? `It asks little: ${asks}.` : r.burden <= BURDEN_STEPS.moderate ? `It asks a moderate effort: ${asks}.` : `It asks more than most steps: ${asks}.`;

  const two = (x: number) => x.toFixed(2);
  return {
    lines: [...(ig >= W_REL * r.relevance ? [info, bears] : [bears, info]), effort],
    numbers: [
      `Expected information: ${two(ig)} bits.`,
      `Relevance: ${two(r.relevance)} on a scale of 0 to 1.`,
      `Effort: ${two(r.burden)} on a scale of 0 to 1.`,
      `Score ${two(r.score)}: information ${two(ig)}, plus ${W_REL} times relevance ${two(r.relevance)}, minus ${W_BURDEN} times effort ${two(r.burden)}.`,
      "The values are rounded to two places. The weights and the effort value were set by hand.",
    ],
  };
}

/** What Archive says when the director recommends nothing. */
export function noSuggestionLine(result: Pick<DirectorResult, "proceed" | "ranked">): string {
  if (result.proceed) return "I have nothing to suggest, because what I saw fits sound reasoning. The retry season is open.";
  return result.ranked.some((r) => r.eligible)
    ? "I have nothing to suggest. On what I know now, no open step would tell me enough to be worth the effort."
    : "I have nothing left to suggest. Every step here is done, set aside or not available in this view.";
}

/** Said when the director's cap on labs and check questions is reached (`DirectorResult.capped`). */
export function capLine(model: DiagnosticModel): string {
  return `I suggest at most ${count(model.maxProbes, "lab or check question", "labs or check questions")} in one crisis, and that limit is reached. They stay open to you.`;
}

/**
 * What happens if the learner skips the suggested step. `next` is what the director would recommend with
 * this step added to the skipped list, or null when it would recommend nothing.
 */
export function skipLine(next: Pick<Intervention, "title"> | null): string {
  return `If you skip it, nothing is recorded and my reading stays as it is. The step stays in the list. ${next ? `I would suggest ${quote(next.title)} instead.` : "I have nothing else to suggest."}`;
}

/** The director's reasons for not recommending a step, as it writes them (director.ts). */
const EXCLUDED: Record<string, { text: string; canStart: boolean }> = {
  "already completed": { text: "You have done this step. Opening it again records nothing new.", canStart: true },
  "skipped for now": { text: "You set this step aside. It stays open.", canStart: true },
  "diagnostic probe limit reached": { text: "I have stopped suggesting labs and check questions in this crisis. This one stays open to you.", canStart: true },
  "no representation for the chosen access settings": { text: "This step has no form in the view you chose.", canStart: false },
  "missing content": { text: "This step is missing from this build.", canStart: false },
};

/**
 * Why a step is listed without being recommended, and whether the learner can still start it.
 * Returns null for a step the director would recommend. `conceptTitle` gives the authored title of a concept.
 */
export function exclusionLine(r: RankedIntervention, conceptTitle: (id: string) => string | undefined = () => undefined): { text: string; canStart: boolean } | null {
  if (r.eligible || !r.excludedReason) return null;
  const known = EXCLUDED[r.excludedReason];
  if (known) return known;
  const prerequisite = /^prerequisite (\S+) not yet demonstrated$/.exec(r.excludedReason);
  if (prerequisite) {
    const title = conceptTitle(prerequisite[1]!);
    return { text: title ? `An earlier idea comes first: ${quote(title)}. You can still start this step.` : "An earlier idea comes first. You can still start this step.", canStart: true };
  }
  return { text: "I am not suggesting this step now.", canStart: true };
}
