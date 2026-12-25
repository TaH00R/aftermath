// The scene in words. One description for each spread, with the quantities the paper shows.
// A screen reader always has these. The text view shows them to everyone in place of the scene.
import { STATUS, harvestLimits, harvestScenario, type BuildState, type DiagnosisDemo, type MasteryDemo } from "@aftermath/showcase";
import { BRAND_NAME } from "./brand";
import { h } from "./dom";
import { KG_PER_CARD, fmt, pct, type HarvestView } from "./views";

const block = (...parts: (string | Node)[]): Node[] => [
  h("h3", {}, "The scene in words"),
  ...parts.map((p) => (typeof p === "string" ? h("p", {}, p) : p)),
];
const list = (items: string[]) => h("ul", {}, ...items.map((i) => h("li", {}, i)));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const two = (n: number) => n.toFixed(2);

export const describeOpening = (): Node[] =>
  block(
    `A pocket field guide lies open on a dark cutting mat. Paper pieces stand up from its first two pages and make a city: four towers with dark windows, a foundry hall with a cold chimney, a dead pylon, an exchange hall, a tank on legs, an empty market stall and three clumps of moss. The name ${BRAND_NAME} is printed across the left page. A board at the front reads: Work in progress.`,
  );

export function describeValley(view: HarvestView): Node[] {
  const L = harvestLimits;
  const r = view.result;
  const sent = sum(view.water);
  const used = sum(view.compost);
  const fields = L.fields.map((f, i) => {
    const water = view.water[i] ?? 0;
    const compost = view.compost[i] ?? 0;
    const cards = Math.max(1, Math.round(f.potential / KG_PER_CARD));
    const over = water - f.waterDemand;
    const strip =
      `${f.name}, ${f.crop}. Its bed is ${fmt(f.waterDemand)} litres wide. The blue strip of water is ${fmt(water)} litres long` +
      (over > 0 ? `, so ${fmt(over)} litres of it lie past the end of the bed. ` : ". ") +
      `The brown strip of nutrients shows ${fmt(f.nutrientBase + compost)} of the ${fmt(f.nutrientNeed)} units it needs. `;
    const res = r?.fields[i];
    if (!res) return `${strip}Its ${cards} crop cards show only their tips, and its tag lies face down.`;
    return `${strip}Its ${cards} crop cards stand at ${pct(res.growth)} of full height: ${fmt(res.harvest)} of ${fmt(res.potential)} kg. ${fmt(res.runoff)} litres ran off. Its tag reads: ${res.limiting === "none" ? "no limit" : res.limiting}.`;
  });
  const failBelow = harvestScenario.objectives.find((o) => o.metric === "minFieldPct")?.value;
  return block(
    `The valley in paper. A reservoir tank stands at the back with ${fmt(Math.max(0, L.reservoir - sent))} of ${fmt(L.reservoir)} litres in it, and a compost bin with ${fmt(Math.max(0, L.compost - used))} of ${fmt(L.compost)} units. In front lie three beds, each as wide as the water its field needs, with a low wall behind it to read the crops against${failBelow ? `. A broken red line on each wall marks ${failBelow}%, below which a crop counts as failed` : ""}.`,
    list(fields),
    r
      ? `A strip along the front edge shows ${fmt(r.totalYield)} kg against a mark at ${fmt(r.target)} kg. ${r.objectives[0]?.met ? "A flag stands at the mark." : "No flag stands at the mark."}`
      : `A scale along the front edge has a mark at ${fmt(L.target)} kg. Nothing is on it, because no season has run for this plan.`,
  );
}

export function describeWhy(d: DiagnosisDemo): Node[] {
  const order = harvestScenario.diagnostics.hypotheses;
  const p = new Map(d.hypotheses.map((x) => [x.id, x.p]));
  const top = d.hypotheses[0];
  const topNumber = top ? order.findIndex((x) => x.id === top.id) + 1 : 0;
  return block(
    "Seven tabs stand in a row against a scale, one for each explanation. Each tab is as tall as the probability the model gives it.",
    list(order.map((x, i) => `Tab ${i + 1}, ${x.label}: ${pct(p.get(x.id) ?? 0)}.`)),
    d.abstain ? "A board at the front stands up and reads: Holding back." : `A pointer stands in front of tab ${topNumber}. The board that reads Holding back lies face down.`,
  );
}

export function describeShown(m: MasteryDemo): Node[] {
  const all = [`Start: ${two(m.params.prior)}.`, ...m.steps.map((s, i) => `Answer ${i + 1}, ${s.correct ? "right" : "wrong"}${s.assisted ? " with help" : ""}: ${two(s.after)}.`)];
  const most = 12;
  const parts: (string | Node)[] = [
    `A row of paper slips stands against a scale from 0 to 1, for the idea ${m.title}. The first slip is where the estimate starts. Each slip after it is one answer, as tall as the estimate stood after that answer.`,
    list(all.slice(-most)),
  ];
  if (all.length > most) parts.push(`The scene has room for ${most} slips, so it shows the last ${most}.`);
  parts.push(`A board at the front reads: ${m.band}.`);
  return block(...parts);
}

export const describeWays = (): Node[] =>
  block(
    "On the left page a terrace wall stands with paper beans, maize and rice in front of it: Harvest as a 3D scene. On the right page a sheet of labelled fields leans back above a keyboard: Harvest as structured text. Both stand on one dark band, and a line runs from each to a single box marked One engine. A mark beside it reads: In progress.",
  );

export const describeCity = (): Node[] =>
  block(
    "Four plots lie side by side across the two pages. On Fields a terrace wall and three crops stand, and a small screen is partly cut out, with the rest of it still a printed line: the engine is built and the playable version is in progress. Foundry, Exchange and Nexus are each printed as a cutting line that has not been cut: designed, not built.",
    "Along the front edge four tags are printed and not cut: Echo, Mirror, Archive and Nexus. Echo carries two marks, one for the replay and fork the engine already has, one for the screen that is not built.",
  );

export function describeBuilt(): Node[] {
  const how: Record<BuildState, [string, string]> = {
    built: ["stands upright", "stand upright"],
    "in-progress": ["is partly cut out and stands, with the rest of it still a printed line", "are partly cut out and stand, with the rest still a printed line"],
    planned: ["is printed as a cutting line and has not been cut", "are printed as cutting lines and have not been cut"],
  };
  const groups = (["built", "in-progress", "planned"] as BuildState[]).map((s) => {
    const items = STATUS.filter((x) => x.state === s).map((x) => x.label);
    return `${items.length} ${how[s][items.length === 1 ? 0 : 1]}: ${items.join("; ")}.`;
  });
  return block(`${STATUS.length} plates, one for each line of the list above, in the same order.`, list(groups));
}
