// The diagnosis instrument. Observations go to the real posterior update and the real director
// through diagnoseDemo. Probabilities are shown as rounded percentages of explanations, never as a score of a person.
import { diagnoseDemo, EVIDENCE_OPTIONS, harvestScenario, type DiagnosisDemo } from "@aftermath/showcase";
import { h, mark, meter, pct } from "../dom.js";
import { stonesForm } from "../figure/forms.js";
import type { Scene } from "../figure/window.js";
import type { Signals } from "./harvest.js";

interface Out {
  scene(scene: Scene): void;
  say(text: string): void;
}

/** The copy deck's words for the kinds of step. */
const KIND: Record<string, string> = { lab: "short lab", probe: "one-question check", clarification: "clearer way to read or enter it", "worked-example": "worked example" };
const two = (n: number): string => n.toFixed(2);

export function diagnosisInstrument(root: HTMLElement, nextStep: HTMLElement, out: Out): { offer(signals: Signals): void } {
  // The stones stand in the order the scenario lists the explanations, so they keep their places as the ranking moves.
  const order = harvestScenario.diagnostics.hypotheses.map((x) => x.id);
  let lastRun: Signals = [];

  const choice = (name: string, value: string, label: string): HTMLElement =>
    h("label", { class: "choice" }, h("input", { type: "radio", name, value, checked: value === "" }), h("span", {}, label));
  // Not the disabled attribute: the button stays in the tab order and says what it is waiting for.
  const fromRun = h("button", { type: "button", class: "button", "aria-disabled": "true" }, "Use what the last Harvest run showed");
  const noRun = h("p", { class: "stale", hidden: true }, "No season has run yet. Run one in the Harvest instrument first.");
  const clear = h("button", { type: "button", class: "button" }, "Clear the observations");
  const form = h(
    "form",
    { class: "panel", "aria-label": "Observations" },
    ...EVIDENCE_OPTIONS.map((option) =>
      h(
        "fieldset",
        { class: "question" },
        h("legend", {}, option.question),
        h("div", { class: "choices" }, choice(option.signalId, "", "Not observed"), ...option.outcomes.map((o) => choice(option.signalId, o.id, o.label))),
      ),
    ),
    h("div", { class: "actions" }, fromRun, clear),
    noRun,
  );
  const results = h("div", { class: "results" });
  root.replaceChildren(form, results);

  const group = (signalId: string): RadioNodeList | null => form.elements.namedItem(signalId) as RadioNodeList | null;
  const evidence = (): Signals => EVIDENCE_OPTIONS.map((o) => ({ signalId: o.signalId, outcome: group(o.signalId)?.value ?? "" })).filter((e) => e.outcome !== "");

  function sceneOf(d: DiagnosisDemo): Scene {
    const inOrder = order.map((id) => d.hypotheses.find((x) => x.id === id)).filter((x) => x !== undefined);
    const top = d.hypotheses[0];
    return {
      form: stonesForm(inOrder.map((x) => x.p), d.abstain || !top ? null : order.indexOf(top.id)),
      reading: {
        title: "A row of standing stones",
        brief:
          `${inOrder.length} stones stand in a row, one for each explanation, each as tall as its probability. ` +
          (d.abstain || !top ? "All of them are set in the same signs, because the model is holding back." : `The stone for "${top.label}" is set in the brightest signs, because the model names it.`),
        lines: inOrder.map((x, i) => `Stone ${i + 1}, ${x.label}: ${pct(x.p)}.`),
      },
    };
  }

  function update(announce: boolean): void {
    const d = diagnoseDemo(evidence());
    const top = d.hypotheses[0];
    const verdict = d.abstain || !top ? "It holds back." : d.proceed ? "It finds the reasoning sound." : `It names a likely cause: ${top.label}.`;
    results.replaceChildren(
      h("h3", {}, "What the model makes of that"),
      h("p", { class: "verdict" }, mark(d.abstain ? "◆" : "●"), " ", h("strong", {}, verdict), ` ${d.reason} Observations used: ${d.evidenceCount}.`),
      h(
        "ol",
        { class: "explanations" },
        ...d.hypotheses.map((x) =>
          h("li", {}, h("span", { class: "explanations__label" }, x.label), h("span", { class: "explanations__share" }, pct(x.p), " ", meter(x.p)), h("span", { class: "explanations__plain" }, x.plain)),
        ),
      ),
    );

    const offer = d.recommended
      ? [mark("●"), " ", h("strong", {}, `It would offer: ${d.recommended.title}.`), ` ${d.recommended.summary}`]
      : [mark("○"), " ", h("strong", {}, "It offers nothing."), d.proceed ? " The reasoning looks sound, so you carry on." : " No step scores above zero yet."];
    nextStep.replaceChildren(
      h("p", { class: "verdict" }, ...offer),
      h("h3", {}, "How the steps score right now"),
      h(
        "ol",
        { class: "steps" },
        ...d.ranked.map((r) =>
          h(
            "li",
            {},
            h("span", { class: "steps__title" }, r.title, h("span", { class: "dim" }, `, a ${KIND[r.kind] ?? r.kind}`)),
            h("span", { class: "steps__score" }, `Narrows down ${two(r.infoGainBits)} bits. Bears on ${two(r.relevance)}. Effort ${two(r.burden)}. Score ${two(r.score)}.`),
          ),
        ),
      ),
    );

    out.scene(sceneOf(d));
    if (announce) out.say(`${verdict} ${d.reason} ${d.recommended ? `It would offer: ${d.recommended.title}.` : "It offers nothing."}`);
  }

  form.addEventListener("change", () => update(true));
  clear.addEventListener("click", () => {
    form.reset();
    update(true);
  });
  fromRun.addEventListener("click", () => {
    noRun.hidden = lastRun.length > 0;
    if (lastRun.length === 0) return out.say(noRun.textContent ?? "");
    for (const signal of lastRun) {
      const radios = group(signal.signalId);
      if (radios) radios.value = signal.outcome;
    }
    update(true);
  });
  update(false);

  return {
    offer(signals) {
      lastRun = signals;
      noRun.hidden = true;
      if (signals.length > 0) fromRun.removeAttribute("aria-disabled");
      else fromRun.setAttribute("aria-disabled", "true");
    },
  };
}
