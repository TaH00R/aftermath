// Runs with ?selfcheck in the address. It works the three instruments through the page, the way a visitor would,
// and compares what the page shows with what the engine returns for the same inputs. A mismatch is a console error.
import { diagnoseDemo, EVIDENCE_OPTIONS, harvestLimits, runHarvestDemo, traceMasteryDemo } from "@aftermath/showcase";
import { h, n } from "./dom.js";

const pct = (p: number): string => `${Math.round(p * 100)}%`;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function selfcheck(): Promise<void> {
  const failed: string[] = [];
  let checks = 0;
  const same = (what: string, shown: string | null | undefined, engine: string): void => {
    checks++;
    if (shown !== engine) failed.push(`${what}: the page shows "${shown ?? "nothing"}", the engine gives "${engine}"`);
  };
  const text = (selector: string, within: ParentNode = document): string | null => within.querySelector(selector)?.textContent ?? null;
  const box = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value);

  // Harvest: after each example plan, the result must be the engine's result for the amounts now in the boxes.
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-example]")) {
    button.click();
    const plan = (kind: string): [number, number, number] => harvestLimits.fields.map((f) => box(`${kind}-${f.id}-exact`)) as [number, number, number];
    const r = runHarvestDemo({ water: plan("water"), compost: plan("compost"), prediction: null });
    const name = button.textContent ?? "plan";
    same(`${name}, total`, text(".result .big"), `${n(r.totalYield)} kg`);
    same(`${name}, fingerprint`, text(".fingerprint code"), r.hash);
    const rows = document.querySelectorAll(".field-results > li");
    r.fields.forEach((f, i) => {
      const row = rows[i];
      if (!row) return same(`${name}, ${f.name}`, null, "a row");
      const facts = [...row.querySelectorAll("dd")].map((dd) => dd.textContent);
      same(`${name}, ${f.name} harvest`, facts[0], `${n(f.harvest)} of ${n(f.potential)} kg`);
      same(`${name}, ${f.name} water`, facts[1], `${n(f.waterAllocated)} of ${n(f.waterDemand)} L needed`);
      same(`${name}, ${f.name} runoff`, facts[4], `${n(f.runoff)} L`);
      same(`${name}, ${f.name} status`, text(".fr-status", row), f.status);
    });
  }

  // Diagnosis: add the first outcome of each observation in turn; every probability must match the engine's posterior.
  const observations = document.querySelector<HTMLFormElement>("form.observations");
  const evidence: { signalId: string; outcome: string }[] = [];
  for (const q of EVIDENCE_OPTIONS) {
    const outcome = q.outcomes[0];
    const radio = [...(observations?.querySelectorAll<HTMLInputElement>("input[type=radio]") ?? [])].find((r) => r.name === q.signalId && r.value === outcome?.id);
    if (!outcome || !radio) {
      same(`diagnosis, ${q.signalId}`, null, "a radio button");
      continue;
    }
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
    evidence.push({ signalId: q.signalId, outcome: outcome.id });
    const d = diagnoseDemo(evidence);
    for (const hyp of d.hypotheses) {
      const row = [...document.querySelectorAll(".hyps > li")].find((li) => text("strong", li) === hyp.label);
      same(`diagnosis after ${evidence.length}, ${hyp.label}`, row ? text(".value", row) : null, pct(hyp.p));
    }
    same(`diagnosis after ${evidence.length}, holds back`, String(text(".verdict strong") === "The model holds back."), String(d.abstain));
  }

  // Mastery: three answers, one of them with help; the estimate must be the engine's.
  const responses = [
    { correct: true, assisted: false },
    { correct: false, assisted: true },
    { correct: true, assisted: false },
  ];
  const helped = document.querySelector<HTMLInputElement>("#mastery-helped");
  for (const r of responses) {
    if (helped) helped.checked = r.assisted;
    document.querySelector<HTMLButtonElement>(`[data-add="${r.correct ? "right" : "wrong"}"]`)?.click();
  }
  if (helped) helped.checked = false;
  const m = traceMasteryDemo(document.querySelector<HTMLSelectElement>("#mastery-idea")?.value ?? "", responses);
  same("mastery, band", text(".estimate .band"), m.band);
  same("mastery, estimate", text(".estimate .about"), `The estimate is about ${pct(m.current)}.`);

  await wait(100);
  if (failed.length) console.error(`[selfcheck] ${failed.length} of ${checks} comparisons failed.\n${failed.join("\n")}`);
  const line = failed.length ? `Self-check: ${failed.length} of ${checks} comparisons failed. See the console.` : `Self-check: all ${checks} comparisons between the page and the engine match.`;
  document.querySelector("main")?.prepend(h("p", { class: "webgl-note", id: "selfcheck" }, line));
}
