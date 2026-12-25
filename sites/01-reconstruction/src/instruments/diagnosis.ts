// The diagnosis instrument: choose observations, see the engine's real posterior and what the director would offer.
import { diagnoseDemo, EVIDENCE_OPTIONS, harvestScenario } from "@aftermath/showcase";
import { announce, h, icon } from "../dom.js";

const pct = (p: number): string => `${Math.round(p * 100)}%`;

export function mountDiagnosis(panel: HTMLElement, next: HTMLElement): void {
  // Observations: one radio group per signal. "Not observed" sends nothing: missing evidence is not failure.
  const groups = EVIDENCE_OPTIONS.map((q) =>
    h(
      "fieldset",
      { class: "observe" },
      h("legend", {}, q.question),
      ...[{ id: "", label: "Not observed" }, ...q.outcomes].map((o, i) =>
        h("label", { class: "radio" }, h("input", { type: "radio", name: q.signalId, value: o.id, checked: i === 0 }), h("span", {}, o.label)),
      ),
    ),
  );
  const form = h("form", { class: "observations" }, ...groups, h("p", { class: "form-foot" }, h("button", { type: "reset" }, "Clear observations")));

  // Explanations: fixed order (the scenario's), so each bar can be watched as it moves.
  const rows = new Map(
    harvestScenario.diagnostics.hypotheses.map((hyp) => {
      const value = h("span", { class: "value" });
      const fill = h("span", {});
      const named = h("span", { class: "named", hidden: true }, icon("check"), "Named by the model");
      const row = h(
        "li",
        {},
        h("div", { class: "hyp-head" }, h("strong", {}, hyp.label), named, value),
        h("div", { class: "meter", "aria-hidden": "true" }, fill),
        h("p", { class: "plain" }, hyp.plain),
      );
      return [hyp.id, { row, value, fill, named }] as const;
    }),
  );
  const verdict = h("p", { class: "verdict" });
  const basis = h("p", { class: "basis" });
  const offer = h("p", { class: "offer" });
  const scores = h("tbody", {});

  function update(say: boolean): void {
    const evidence = EVIDENCE_OPTIONS.flatMap((q) => {
      const outcome = new FormData(form).get(q.signalId);
      return typeof outcome === "string" && outcome !== "" ? [{ signalId: q.signalId, outcome }] : [];
    });
    const d = diagnoseDemo(evidence);
    const leading = d.hypotheses[0];
    for (const hyp of d.hypotheses) {
      const r = rows.get(hyp.id);
      if (!r) continue;
      r.value.textContent = pct(hyp.p);
      r.fill.style.width = `${(hyp.p * 100).toFixed(1)}%`;
      r.named.hidden = d.abstain || hyp.id !== leading?.id;
    }
    const headline = d.abstain ? "The model holds back." : `The model names one: ${leading?.label ?? ""}.`;
    verdict.replaceChildren(h("strong", {}, headline), ` ${d.reason}`);
    basis.textContent = `${d.evidenceCount} of ${EVIDENCE_OPTIONS.length} observations in. Uncertainty left: ${d.entropyBits.toFixed(2)} bits.`;

    const offered = d.proceed
      ? "The reasoning looks sound, so it offers nothing and lets you carry on."
      : d.recommended
        ? null
        : "Nothing it could offer is worth the effort here, so you carry on.";
    offer.replaceChildren(...(offered ? [offered] : [h("span", { class: "lead" }, "It would offer "), h("strong", {}, d.recommended?.title ?? ""), h("span", { class: "summary" }, d.recommended?.summary ?? "")]));
    scores.replaceChildren(
      ...d.ranked.map((o) =>
        h(
          "tr",
          {},
          h("th", { scope: "row" }, o.title),
          h("td", {}, o.infoGainBits.toFixed(2)),
          h("td", {}, o.relevance.toFixed(2)),
          h("td", {}, o.burden.toFixed(2)),
          h("td", {}, o.score.toFixed(2)),
        ),
      ),
    );
    if (say) announce(`${headline} ${offered ?? `It would offer ${d.recommended?.title ?? ""}.`}`);
  }

  form.addEventListener("change", () => update(true));
  // The reset event fires before the controls change back, so read them on the next tick.
  form.addEventListener("reset", () => setTimeout(() => update(true)));

  panel.replaceChildren(
    form,
    h("div", { class: "explanations" }, h("h3", {}, "How likely each explanation is"), h("ul", { class: "hyps" }, ...[...rows.values()].map((r) => r.row)), verdict, basis),
  );
  next.replaceChildren(
    h(
      "div",
      { class: "instrument" },
      offer,
      h(
        "details",
        {},
        h("summary", {}, "How it scored all seven"),
        h(
          "div",
          { class: "table-scroll", tabindex: 0, role: "region", "aria-label": "Scores for the seven options" },
          h(
            "table",
            {},
            h(
              "thead",
              {},
              h(
                "tr",
                {},
                h("th", { scope: "col" }, "Option"),
                h("th", { scope: "col" }, "Narrows it down, in bits"),
                h("th", { scope: "col" }, "Bears on what is not shown"),
                h("th", { scope: "col" }, "Effort"),
                h("th", { scope: "col" }, "Score"),
              ),
            ),
            scores,
          ),
        ),
      ),
    ),
  );
  update(false);
}
