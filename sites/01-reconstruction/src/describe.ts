// The scene as text: what each chapter's view shows, with its quantities. No three.js here, so it works without WebGL.
import { harvestLimits, type HarvestDemoResult } from "@aftermath/showcase";
import { CHAPTERS } from "./contracts.js";
import { ambientLevels, LAMP_ON_AT, lampsOn, RESTORED } from "./scene-model.js";

const L = harvestLimits;
const n = (x: number): string => x.toLocaleString("en");
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const [A, B, C] = L.fields;

export const LIMIT_WORDS: Record<"water" | "nutrients" | "none", string> = {
  water: "Limited by water",
  nutrients: "Limited by nutrients",
  none: "Nothing limits it",
};

/** One view per chapter, in CHAPTERS order. */
const VIEW: readonly string[] = [
  `A dry valley cut into concrete terraces, seen from its lower end. A ruined research station stands at the top, with a tower and a mast. Below it a concrete reservoir holds ${n(L.reservoir)} litres. Three channels leave its gates: one to ${A?.name}, one to ${B?.name}, and one down the middle to ${C?.name}.`,
  `The three fields from above. The reservoir is at the top. ${A?.name} (${A?.crop}, needs ${n(A?.waterDemand ?? 0)} L) is on the left, ${B?.name} (${B?.crop}, needs ${n(B?.waterDemand ?? 0)} L) is on the right, and ${C?.name} (${C?.crop}, needs ${n(C?.waterDemand ?? 0)} L) is at the bottom. Each has its own channel from the reservoir.`,
  `From low on the right bank, across ${C?.name}: the ${C?.crop} in front, three concrete walls behind it with the channels coming down them, and the station tower at the top.`,
  `Close on the station: a two-storey concrete frame with part of its roof down, a tower with a lamp room and a mast, an instrument shelter, a rain gauge and a solar panel.`,
  `The valley from straight above, like a plan: the reservoir, three channels and three fields, each labelled by name.`,
  `From behind the station tower, looking down the valley and out over the plain. The city is on the horizon as dark blocks with no lights. Three are labelled Foundry, Exchange and Nexus, each designed and not built.`,
  `The first view again, from the lower end of the valley.`,
];

function fieldsText(recovery: number, result: HarvestDemoResult | null): string {
  if (result) {
    const fields = result.fields.map(
      (f) =>
        `${f.name}: ${n(f.waterAllocated)} L in its channel, ${f.crop} at ${pct(f.growth)} of full height, ` +
        `${n(f.harvest)} of ${n(f.potential)} kg, ${LIMIT_WORDS[f.limiting].toLowerCase()}` +
        (f.runoff > 0 ? `, ${n(f.runoff)} L running off below it.` : "."),
    );
    return `The fields show your last run. ${fields.join(" ")} The reservoir has ${n(result.reservoirLeft)} of ${n(result.reservoirStart)} L left.`;
  }
  const { water, growth } = ambientLevels(recovery);
  const follow = "No plan has been run, so the fields follow the page.";
  if (water === 0) return `${follow} The reservoir is full, the channels are dry and the fields are bare.`;
  if (growth === 1)
    return `${follow} Here they are drawn as the engine's result for giving every field what it needs: ${n(RESTORED.totalYield)} kg, with ${n(RESTORED.runoff)} L running off.`;
  return `${follow} Water has come ${pct(water)} of the way down each channel and the crops stand at ${pct(growth)} of full height.`;
}

/** What the scene shows at a chapter, in words. */
export function describeScene(chapter: number, result: HarvestDemoResult | null): string {
  const recovery = CHAPTERS[chapter]?.recovery ?? 0;
  const restored =
    recovery === 0
      ? "The valley is drawn 0% restored here: bare concrete, dead ground and no lights."
      : `The valley is drawn ${pct(recovery)} restored here, with ${lampsOn(recovery)} of ${LAMP_ON_AT.length} instrument lights on.` +
        (recovery === 1 ? " Moss covers the concrete, the terraces are green, the trees are in leaf and a stream runs down the valley." : "");
  return `${VIEW[chapter] ?? ""} ${restored} ${fieldsText(recovery, result)}`;
}
