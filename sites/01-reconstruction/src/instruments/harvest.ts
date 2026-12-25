// The Harvest instrument. Every number in the result comes from runHarvestDemo; this file only lays it out.
import { harvestLimits, runHarvestDemo, type HarvestDemoResult } from "@aftermath/showcase";
import type { SiteBus } from "../contracts.js";
import { LIMIT_WORDS } from "../describe.js";
import { announce, h, icon, n } from "../dom.js";

const L = harvestLimits;
type Triple = [number, number, number];

/** The three plans from the copy deck. Inputs only: the outcomes are whatever the engine returns. */
const EXAMPLES: { name: string; water: Triple; compost: Triple }[] = [
  { name: "Equal shares", water: [333, 333, 334], compost: [0, 15, 0] },
  { name: "By need, no compost", water: [200, 300, 500], compost: [0, 0, 0] },
  { name: "By need, compost on B", water: [200, 300, 500], compost: [0, 15, 0] },
];

interface Pair {
  row: HTMLElement;
  get(): number;
  set(value: number): void;
}

/** A range and a number box for the same quantity. The box takes any whole number; the engine judges it. */
function pair(id: string, label: string, fieldName: string, unitWord: string, unit: string, max: number, need: number | null, changed: () => void): Pair {
  const range = h("input", { type: "range", id, min: 0, max, step: 1, value: 0 });
  const exact = h("input", { type: "number", id: `${id}-exact`, min: 0, max, step: 1, value: 0, inputmode: "numeric", "aria-label": `${label} for ${fieldName}, ${unitWord}` });
  // A gauge with a need carries a notch at that amount.
  const gauge = h("div", { class: need === null ? "gauge" : "gauge marked" }, range);
  if (need !== null) gauge.style.setProperty("--need", String(need / max));
  const paint = (): void => gauge.style.setProperty("--fill", String(Math.min(1, Math.max(0, Number(range.value) / max))));
  range.addEventListener("input", () => {
    exact.value = range.value;
    paint();
    changed();
  });
  exact.addEventListener("input", () => {
    range.value = exact.value;
    paint();
    changed();
  });
  paint();
  return {
    row: h("div", { class: `ctl ${label.toLowerCase()}` }, h("label", { for: id }, label), gauge, h("span", { class: "exact" }, exact, h("span", { class: "unit", "aria-hidden": "true" }, unit))),
    get: () => (exact.value.trim() === "" ? 0 : Number(exact.value)),
    set(value) {
      range.value = exact.value = String(value);
      paint();
    },
  };
}

const fact = (term: string, ...value: (Node | string)[]): HTMLElement => h("div", {}, h("dt", {}, term), h("dd", {}, ...value));

function renderResult(r: HarvestDemoResult): HTMLElement {
  const guess = r.prediction
    ? h(
        "p",
        { class: "guess-result" },
        `You guessed ${n(r.prediction.value)} kg and the harvest was ${n(r.prediction.actual)} kg. The engine counts that as ${r.prediction.correct ? "close" : "not close"}.`,
      )
    : null;
  return h(
    "div",
    { class: "result" },
    h("h3", {}, "The season you ran"),
    h("p", { class: "stale", hidden: true }, "You have changed the plan since this run."),
    h(
      "p",
      { class: "total" },
      h("span", { class: "big" }, `${n(r.totalYield)} kg`),
      h("span", {}, `harvested. The settlement needs ${n(r.target)} kg. ${n(r.runoff)} L ran off, and ${n(r.reservoirLeft)} L is left in the reservoir.`),
    ),
    h(
      "ul",
      { class: "objectives" },
      ...r.objectives.map((o) => h("li", { "data-met": String(o.met) }, icon(o.met ? "check" : "cross"), h("strong", {}, o.met ? "Met" : "Not met"), ` ${o.description}`)),
    ),
    guess,
    h(
      "ul",
      { class: "field-results" },
      ...r.fields.map((f) =>
        h(
          "li",
          {},
          h("div", { class: "fr-head" }, h("h4", {}, f.name, h("span", { class: "crop" }, ` ${f.crop}`)), h("span", { class: "fr-status" }, f.status)),
          h("div", { class: "meter", "aria-hidden": "true" }, h("span", { style: `width:${(f.growth * 100).toFixed(1)}%` })),
          h(
            "dl",
            { class: "facts" },
            fact("Harvest", `${n(f.harvest)} of ${n(f.potential)} kg`),
            fact("Water", `${n(f.waterAllocated)} of ${n(f.waterDemand)} L needed`),
            fact("Nutrients", `${n(f.nutrients)} of ${n(f.nutrientNeed)} units needed`),
            fact("Limit", h("span", { class: "limit", "data-limit": f.limiting }, icon(f.limiting), LIMIT_WORDS[f.limiting])),
            fact("Runoff", `${n(f.runoff)} L`),
          ),
        ),
      ),
    ),
    h("h4", {}, "What the engine says"),
    h("ul", { class: "explanation" }, ...r.explanation.map((line) => h("li", {}, line))),
    h("p", { class: "fingerprint" }, "Fingerprint ", h("code", {}, r.hash)),
  );
}

export function mountHarvest(controls: HTMLElement, out: HTMLElement, bus: SiteBus): void {
  let shown: HTMLElement | null = null;
  const changed = (): void => {
    waterTotal.textContent = n(water.reduce((a, p) => a + p.get(), 0));
    compostTotal.textContent = n(compost.reduce((a, p) => a + p.get(), 0));
    shown?.querySelector(".stale")?.removeAttribute("hidden");
  };

  const water: Pair[] = [];
  const compost: Pair[] = [];
  const fieldsets = L.fields.map((f) => {
    const w = pair(`water-${f.id}`, "Water", f.name, "litres", "L", L.reservoir, f.waterDemand, changed);
    const c = pair(`compost-${f.id}`, "Compost", f.name, "units", "units", L.compost, null, changed);
    water.push(w);
    compost.push(c);
    return h(
      "fieldset",
      { class: "field" },
      h("legend", {}, f.name, h("span", { class: "crop" }, ` ${f.crop}`)),
      h("p", { class: "needs" }, `Needs ${n(f.waterDemand)} L of water. Has ${n(f.nutrientBase)} of the ${n(f.nutrientNeed)} nutrient units it needs.`),
      w.row,
      c.row,
    );
  });

  const waterTotal = h("output", {}, "0");
  const compostTotal = h("output", {}, "0");
  const guess = h("input", { type: "number", id: "harvest-guess", min: 0, step: 1, inputmode: "numeric" });
  const error = h("p", { class: "error", hidden: true });
  const empty = h("p", { class: "empty" }, "Run a plan and the harvest shows here, field by field.");

  function run(): void {
    const typed = guess.value.trim();
    const result = runHarvestDemo({
      water: water.map((p) => p.get()) as Triple,
      compost: compost.map((p) => p.get()) as Triple,
      prediction: typed === "" ? null : Number(typed),
    });
    if (!result.ok) {
      // The engine's own message, as written.
      error.replaceChildren(icon("cross"), result.error ?? "");
      error.hidden = false;
      announce(result.error ?? "");
      return;
    }
    error.hidden = true;
    shown = renderResult(result);
    out.replaceChildren(shown);
    bus.emit("harvest-result", result);
    announce(`Season run. ${n(result.totalYield)} kg harvested. The settlement needs ${n(result.target)} kg. ${n(result.runoff)} litres ran off.`);
  }

  function load(waterPlan: Triple, compostPlan: Triple): void {
    water.forEach((p, i) => p.set(waterPlan[i] ?? 0));
    compost.forEach((p, i) => p.set(compostPlan[i] ?? 0));
    changed();
  }

  const form = h(
    "form",
    { class: "harvest", novalidate: true },
    ...fieldsets,
    h(
      "div",
      { class: "plan-foot" },
      h("p", { class: "tally" }, "Water shared ", waterTotal, ` of ${n(L.reservoir)} L`),
      h("p", { class: "tally" }, "Compost placed ", compostTotal, ` of ${n(L.compost)} units`),
      h("div", { class: "guess" }, h("label", { for: "harvest-guess" }, "Your guess for the whole harvest, in kg. You can leave it empty."), guess),
      h(
        "div",
        { class: "run" },
        h("button", { type: "submit", class: "primary" }, "Run the season"),
        h("button", { type: "button", "data-do": "reset" }, "Reset"),
      ),
      error,
    ),
    h(
      "div",
      { class: "examples", role: "group", "aria-labelledby": "harvest-examples" },
      h("p", { id: "harvest-examples" }, "Three plans to try. One tap sets it and runs it."),
      h("div", { class: "chips" }, ...EXAMPLES.map((e, i) => h("button", { type: "button", "data-example": i }, e.name))),
    ),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run();
  });
  form.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    const example = EXAMPLES[Number(button.dataset.example ?? -1)];
    if (example) {
      load(example.water, example.compost);
      run();
    } else if (button.dataset.do === "reset") {
      load([0, 0, 0], [0, 0, 0]);
      guess.value = "";
      error.hidden = true;
      shown = null;
      out.replaceChildren(empty);
      bus.emit("harvest-reset", null);
      announce("Plan cleared.");
    }
  });

  controls.replaceChildren(form);
  out.replaceChildren(empty);
}
