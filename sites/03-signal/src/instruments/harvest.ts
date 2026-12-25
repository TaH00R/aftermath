// The Harvest instrument. It sends a plan to the real engine through runHarvestDemo and shows what
// comes back. Nothing here computes an outcome: the only arithmetic is adding up what was typed.
import { harvestLimits, runHarvestDemo, type HarvestDemoResult } from "@aftermath/showcase";
import { fmt, h, mark, meter, pct } from "../dom.js";
import { terracesForm } from "../figure/forms.js";
import type { Scene } from "../figure/window.js";

type Triple = [number, number, number];
export type Signals = HarvestDemoResult["signals"];

interface Out {
  scene(scene: Scene): void;
  say(text: string): void;
  /** What the engine noted about a finished run, for the next instrument. */
  observed(signals: Signals): void;
}

/** The three plans the copy deck offers. These are inputs; every outcome comes from the engine when one is tapped. */
const PLANS: { name: string; water: Triple; compost: Triple }[] = [
  { name: "Equal shares", water: [333, 333, 334], compost: [0, 15, 0] },
  { name: "By need, no compost", water: [200, 300, 500], compost: [0, 0, 0] },
  { name: "By need, compost on B", water: [200, 300, 500], compost: [0, 15, 0] },
];

const LIMIT = { water: "Limited by water.", nutrients: "Limited by nutrients.", none: "Nothing limits it." } as const;

export function harvestInstrument(root: HTMLElement, out: Out): void {
  const fields = harvestLimits.fields;
  const names = fields.map((f) => f.name);

  const rows = fields.map((f) => {
    const water = h("input", { type: "number", id: `water-${f.id}`, min: 0, max: harvestLimits.reservoir, step: 1, inputmode: "numeric", value: 0 });
    const slide = h("input", { type: "range", min: 0, max: harvestLimits.reservoir, step: 1, value: 0, "aria-label": `Water for ${f.name}, as a slider` });
    const compost = h("input", { type: "number", id: `compost-${f.id}`, min: 0, max: harvestLimits.compost, step: 1, inputmode: "numeric", value: 0 });
    slide.addEventListener("input", () => {
      water.value = slide.value;
      edited();
    });
    water.addEventListener("input", () => {
      slide.value = water.value;
      edited();
    });
    compost.addEventListener("input", edited);
    const el = h(
      "fieldset",
      { class: "field" },
      h("legend", {}, `${f.name}, ${f.crop}`),
      h("p", { class: "field__facts" }, `Needs ${fmt(f.waterDemand)} L. Has ${f.nutrientBase} of the ${f.nutrientNeed} nutrient units it needs. Can yield ${fmt(f.potential)} kg.`),
      h("div", { class: "field__water" }, h("label", { for: water.id }, "Water, litres"), water, slide),
      h("div", { class: "field__compost" }, h("label", { for: compost.id }, "Compost, units"), compost),
    );
    return { water, slide, compost, el };
  });

  const guess = h("input", { type: "number", id: "harvest-guess", min: 0, step: 1, inputmode: "numeric" });
  const tally = h("p", { class: "tally" });
  const stale = h("p", { class: "stale", hidden: true }, "The plan has changed since this run. Run the season again to see what it gives.");
  const results = h("div", { class: "results" });

  const form = h(
    "form",
    { class: "panel", novalidate: true, "aria-label": "Harvest plan" },
    h(
      "div",
      { class: "plans", role: "group", "aria-labelledby": "plans-label" },
      h("p", { id: "plans-label" }, "Three plans to try. Each one runs the season straight away."),
      ...PLANS.map((plan, i) =>
        h(
          "button",
          { type: "button", class: "button", "data-plan": i },
          h("span", {}, plan.name),
          h("span", { class: "button__sub" }, `Water ${plan.water.join(", ")}.`),
          h("span", { class: "button__sub" }, `Compost ${plan.compost.join(", ")}.`),
        ),
      ),
    ),
    ...rows.map((r) => r.el),
    tally,
    h("div", { class: "guess" }, h("label", { for: guess.id }, "Your guess for the whole harvest, in kg. You can leave it empty."), guess),
    h("div", { class: "actions" }, h("button", { type: "submit", class: "button button--primary" }, "Run the season"), h("button", { type: "button", class: "button", "data-reset": true }, "Reset")),
  );
  root.replaceChildren(form, stale, results);

  const sum = (inputs: HTMLInputElement[]): number => inputs.reduce((a, i) => a + (Number.isFinite(i.valueAsNumber) ? i.valueAsNumber : 0), 0);
  function showTally(): void {
    tally.textContent =
      `Water set: ${fmt(sum(rows.map((r) => r.water)))} of ${fmt(harvestLimits.reservoir)} L. ` +
      `Compost set: ${fmt(sum(rows.map((r) => r.compost)))} of ${fmt(harvestLimits.compost)} units.`;
  }
  function edited(): void {
    showTally();
    stale.hidden = !results.dataset.run;
  }

  function fill(water: Triple, compost: Triple): void {
    rows.forEach((r, i) => {
      r.water.value = r.slide.value = String(water[i]);
      r.compost.value = String(compost[i]);
    });
    showTally();
  }

  // ------------------------------------------------ the figure and its written equivalent

  function sceneOf(result: HarvestDemoResult | null, rejected: string | null): Scene {
    const yields = fields.map((f) => `${fmt(f.potential)} kg`);
    const open = `Three terraces step down from left to right: ${names.join(", ")}. On each stands a column as tall as a full harvest and as wide as what that field can yield: ${yields.join(", ")}.`;
    if (!result)
      return {
        form: terracesForm(fields.map((f) => ({ potential: f.potential, growth: null, runoff: 0 }))),
        reading: {
          title: "Three terraces",
          brief: `${open} ${rejected ? `Every column is faint from top to bottom, because the engine rejected the plan. ${rejected}` : "Every column is faint from top to bottom. No season has run yet."}`,
          lines: fields.map((f) => `${f.name}: faint column, ${fmt(f.potential)} kg wide. It needs ${fmt(f.waterDemand)} L.`),
        },
      };
    return {
      form: terracesForm(result.fields.map((f) => ({ potential: f.potential, growth: f.growth, runoff: f.runoff }))),
      reading: {
        title: "Three terraces",
        brief:
          `${open} Each column is filled from the bottom with bright signs as far as the field grew, and the signs are denser the more it grew. The rest of the column stays faint. ` +
          `This season gave ${fmt(result.totalYield)} kg. The settlement needs ${fmt(result.target)} kg.` +
          (result.runoff > 0 ? ` ${fmt(result.runoff)} L ran off: loose signs fall from the front of each terrace that got more water than it can use.` : " No water ran off, so no signs fall away."),
        lines: result.fields.map(
          (f) => `${f.name}: filled to ${pct(f.growth)}, ${fmt(f.harvest)} of ${fmt(f.potential)} kg. ${f.status}. ${LIMIT[f.limiting]}` + (f.runoff > 0 ? ` ${fmt(f.runoff)} L falls away.` : ""),
        ),
      },
    };
  }

  // ------------------------------------------------ results

  function show(result: HarvestDemoResult): void {
    results.dataset.run = "true";
    stale.hidden = true;
    if (!result.ok) {
      // The engine's own message, as written.
      results.replaceChildren(h("p", { class: "rejected" }, mark("▲"), " The engine rejected this plan. ", h("span", { class: "rejected__why" }, result.error ?? "")));
      out.scene(sceneOf(null, result.error));
      out.say(`The engine rejected this plan. ${result.error ?? ""}`);
      return;
    }
    const met = result.totalYield >= result.target;
    results.replaceChildren(
      h("h3", {}, "The season"),
      h(
        "p",
        { class: "readout" },
        h("span", { class: "readout__value" }, `${fmt(result.totalYield)} kg`),
        h("span", { class: "readout__label" }, ` harvested. The settlement needs ${fmt(result.target)} kg.`),
        meter(result.totalYield / result.fields.reduce((a, f) => a + f.potential, 0), 20),
      ),
      h(
        "ul",
        { class: "goals" },
        ...result.objectives.map((o) => h("li", { "data-met": o.met }, mark(o.met ? "●" : "○"), h("strong", {}, o.met ? " Met. " : " Not met. "), o.description)),
      ),
      h(
        "ul",
        { class: "fieldrows" },
        ...result.fields.map((f) =>
          h(
            "li",
            {},
            h("span", { class: "fieldrows__name" }, f.name, h("span", { class: "dim" }, ` ${f.crop}`)),
            h("span", { class: "fieldrows__kg" }, `${fmt(f.harvest)} of ${fmt(f.potential)} kg `, meter(f.growth)),
            // The engine's own status string. Its first character is the engine's symbol, which picks the colour.
            h("span", { class: "fieldrows__state", "data-sign": f.status.charAt(0) }, `${f.status}. `, h("strong", {}, LIMIT[f.limiting])),
            h(
              "span",
              { class: "fieldrows__detail" },
              `Water ${fmt(f.waterAllocated)} of ${fmt(f.waterDemand)} L. Nutrients ${f.nutrients} of ${f.nutrientNeed} units.` + (f.runoff > 0 ? ` Runoff ${fmt(f.runoff)} L.` : ""),
            ),
          ),
        ),
      ),
      h("p", { class: "totals" }, `Runoff: ${fmt(result.runoff)} L. Left in the reservoir: ${fmt(result.reservoirLeft)} of ${fmt(result.reservoirStart)} L.`),
      ...(result.prediction
        ? [
            h(
              "p",
              { class: "totals" },
              `Your guess: ${fmt(result.prediction.value)} kg. The season gave ${fmt(result.prediction.actual)} kg. `,
              result.prediction.correct ? "The engine counts that guess as close enough." : "The engine counts that guess as a miss.",
            ),
          ]
        : []),
      h("h3", {}, "The engine's explanation"),
      h("ul", { class: "explanation" }, ...result.explanation.map((line) => h("li", {}, line))),
      h("p", { class: "fingerprint" }, "Fingerprint of this run: ", h("code", {}, result.hash)),
    );
    out.scene(sceneOf(result, null));
    out.observed(result.signals);
    out.say(
      `Season run. ${fmt(result.totalYield)} kg harvested. The target of ${fmt(result.target)} kg is ${met ? "met" : "not met"}. ` +
        (result.runoff > 0 ? `${fmt(result.runoff)} litres ran off.` : "No water ran off."),
    );
  }

  function run(): void {
    const read = (inputs: HTMLInputElement[]): Triple => inputs.map((i) => i.valueAsNumber) as Triple;
    show(runHarvestDemo({ water: read(rows.map((r) => r.water)), compost: read(rows.map((r) => r.compost)), prediction: guess.value.trim() === "" ? null : guess.valueAsNumber }));
  }

  function reset(): void {
    fill([0, 0, 0], [0, 0, 0]);
    guess.value = "";
    delete results.dataset.run;
    stale.hidden = true;
    results.replaceChildren(h("p", { class: "empty" }, "No season has run yet. Tap one of the three plans, or set your own and run it."));
    out.scene(sceneOf(null, null));
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    run();
  });
  form.addEventListener("click", (e) => {
    const button = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-plan], button[data-reset]");
    if (!button) return;
    const plan = PLANS[Number(button.dataset.plan)];
    if (!plan) {
      reset();
      out.say("The plan is cleared. No season has run.");
      return;
    }
    fill(plan.water, plan.compost);
    run();
  });

  reset();
}
