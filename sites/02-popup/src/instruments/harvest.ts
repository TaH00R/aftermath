// The Harvest instrument. Each control is a native range input drawn as a paper strip you pull out of a slot,
// with a number field beside it for an exact amount. The plan updates the scene at once. The result appears only
// after a run, and every figure in it comes from the engine.
import { harvestLimits, harvestScenario, runHarvestDemo, type HarvestDemoResult } from "@aftermath/showcase";
import { h, icon, say } from "../dom";
import { fmt, pct, type HarvestView } from "../views";

const L = harvestLimits;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const TOTAL_POTENTIAL = sum(L.fields.map((f) => f.potential));
/** A crop below this share of its potential counts as failed. From the scenario's own objective. */
const FAIL_BELOW = (harvestScenario.objectives.find((o) => o.metric === "minFieldPct")?.value ?? 0) / 100;

/** The three plans the copy deck offers. Inputs only: what they give is computed when you choose one. */
const EXAMPLES = [
  { name: "Equal shares", water: [333, 333, 334], compost: [0, 15, 0] },
  { name: "By need, no compost", water: [200, 300, 500], compost: [0, 0, 0] },
  { name: "By need, compost on B", water: [200, 300, 500], compost: [0, 15, 0] },
];

type Kind = "water" | "compost";

interface Pull {
  box: HTMLElement;
  range: HTMLInputElement;
  exact: HTMLInputElement;
}

/** A bar with one mark on it. Decoration only: the figures are always written beside it. */
function meter(value: number, mark: number, cls: string): HTMLElement {
  const bar = h("div", { class: `meter ${cls}`, "aria-hidden": "true" }, h("span", { class: "meter-fill" }));
  bar.style.setProperty("--v", String(Math.max(0, Math.min(1, value))));
  if (mark > 0) {
    bar.append(h("span", { class: "meter-mark" }));
    bar.style.setProperty("--mark", String(Math.min(1, mark)));
  }
  return bar;
}

export function mountHarvest(root: HTMLElement, onChange: (view: HarvestView) => void): void {
  const state = {
    water: L.fields.map(() => 0),
    compost: L.fields.map(() => 0),
    result: null as HarvestDemoResult | null,
    error: null as string | null,
  };
  const max: Record<Kind, number> = { water: L.reservoir, compost: L.compost };
  const unit: Record<Kind, string> = { water: "litres", compost: "units" };

  // ---------------------------------------------------------------- controls
  const pulls: Record<Kind, Pull[]> = { water: [], compost: [] };
  const makePull = (kind: Kind, i: number): HTMLElement => {
    const f = L.fields[i]!;
    const id = `hv-${kind}-${f.id}`;
    const gap = Math.max(0, f.nutrientNeed - f.nutrientBase);
    const need = kind === "water" ? f.waterDemand : gap;
    const needWords = kind === "water" ? `needs ${fmt(f.waterDemand)}` : gap > 0 ? `needs ${fmt(gap)} more` : "has enough";
    const range = h("input", { type: "range", id, min: 0, max: max[kind], step: 1, value: 0 });
    const exact = h("input", {
      type: "number", class: "exact-input", min: 0, max: max[kind], step: 1, value: 0, inputmode: "numeric",
      "aria-label": `${kind === "water" ? "Water" : "Compost"} for ${f.name}, exact ${unit[kind]}`,
    });
    const mark = h("span", { class: `need${need / max[kind] > 0.6 ? " need-left" : ""}`, "aria-hidden": "true" }, h("span", {}, needWords));
    const box = h("div", { class: `pull pull-${kind}` },
      h("label", { for: id }, kind === "water" ? "Water" : "Compost"),
      h("div", { class: "pull-track" }, range, mark),
      h("span", { class: "exact" }, exact, h("span", { class: "unit" }, kind === "water" ? "L" : "units")),
    );
    box.style.setProperty("--need", String(Math.min(1, need / max[kind])));
    range.addEventListener("input", () => setValue(kind, i, Number(range.value)));
    exact.addEventListener("input", () => {
      const v = Number.parseInt(exact.value, 10);
      if (!Number.isNaN(v)) setValue(kind, i, v);
    });
    exact.addEventListener("change", () => sync());
    pulls[kind][i] = { box, range, exact };
    return box;
  };

  const stockWater = h("p", { class: "stock stock-water" });
  const stockCompost = h("p", { class: "stock stock-compost" });
  const guess = h("input", { type: "number", id: "hv-guess", class: "exact-input guess-input", min: 0, max: TOTAL_POTENTIAL, step: 1, inputmode: "numeric" });
  const out = h("div", { class: "result", id: "harvest-result" });

  const form = h("form", { class: "harvest", novalidate: true, "aria-label": "Harvest plan" },
    h("div", { class: "stocks" }, stockWater, stockCompost),
    ...L.fields.map((f, i) => {
      const gap = Math.max(0, f.nutrientNeed - f.nutrientBase);
      return h("fieldset", { class: "field" },
        h("legend", {}, h("span", { class: "field-name" }, f.name), h("span", { class: "field-crop" }, f.crop)),
        h("p", { class: "field-need" },
          `Needs ${fmt(f.waterDemand)} litres and ${fmt(f.nutrientNeed)} units of nutrients. The soil has ${fmt(f.nutrientBase)}${gap > 0 ? `, so it is ${fmt(gap)} short` : ""}. Full harvest: ${fmt(f.potential)} kg.`),
        makePull("water", i),
        makePull("compost", i),
      );
    }),
    h("div", { class: "guess" },
      h("label", { for: "hv-guess" }, "Your guess for the whole harvest, in kg. You can leave it empty."),
      h("span", { class: "exact" }, guess, h("span", { class: "unit" }, "kg")),
    ),
    h("div", { class: "actions" },
      h("button", { type: "submit", class: "btn" }, "Run the season"),
      h("button", { type: "button", class: "btn btn-quiet", "data-act": "reset" }, "Reset"),
    ),
    h("div", { class: "examples", role: "group", "aria-labelledby": "hv-examples-h" },
      h("p", { id: "hv-examples-h" }, "Or set one of three plans and run it:"),
      h("div", { class: "example-row" }, ...EXAMPLES.map((e, k) => h("button", { type: "button", class: "btn btn-quiet", "data-example": k }, e.name))),
    ),
  );

  // ---------------------------------------------------------------- state
  const emit = () => onChange({ water: [...state.water], compost: [...state.compost], result: state.result, error: state.error });

  function sync(): void {
    (["water", "compost"] as Kind[]).forEach((kind) => {
      pulls[kind].forEach((p, i) => {
        const f = L.fields[i]!;
        const v = state[kind][i] ?? 0;
        p.range.value = String(v);
        if (document.activeElement !== p.exact || Number.parseInt(p.exact.value, 10) !== v) p.exact.value = String(v);
        p.box.style.setProperty("--pos", String(v / max[kind]));
        p.range.setAttribute("aria-valuetext", kind === "water"
          ? `${fmt(v)} litres. ${f.name} needs ${fmt(f.waterDemand)}.`
          : `${fmt(v)} units of compost. ${f.name} has ${fmt(f.nutrientBase)} units of nutrients and needs ${fmt(f.nutrientNeed)}.`);
      });
    });
    const sent = sum(state.water);
    const used = sum(state.compost);
    stockWater.textContent = sent <= L.reservoir
      ? `Reservoir: ${fmt(L.reservoir)} litres. Sent ${fmt(sent)}, left ${fmt(L.reservoir - sent)}.`
      : `Reservoir: ${fmt(L.reservoir)} litres. Sent ${fmt(sent)}, which is ${fmt(sent - L.reservoir)} more than it holds.`;
    stockCompost.textContent = used <= L.compost
      ? `Compost store: ${fmt(L.compost)} units. Used ${fmt(used)}, left ${fmt(L.compost - used)}.`
      : `Compost store: ${fmt(L.compost)} units. Used ${fmt(used)}, which is ${fmt(used - L.compost)} more than it holds.`;
    stockWater.classList.toggle("over", sent > L.reservoir);
    stockCompost.classList.toggle("over", used > L.compost);
    renderResult();
    emit();
  }

  function setValue(kind: Kind, i: number, v: number): void {
    const next = Math.max(0, Math.min(max[kind], Math.round(v)));
    if (state[kind][i] === next && !state.result && !state.error) return void sync();
    state[kind][i] = next;
    // The result belongs to the plan that produced it. A new plan has none until it is run.
    state.result = null;
    state.error = null;
    sync();
  }

  function run(): void {
    const g = guess.value.trim() === "" ? null : Number(guess.value);
    const res = runHarvestDemo({
      water: state.water as [number, number, number],
      compost: state.compost as [number, number, number],
      prediction: g === null || Number.isNaN(g) ? null : g,
    });
    if (res.ok) {
      state.result = res;
      state.error = null;
      say(`Season run. ${fmt(res.totalYield)} kg harvested. The settlement needs ${fmt(res.target)} kg. ${fmt(res.runoff)} litres ran off.`);
    } else {
      state.result = null;
      state.error = res.error ?? "The engine rejected this plan and gave no reason.";
      say(`Plan rejected. ${state.error}`);
    }
    sync();
  }

  // ---------------------------------------------------------------- result
  function renderResult(): void {
    out.replaceChildren();
    if (state.error) {
      out.append(h("p", { class: "rejected" }, icon("cross"), h("strong", {}, "Plan rejected. "), state.error));
      return;
    }
    const r = state.result;
    if (!r) {
      out.append(h("p", { class: "waiting" }, "No season has run for this plan yet."));
      return;
    }
    out.append(
      h("h3", {}, "The season"),
      h("p", { class: "tally" }, h("span", { class: "big" }, `${fmt(r.totalYield)} kg`), ` harvested. The settlement needs ${fmt(r.target)} kg.`),
      meter(r.totalYield / TOTAL_POTENTIAL, r.target / TOTAL_POTENTIAL, "meter-tally"),
      h("ul", { class: "objectives" }, ...r.objectives.map((o) =>
        h("li", { class: o.met ? "met" : "unmet" }, icon(o.met ? "tick" : "cross"), h("strong", {}, o.met ? "Met. " : "Not met. "), o.description))),
      h("div", { class: "field-results" }, ...r.fields.map((f) =>
        h("div", { class: "field-result" },
          h("h4", {}, `${f.name}, ${f.crop}`),
          h("p", { class: "grown" }, h("span", { class: "num" }, `${fmt(f.harvest)} kg`), ` of ${fmt(f.potential)} kg, ${pct(f.growth)}`),
          meter(f.growth, FAIL_BELOW, "meter-growth"),
          h("p", { class: `limit limit-${f.limiting}` },
            icon(f.limiting === "water" ? "drop" : f.limiting === "nutrients" ? "heap" : "dot"),
            f.limiting === "none" ? "Nothing held it back" : `Held back by ${f.limiting}`),
          h("dl", {},
            h("dt", {}, "Water"), h("dd", {}, `${fmt(f.waterAllocated)} of ${fmt(f.waterDemand)} L`),
            h("dt", {}, "Nutrients"), h("dd", {}, `${fmt(f.nutrients)} of ${fmt(f.nutrientNeed)} units`),
            h("dt", {}, "Runoff"), h("dd", {}, `${fmt(f.runoff)} L`),
            h("dt", {}, "State"), h("dd", {}, f.status),
          ),
        ))),
      h("p", { class: "flows" }, `Runoff: ${fmt(r.runoff)} litres. Left in the reservoir: ${fmt(r.reservoirLeft)} of ${fmt(r.reservoirStart)} litres.`),
    );
    if (r.prediction) {
      out.append(h("p", { class: "guessed" },
        `You guessed ${fmt(r.prediction.value)} kg and the harvest was ${fmt(r.prediction.actual)} kg. The engine counts that as ${r.prediction.correct ? "close" : "not close"}.`));
    }
    out.append(
      h("h4", {}, "What the engine says"),
      h("ul", { class: "engine-says" }, ...r.explanation.map((line) => h("li", {}, line))),
      h("p", { class: "fingerprint" }, "Fingerprint ", h("code", {}, r.hash)),
    );
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    run();
  });
  form.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b) return;
    const example = EXAMPLES[Number(b.dataset.example ?? -1)];
    if (b.dataset.act === "reset") {
      state.water.fill(0);
      state.compost.fill(0);
      state.result = null;
      state.error = null;
      guess.value = "";
      sync();
      say("Plan cleared.");
    } else if (example) {
      state.water = [...example.water];
      state.compost = [...example.compost];
      run();
    }
  });
  guess.addEventListener("input", () => {
    if (!state.result?.prediction && !state.error) return;
    state.result = null;
    state.error = null;
    sync();
  });

  root.replaceChildren(form, out);
  sync();
}
