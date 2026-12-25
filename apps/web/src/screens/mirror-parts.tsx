// What Archive's review and Mirror both show: the evidence as readings, and the explanations of one
// season as probability bars. Composed from the model's output and the authored content only.
import type { Diagnosis, Hypothesis, MasteryEntry, Observation, Scenario } from "@aftermath/contracts";
import { Disclosure, ProbabilityBar, VisuallyHidden, probabilityBand, roundedPercent } from "../ui/kit/index.js";
import { evidenceWords } from "./words.js";
import "./mirror-parts.css";

const SOURCE: Record<Observation["source"], string> = {
  "gameplay-signal": "Your plan",
  prediction: "Prediction",
  lab: "Lab",
  assessment: "Question",
  "self-report": "Your words",
};

/** The evidence as readings: where it came from, what it is about, what it showed. */
export function EvidenceList({ items }: { items: readonly Observation[] }) {
  return (
    <ol className="evidence">
      {items.map((o) => {
        const words = evidenceWords(o);
        // The sentence is "<what it is about>: <what it showed>". The last colon splits it, because lab titles have their own.
        const cut = words.lastIndexOf(": ");
        return (
          <li key={o.id} className="evidence__item" data-source={o.source}>
            <span className="evidence__source">
              {SOURCE[o.source]}
              <VisuallyHidden>. </VisuallyHidden>
            </span>
            <span className="evidence__what">
              {cut < 0 ? words : words.slice(0, cut)}
              {cut >= 0 && <VisuallyHidden>: </VisuallyHidden>}
            </span>
            {cut >= 0 && <span className="evidence__reading">{words.slice(cut + 2)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

const KIND: Record<Hypothesis["kind"], string> = {
  sound: "Reasoning",
  misconception: "An idea",
  barrier: "The game",
  uncertain: "Not named",
};

/**
 * The model's own decision about one season: the explanation it names, or that it cannot tell yet.
 * Both are shown with the same weight; holding back is a reading too.
 */
export function Verdict({ scenario, diagnosis }: { scenario: Scenario; diagnosis: Diagnosis }) {
  const leading = !diagnosis.abstain ? diagnosis.leading : null;
  if (!leading)
    return (
      <div className="verdict" data-verdict="abstain">
        <p className="verdict__label">No call yet</p>
        <p className="verdict__name">I cannot tell yet.</p>
        <p className="verdict__reason">{diagnosis.reason} Every explanation is still open.</p>
      </div>
    );
  return (
    <div className="verdict" data-verdict="leading">
      <p className="verdict__label">Fits best so far</p>
      <p className="verdict__name">{scenario.diagnostics.hypotheses.find((h) => h.id === leading.id)?.label ?? leading.id}</p>
      <p className="verdict__reading">
        <b>{roundedPercent(leading.p)}</b> <span>{probabilityBand(leading.p)}</span>
      </p>
      <p className="verdict__reason">{diagnosis.reason}</p>
    </div>
  );
}

/**
 * Every explanation the model weighs for one season, most plausible first, each with its rounded
 * probability. The very unlikely ones after the first three fold away, still one press from view.
 */
export function Explanations({ scenario, diagnosis }: { scenario: Scenario; diagnosis: Diagnosis }) {
  const named = !diagnosis.abstain && diagnosis.leading ? diagnosis.leading.id : null;
  const row = (r: { id: string; p: number }) => {
    const h = scenario.diagnostics.hypotheses.find((x) => x.id === r.id);
    return (
      <li key={r.id} className="explanations__item" data-kind={h?.kind} data-leading={r.id === named || undefined}>
        {h && <p className="explanations__kind">{KIND[h.kind]}</p>}
        <ProbabilityBar explanation={h?.label ?? r.id} p={r.p} description={h?.plain} />
      </li>
    );
  };
  const shown = diagnosis.ranked.filter((r, i) => i < 3 || probabilityBand(r.p) !== "Very unlikely");
  const folded = diagnosis.ranked.slice(shown.length);
  return (
    <div className="explanations">
      <ol className="explanations__list">{shown.map(row)}</ol>
      {folded.length > 0 && (
        <Disclosure summary={`${folded.length} more, each very unlikely`} className="explanations__more">
          <ol className="explanations__list" start={shown.length + 1}>
            {folded.map(row)}
          </ol>
        </Disclosure>
      )}
    </div>
  );
}

/**
 * How much evidence there is about one idea, one pip per piece, by where it came from. A picture of
 * the count that is written beside it, so it is hidden from assistive technology. It is not a score.
 */
export function EvidencePips({ m }: { m: MasteryEntry }) {
  const guided = m.n - m.nIndependent - m.nAssisted;
  const pips = [
    ...Array<string>(m.nIndependent).fill("own"),
    ...Array<string>(Math.max(0, guided)).fill("guided"),
    ...Array<string>(m.nAssisted).fill("assisted"),
  ];
  return (
    <span className="pips" aria-hidden="true">
      {pips.map((kind, i) => (
        <span key={i} className="pips__pip" data-kind={kind} />
      ))}
    </span>
  );
}
