// Everything the film says in numbers or labels. The engine computes it when this module loads,
// so the film, its captions and its transcript cannot drift from what the game would return.
import { diagnoseDemo, EVIDENCE_OPTIONS, harvestLimits, harvestScenario, runHarvestDemo } from "@aftermath/showcase";
import T from "./films/main/timeline.json";

const number = new Intl.NumberFormat("en-GB");
export const n = (value: number): string => number.format(value);
export const pct = (p: number): string => `${Math.round(p * 100)}%`;

// The two plans are inputs, written as the copy deck writes them. Every result below is the engine's.
type Three = [number, number, number];
const EQUAL: { water: Three; compost: Three } = { water: [333, 333, 334], compost: [0, 15, 0] };
const BY_NEED: { water: Three; compost: Three } = { water: [200, 300, 500], compost: [0, 15, 0] };

export const limits = harvestLimits;
export const equal = { label: "Equal shares", ...EQUAL, result: runHarvestDemo(EQUAL) };
export const byNeed = { label: "By need, compost on B", ...BY_NEED, result: runHarvestDemo(BY_NEED) };

// What the model believes before any observation, after the first and after both observations of the equal-shares run.
const prior = diagnoseDemo([]);
const afterOne = diagnoseDemo(equal.result.signals.slice(0, 1));
const afterTwo = diagnoseDemo(equal.result.signals);
const stages = [prior, afterOne, afterTwo];

export const diagnosis = afterTwo;
export const threshold = harvestScenario.diagnostics.abstainBelow;
/** The seven explanations in the scenario's own order, with their probability at each stage. */
export const explanations = harvestScenario.diagnostics.hypotheses.map((h) => ({
  id: h.id,
  label: h.label,
  p: stages.map((stage) => stage.hypotheses.find((x) => x.id === h.id)?.p ?? 0),
}));
/** The two observations the equal-shares run produces, in the words the diagnosis instrument uses. */
export const observations = equal.result.signals.map((signal) => {
  const option = EVIDENCE_OPTIONS.find((o) => o.signalId === signal.signalId);
  return { question: option?.question ?? "", answer: option?.outcomes.find((o) => o.id === signal.outcome)?.label ?? "" };
});
export const leading = [...explanations].sort((a, b) => (b.p[2] ?? 0) - (a.p[2] ?? 0))[0];

const [a, b] = limits.fields;
const short = equal.result.fields.find((f) => f.limiting === "water");

export const runoffLine = (litres: number): string => `${n(litres)} litres run off`;

/** The film's own lines. Headings and the status line are the copy deck's; the rest state engine values. */
export const lines = {
  setup: `Share ${n(limits.reservoir)} litres between three terraces`,
  equal: equal.label,
  runoff: runoffLine(equal.result.runoff),
  short: `The ${short?.crop ?? ""} goes short`,
  why: "A wrong answer has more than one possible cause",
  reason: diagnosis.reason,
  next: diagnosis.recommended ? `Next step: ${diagnosis.recommended.title}` : "",
  byNeed: byNeed.label,
  noRunoff: "Nothing runs off",
  name: "Aftermath",
  status: "Work in progress. The first crisis runs today. The rest is designed and not yet built.",
  concept: "Concept film",
};

const list = (values: number[]): string => `${values.slice(0, -1).map(n).join(", ")} and ${n(values[values.length - 1] ?? 0)}`;
const seconds = (frame: number): number => frame / T.fps;

const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * Caption cues. The film has no speech, so the captions carry its type in short sentences for a player too small to
 * read it in. They are timed to the picture and kept under 3.5 words a second. The transcript on the page says more.
 */
const cues: [from: number, text: string][] = [
  [T.line1, `A reservoir holds ${n(limits.reservoir)} litres. Three terraces need ${list(limits.fields.map((f) => f.waterDemand))}.`],
  [T.equal, `${equal.label}, compost on ${b?.name ?? ""}: ${list(equal.water)} litres.`],
  [T.runoffLabel - 12, `${lines.runoff}.`],
  [T.shortLabel - 12, `${lines.short}: ${n(equal.result.totalYield)} kg of the ${n(equal.result.target)} needed.`],
  [T.why, `${lines.why}.`],
  [T.seen1 + 9, `Seen: ${lower(equal.label)}. Compost ${lower(observations[1]?.answer ?? "")}.`],
  [T.reason + 3, diagnosis.reason],
  [T.reason + 63, `${lines.next}.`],
  [T.byNeed + 12, `${byNeed.label}: ${list(byNeed.water)} litres.`],
  [T.noRunoffLabel - 10, `Every field reaches its potential. ${n(byNeed.result.totalYield)} kg. ${lines.noRunoff}.`],
  [T.status + 10, `${lines.status} ${lines.name}.`],
];
export const captions = cues.map(([from, text], i) => ({ from: seconds(from), to: seconds(cues[i + 1]?.[0] ?? T.duration), text }));

const stamp = (s: number): string => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(3).padStart(6, "0")}`;
export const vtt = (): string =>
  `WEBVTT\n\nNOTE Written by src/static.test.ts from the engine's results. Do not edit by hand.\n\n` +
  captions.map((cue, i) => `${i + 1}\n${stamp(cue.from)} --> ${stamp(cue.to)}\n${cue.text}\n`).join("\n");

export { T };
