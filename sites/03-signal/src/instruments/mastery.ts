// The mastery instrument. Answers are replayed through the real knowledge-tracing update by
// traceMasteryDemo. The band name comes from the kit; nothing here decides it.
import { masteryConcepts, traceMasteryDemo, type MasteryDemo } from "@aftermath/showcase";
import { h, meter, pct } from "../dom.js";
import { stairsForm } from "../figure/forms.js";
import type { Scene } from "../figure/window.js";

interface Out {
  scene(scene: Scene): void;
  say(text: string): void;
}

interface Kind {
  label: string;
  correct: boolean;
  assisted: boolean;
  /** The sign this kind of answer is set in, in the chart and on the figure: the denser the sign, the more the answer counts. */
  sign: string;
  /** The surface brightness that makes the figure set a step in that sign. */
  tone: number;
}
const KINDS: Kind[] = [
  { label: "Correct, without help", correct: true, assisted: false, sign: "#", tone: 1 },
  { label: "Correct, with help", correct: true, assisted: true, sign: "×", tone: 0.62 },
  { label: "Wrong, without help", correct: false, assisted: false, sign: "+", tone: 0.45 },
  { label: "Wrong, with help", correct: false, assisted: true, sign: "+", tone: 0.45 },
];
const START = { sign: "-", tone: 0.3 };
// shortcut: ten answers keep the chart inside a phone's width and the stair readable; raise it with a scrolling chart.
const MAX = 10;
const BANDS: MasteryDemo["band"][] = ["No evidence yet", "Still forming", "Developing", "Demonstrated"];
const ROWS = 20;

/** The estimate after each answer, plotted in characters: one column per answer, one row per 5%. */
function chart(start: number, kinds: Kind[], after: number[]): (Node | string)[] {
  const columns = [{ value: start, sign: START.sign }, ...kinds.map((k, i) => ({ value: after[i] ?? 0, sign: k.sign }))];
  const axis = (text: string): HTMLElement => h("span", { class: "trace__axis" }, text);
  const out: (Node | string)[] = [];
  for (let row = ROWS; row >= 1; row--) {
    out.push(axis(`${row % 5 === 0 ? `${row * 5}%`.padStart(4) : "    "} |`));
    out.push(`${columns.map((c) => (Math.round(c.value * ROWS) >= row ? ` ${c.sign}${c.sign}` : "   ")).join("")}\n`);
  }
  out.push(axis(`  0% +${"---".repeat(columns.length)}-\n      ${columns.map((_, i) => String(i).padStart(3)).join("")}`));
  return out;
}

export function masteryInstrument(root: HTMLElement, out: Out): void {
  let answers: Kind[] = [];

  const idea = h("select", { id: "mastery-idea" }, ...masteryConcepts.map((c) => h("option", { value: c.id }, c.title)));
  const adders = KINDS.map((kind) => h("button", { type: "button", class: "button" }, kind.label));
  const undo = h("button", { type: "button", class: "button" }, "Undo the last answer");
  const clear = h("button", { type: "button", class: "button" }, "Start over");
  const full = h("p", { class: "stale", hidden: true }, `${MAX} answers are as many as this instrument holds. Undo one or start over.`);
  const results = h("div", { class: "results" });
  root.replaceChildren(
    h(
      "div",
      { class: "panel", role: "group", "aria-label": "Answers for one idea" },
      h("div", { class: "idea" }, h("label", { for: idea.id }, "Idea"), idea),
      h("div", { class: "answers", role: "group", "aria-labelledby": "answers-label" }, h("p", { id: "answers-label" }, "Add an answer. The estimate moves each time."), ...adders),
      h("div", { class: "actions" }, undo, clear),
      full,
    ),
    results,
  );

  // A control that cannot act says so and stays focusable, so the keyboard never loses its place.
  const able = (button: HTMLElement, on: boolean): void => void (on ? button.removeAttribute("aria-disabled") : button.setAttribute("aria-disabled", "true"));

  function update(what: string | null): void {
    const m = traceMasteryDemo(idea.value, answers);
    const after = m.steps.map((s) => s.after);
    const atLimit = answers.length >= MAX;
    adders.forEach((b) => able(b, !atLimit));
    able(undo, answers.length > 0);
    able(clear, answers.length > 0);
    full.hidden = !atLimit;

    results.replaceChildren(
      h("h3", {}, m.title),
      h(
        "p",
        { class: "readout" },
        h("span", { class: "readout__value" }, m.band),
        h("span", { class: "readout__label" }, ` The estimate stands at ${pct(m.current)}, after ${answers.length} ${answers.length === 1 ? "answer" : "answers"}.`),
        meter(m.current, 20),
      ),
      h("ol", { class: "bands", "aria-hidden": "true" }, ...BANDS.map((band) => h("li", { "data-on": band === m.band }, band))),
      h(
        "div",
        { class: "trace", "aria-hidden": "true" },
        h("pre", {}, ...chart(m.params.prior, answers, after)),
        h("p", {}, `${START.sign} start   + wrong   × correct, with help   # correct, without help`),
      ),
      h(
        "ol",
        { class: "answerlist" },
        h("li", {}, `Start: ${pct(m.params.prior)}.`),
        ...m.steps.map((s, i) => h("li", {}, `${answers[i]?.label ?? "Answer"}: from ${pct(s.before)} to ${pct(s.after)}.`)),
      ),
      h(
        "p",
        { class: "params" },
        `The numbers written for this idea: it starts at ${pct(m.params.prior)}. Someone who knows it still slips ${pct(m.params.slip)} of the time. ` +
          `Someone who does not know it guesses right ${pct(m.params.guess)} of the time. Each answer brings a ${pct(m.params.transit)} chance of learning it.`,
      ),
    );

    out.scene({
      form: stairsForm([m.params.prior, ...after], [START.tone, ...answers.map((k) => k.tone)], MAX + 1),
      reading: {
        title: "A stair of estimates",
        brief:
          `${after.length + 1} ${after.length === 0 ? "step stands alone" : "steps stand in a row"} for the idea "${m.title}". The first is where the estimate starts. ` +
          `Each step after it is the estimate after one answer, and it is as tall as that estimate. A step is brighter when the answer was correct, and brightest when it was correct without help. ` +
          (answers.length < MAX ? `${MAX - answers.length} more places to the right are flat and faint: answers not added yet. ` : "") +
          `The band is ${m.band}.`,
        lines: [`Step 1, the start: ${pct(m.params.prior)}.`, ...m.steps.map((s, i) => `Step ${i + 2}, ${(answers[i]?.label ?? "answer").toLowerCase()}: ${pct(s.after)}.`)],
      },
    });
    if (what) out.say(`${what} The estimate stands at ${pct(m.current)}. Band: ${m.band}.`);
  }

  adders.forEach((button, i) =>
    button.addEventListener("click", () => {
      const kind = KINDS[i];
      if (!kind) return;
      if (answers.length >= MAX) return out.say(full.textContent ?? "");
      answers = [...answers, kind];
      update(`Answer added: ${kind.label.toLowerCase()}.`);
    }),
  );
  undo.addEventListener("click", () => {
    if (answers.length === 0) return;
    answers = answers.slice(0, -1);
    update("The last answer is removed.");
  });
  clear.addEventListener("click", () => {
    if (answers.length === 0) return;
    answers = [];
    update("All answers are removed.");
  });
  idea.addEventListener("change", () => update(`Idea: ${idea.selectedOptions[0]?.textContent ?? ""}.`));
  update(null);
}
