// The mastery instrument: pick an idea, add answers, and the real update moves the estimate.
// The band is the result. The number behind it is shown small, as what the model holds, not as a score.
import { masteryConcepts, traceMasteryDemo, type MasteryDemo } from "@aftermath/showcase";
import { h, icon, say } from "../dom";

const MOST = 20;
const ANSWERS = [
  { label: "Right", correct: true, assisted: false },
  { label: "Right, with help", correct: true, assisted: true },
  { label: "Wrong", correct: false, assisted: false },
  { label: "Wrong, with help", correct: false, assisted: true },
];
const two = (n: number) => n.toFixed(2);

export function mountMastery(root: HTMLElement, onChange: (view: MasteryDemo) => void): void {
  let responses: { correct: boolean; assisted: boolean }[] = [];

  const select = h("select", { id: "ms-concept" }, ...masteryConcepts.map((c) => h("option", { value: c.id }, c.title)));
  const add = ANSWERS.map((a) => h("button", { type: "button", class: "btn btn-quiet btn-answer" }, icon(a.correct ? "tick" : "cross"), a.label));
  const undo = h("button", { type: "button", class: "btn btn-quiet" }, "Undo last answer");
  const clear = h("button", { type: "button", class: "btn btn-quiet" }, "Clear answers");
  const full = h("p", { class: "hint", hidden: true }, `${MOST} answers is the most this page keeps. Undo or clear to add more.`);
  const band = h("p", { class: "band" });
  const estimate = h("p", { class: "verdict-detail" });
  const bar = h("div", { class: "meter meter-estimate", "aria-hidden": "true" }, h("span", { class: "meter-fill" }));
  const steps = h("ol", { class: "steps" });
  const params = h("p", { class: "legend" });

  function update(announce: boolean): void {
    const m = traceMasteryDemo(select.value, responses);
    band.textContent = m.band;
    estimate.textContent = `The model's number for this idea is ${two(m.current)}, on a scale from 0 to 1.`;
    bar.style.setProperty("--v", String(m.current));
    steps.replaceChildren(...m.steps.map((s) =>
      h("li", {}, icon(s.correct ? "tick" : "cross"), `${s.correct ? "Right" : "Wrong"}${s.assisted ? ", with help" : ""}: `, h("span", { class: "num" }, `${two(s.before)} to ${two(s.after)}`))));
    steps.hidden = m.steps.length === 0;
    params.textContent = `Written by hand for this idea: it starts at ${two(m.params.prior)}. Chance of a slip ${two(m.params.slip)}, of a lucky guess ${two(m.params.guess)}, of learning it between answers ${two(m.params.transit)}.`;
    const atMost = responses.length >= MOST;
    for (const b of add) b.disabled = atMost;
    full.hidden = !atMost;
    undo.disabled = clear.disabled = responses.length === 0;
    onChange(m);
    if (announce) say(`${m.band}. The model's number is ${two(m.current)}.`);
  }

  add.forEach((b, k) =>
    b.addEventListener("click", () => {
      const a = ANSWERS[k]!;
      if (responses.length >= MOST) return;
      responses = [...responses, { correct: a.correct, assisted: a.assisted }];
      update(true);
      // The last button went grey under the finger: keep the keyboard somewhere useful.
      if (b.disabled) undo.focus();
    }));
  undo.addEventListener("click", () => {
    responses = responses.slice(0, -1);
    update(true);
    if (undo.disabled) add[0]!.focus();
  });
  clear.addEventListener("click", () => {
    responses = [];
    update(true);
    add[0]!.focus();
  });
  select.addEventListener("change", () => {
    responses = [];
    update(true);
  });

  root.replaceChildren(
    h("div", { class: "mastery" },
      h("div", { class: "pick" }, h("label", { for: "ms-concept" }, "Idea"), select),
      h("div", { class: "answers", role: "group", "aria-labelledby": "ms-add-h" },
        h("p", { id: "ms-add-h" }, "Add an answer:"),
        h("div", { class: "example-row" }, ...add),
      ),
      h("div", { class: "actions" }, undo, clear),
      full,
    ),
    h("div", { class: "result" }, h("h3", {}, "Where the estimate stands"), band, bar, estimate, steps, params),
  );
  update(false);
}
