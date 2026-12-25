// The diagnosis instrument and the director's answer to it. You say what was observed; the real posterior and the
// real director say what follows. The seven explanations keep the order the scenario gives them, so each keeps its
// number on the page and its tab in the scene.
import { EVIDENCE_OPTIONS, diagnoseDemo, harvestScenario, type DiagnosisDemo, type HarvestDemoResult } from "@aftermath/showcase";
import { h, icon, say } from "../dom";
import { pct } from "../views";

const ORDER = harvestScenario.diagnostics.hypotheses;
const words = (s: string) => s.replace(/-/g, " ");
const two = (n: number) => n.toFixed(2);

export interface DiagnosisHandle {
  /** Offer the signals of the latest completed Harvest run as observations. */
  setRun(result: HarvestDemoResult | null): void;
}

export function mountDiagnosis(root: HTMLElement, directorRoot: HTMLElement, onChange: (view: DiagnosisDemo) => void): DiagnosisHandle {
  let lastRun: HarvestDemoResult | null = null;

  const groups = EVIDENCE_OPTIONS.map((q) => {
    const name = `ev-${q.signalId}`;
    const option = (value: string, text: string, checked = false) => {
      const input = h("input", { type: "radio", name, value, checked });
      return { input, el: h("label", { class: "choice" }, input, h("span", {}, text)) };
    };
    const options = [option("", "Not observed", true), ...q.outcomes.map((o) => option(o.id, o.label))];
    return { q, options, el: h("fieldset", { class: "evidence" }, h("legend", {}, q.question), ...options.map((o) => o.el)) };
  });

  const useRun = h("button", { type: "button", class: "btn btn-quiet", disabled: true }, "Use my last Harvest run");
  const clear = h("button", { type: "button", class: "btn btn-quiet" }, "Clear observations");
  const runHint = h("p", { class: "hint" }, "Run a season in the Harvest model to use it here.");
  const verdict = h("p", { class: "verdict" });
  const detail = h("p", { class: "verdict-detail" });
  const list = h("ol", { class: "explanations" });
  const form = h("form", { class: "diagnosis", novalidate: true, "aria-label": "What was observed" },
    h("p", { class: "form-lead" }, "Say what you saw someone do. Leave a question at Not observed if you did not see it."),
    ...groups.map((g) => g.el),
    h("div", { class: "actions" }, useRun, clear),
    runHint,
  );

  const says = h("p", { class: "verdict" });
  const saysDetail = h("p", { class: "verdict-detail" });
  const ranked = h("ol", { class: "ranked" });
  directorRoot.replaceChildren(
    h("p", { class: "form-lead" }, "This follows the observations you chose in the section above."),
    says, saysDetail,
    h("h3", {}, "All seven, in the order it would offer them"),
    ranked,
    h("p", { class: "legend" }, "Narrows: how much the result is expected to tell it, in bits. Bears on: how much it concerns what has not been shown. Effort: what it asks of you."),
  );

  function update(announce: boolean): void {
    const evidence = groups.flatMap((g) => {
      const picked = g.options.find((o) => o.input.checked)?.input.value ?? "";
      return picked ? [{ signalId: g.q.signalId, outcome: picked }] : [];
    });
    const d = diagnoseDemo(evidence);
    const byId = new Map(d.hypotheses.map((x) => [x.id, x]));
    const top = d.hypotheses[0];
    const topNumber = top ? ORDER.findIndex((x) => x.id === top.id) + 1 : 0;

    verdict.replaceChildren(
      icon(d.abstain ? "pause" : "point"),
      d.abstain ? "Holding back." : `Most likely: ${topNumber}. ${top?.label ?? ""}, ${pct(top?.p ?? 0)}.`,
    );
    detail.textContent = `${d.reason} Observations counted: ${d.evidenceCount}. Uncertainty left: ${two(d.entropyBits)} bits.`;
    list.replaceChildren(...ORDER.map((hyp) => {
      const p = byId.get(hyp.id)?.p ?? 0;
      const bar = h("span", { class: `weight weight-${hyp.kind}`, "aria-hidden": "true" }, h("span", {}));
      bar.style.setProperty("--v", String(p));
      return h("li", { class: !d.abstain && hyp.id === top?.id ? "lead" : "" },
        h("span", { class: "exp-head" }, h("strong", {}, hyp.label), h("span", { class: `kind kind-${hyp.kind}` }, words(hyp.kind)), h("span", { class: "num" }, pct(p))),
        bar,
        h("span", { class: "exp-plain" }, hyp.plain),
      );
    }));

    says.replaceChildren(
      icon(d.recommended ? "point" : d.proceed ? "tick" : "pause"),
      d.recommended ? `It would offer: ${d.recommended.title}.` : d.proceed ? "It offers nothing. The reasoning looks sound, so you carry on." : "It has no step to offer.",
    );
    saysDetail.textContent = d.recommended?.summary ?? "";
    saysDetail.hidden = !d.recommended;
    ranked.replaceChildren(...d.ranked.map((r) =>
      h("li", { class: r.id === d.recommended?.id ? "lead" : "" },
        h("span", { class: "exp-head" }, h("strong", {}, r.title), h("span", { class: "kind" }, words(r.kind))),
        h("span", { class: "scores" },
          h("span", {}, "Narrows ", h("span", { class: "num" }, two(r.infoGainBits))),
          h("span", {}, "Bears on ", h("span", { class: "num" }, two(r.relevance))),
          h("span", {}, "Effort ", h("span", { class: "num" }, two(r.burden))),
          h("span", {}, "Score ", h("span", { class: "num" }, two(r.score))),
        ),
      )));

    onChange(d);
    if (announce) say(`${d.abstain ? "Holding back." : `Most likely: ${top?.label ?? ""}, ${pct(top?.p ?? 0)}.`} ${d.recommended ? `Next step: ${d.recommended.title}.` : d.proceed ? "No step offered." : ""}`);
  }

  form.addEventListener("change", () => update(true));
  clear.addEventListener("click", () => {
    for (const g of groups) g.options[0]!.input.checked = true;
    update(true);
  });
  useRun.addEventListener("click", () => {
    if (!lastRun) return;
    for (const g of groups) {
      const outcome = lastRun.signals.find((s) => s.signalId === g.q.signalId)?.outcome ?? "";
      (g.options.find((o) => o.input.value === outcome) ?? g.options[0]!).input.checked = true;
    }
    update(true);
  });

  root.replaceChildren(form, h("div", { class: "result" }, h("h3", {}, "Seven explanations, weighed"), verdict, detail, list));
  update(false);

  return {
    setRun(result) {
      lastRun = result && result.ok && result.signals.length ? result : null;
      useRun.disabled = !lastRun;
      runHint.hidden = !!lastRun;
    },
  };
}
