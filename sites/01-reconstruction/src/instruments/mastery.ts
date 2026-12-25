// The mastery instrument: add answers for one idea and watch the engine's real estimate and its band move.
import { masteryConcepts, traceMasteryDemo } from "@aftermath/showcase";
import { announce, h, icon } from "../dom.js";

const pct = (p: number): string => `${Math.round(p * 100)}%`;

export function mountMastery(panel: HTMLElement): void {
  let responses: { correct: boolean; assisted: boolean }[] = [];

  const idea = h("select", { id: "mastery-idea" }, ...masteryConcepts.map((c) => h("option", { value: c.id }, c.title)));
  const helped = h("input", { type: "checkbox", id: "mastery-helped" });
  const band = h("p", { class: "band" });
  const about = h("p", { class: "about" });
  const marker = h("span", {});
  const history = h("ol", { class: "answers" });
  const params = h("dl", { class: "facts" });

  function update(say: boolean): void {
    const m = traceMasteryDemo(idea.value, responses);
    band.textContent = m.band;
    about.textContent = `The estimate is about ${pct(m.current)}.`;
    marker.style.left = `${(m.current * 100).toFixed(1)}%`;
    history.replaceChildren(
      ...m.steps.map((s) =>
        h(
          "li",
          { "data-correct": String(s.correct) },
          icon(s.correct ? "check" : "cross"),
          `${s.correct ? "Right" : "Wrong"}, ${s.assisted ? "with help" : "without help"}: about ${pct(s.before)} to about ${pct(s.after)}`,
        ),
      ),
    );
    history.hidden = m.steps.length === 0;
    params.replaceChildren(
      ...(
        [
          ["Estimate before any answer", m.params.prior],
          ["Chance of a wrong answer when the idea is known", m.params.slip],
          ["Chance of a right answer when it is not", m.params.guess],
          ["Chance of picking it up between answers", m.params.transit],
        ] as const
      ).map(([term, value]) => h("div", {}, h("dt", {}, term), h("dd", {}, value.toFixed(2)))),
    );
    if (say) announce(`${m.band}. The estimate is about ${pct(m.current)}.`);
  }

  const form = h(
    "form",
    { class: "mastery" },
    h("div", { class: "pick" }, h("label", { for: "mastery-idea" }, "Idea"), idea),
    h("label", { class: "check" }, helped, h("span", {}, "The next answer had help")),
    h(
      "div",
      { class: "run" },
      h("button", { type: "button", "data-add": "right" }, "Add a right answer"),
      h("button", { type: "button", "data-add": "wrong" }, "Add a wrong answer"),
      h("button", { type: "button", "data-add": "undo" }, "Undo"),
      h("button", { type: "button", "data-add": "clear" }, "Start over"),
    ),
  );
  form.addEventListener("submit", (event) => event.preventDefault());
  idea.addEventListener("change", () => {
    responses = [];
    update(true);
  });
  form.addEventListener("click", (event) => {
    const action = (event.target as HTMLElement).closest("button")?.dataset.add;
    if (!action) return;
    if (action === "undo") responses = responses.slice(0, -1);
    else if (action === "clear") responses = [];
    else responses = [...responses, { correct: action === "right", assisted: helped.checked }];
    update(true);
  });

  panel.replaceChildren(
    form,
    h(
      "div",
      { class: "estimate" },
      h("h3", {}, "The estimate for this idea"),
      band,
      h("div", { class: "track", "aria-hidden": "true" }, marker),
      h("div", { class: "scale", "aria-hidden": "true" }, h("span", {}, "0%"), h("span", {}, "100%")),
      about,
      history,
      h("details", {}, h("summary", {}, "The four numbers written by hand for this idea"), params),
    ),
  );
  update(false);
}
