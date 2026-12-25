// One question, checked against its authored rubric. The first answer is the evidence; later tries are practice.
import type { Assessment } from "@aftermath/contracts";
import { useId, useState, type FormEvent } from "react";
import { assessmentById } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, ChoiceList, NumberField, StatusTag, announce, formatNumber } from "../ui/kit/index.js";
import { useFocusWhen } from "./ui.js";
import "./lab-item.css";

const SPOKEN: Record<string, string> = { L: "litres", kW: "kilowatts", kg: "kilograms", mL: "millilitres" };

/** The answer as the boxes hold it: one entry per box, or the chosen option's id. */
type Draft = { numbers: (number | null)[]; choice: string | null };

function draftOf(answer: unknown): Draft {
  if (typeof answer === "string") return { numbers: [], choice: answer };
  if (typeof answer === "number") return { numbers: [answer], choice: null };
  if (Array.isArray(answer)) return { numbers: answer.map((x) => (Number.isFinite(Number(x)) ? Number(x) : null)), choice: null };
  return { numbers: [], choice: null };
}

/** What the learner sent, part by part, each marked against the authored answer. Shown only after a check. */
function Sent({ a, answer }: { a: Assessment; answer: unknown }) {
  const v = a.answerValidator;
  if (v.type === "choice") {
    const label = v.options.find((o) => o.id === answer)?.label ?? String(answer);
    return (
      <p className="item__sent">
        You chose <b>{label}</b>.
      </p>
    );
  }
  if (v.type === "numeric") {
    return (
      <p className="item__sent">
        You answered <b>{formatNumber(Number(answer))}</b> {v.unit}.
      </p>
    );
  }
  const xs = Array.isArray(answer) ? answer.map(Number) : [];
  return (
    <ul className="item__parts" role="list">
      {v.labels.map((label, i) => {
        const x = xs[i];
        const ok = x !== undefined && Number.isFinite(x) && Math.abs(x - (v.target[i] ?? 0)) <= v.tolerance;
        return (
          <li key={label} className="item__part" data-ok={ok || undefined}>
            <span className="item__part-label">{label}</span>
            <span className="item__part-value">
              {x === undefined ? "none" : formatNumber(x)} {v.unit}
            </span>
            <StatusTag status={ok ? "ok" : "warning"}>{ok ? "Matches" : "Does not match"}</StatusTag>
          </li>
        );
      })}
    </ul>
  );
}

export function Item({ id }: { id: string }) {
  const a = assessmentById(id);
  const record = useGame((g) => g.session.answers[id]);
  const hinted = useGame((g) => g.session.hints.includes(id));
  const answer = useGame((g) => g.answer);
  const showHint = useGame((g) => g.showHint);
  // The boxes start from the answer that was recorded, so the feedback is read beside it.
  const [draft, setDraft] = useState<Draft>(() => draftOf(record?.answer));
  const [last, setLast] = useState<{ correct: boolean; answer: unknown } | null>(null);
  const [problem, setProblem] = useState(false);
  const uid = useId();
  const hint = useFocusWhen<HTMLDivElement>(hinted);
  if (!a) return null;
  const v = a.answerValidator;
  const labels = v.type === "numeric" ? ["Your answer"] : v.type === "vector" ? v.labels : [];
  const at = (i: number): number | null => draft.numbers[i] ?? null;

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    let value: unknown;
    if (v.type === "choice") {
      if (!draft.choice) return setProblem(true);
      value = draft.choice;
    } else {
      const xs = labels.map((_, i) => at(i));
      if (xs.some((x) => x === null)) return setProblem(true);
      value = v.type === "numeric" ? xs[0] : xs;
    }
    setProblem(false);
    const r = answer(a.id, value);
    if (!r) return;
    setLast({ correct: r.correct, answer: value });
    announce(r.correct ? "That matches. The reason is below the answer." : "That does not match yet. The reason is below the answer.");
  };

  const shown = last ?? (record ? { correct: record.correct, answer: record.answer } : null);
  return (
    <form className="item" onSubmit={submit} aria-labelledby={`${uid}-context`} noValidate data-result={shown ? (shown.correct ? "matches" : "differs") : undefined}>
      <p className="item__context" id={`${uid}-context`}>
        {a.context}
      </p>
      <p className="item__prompt">{a.prompt}</p>
      {hinted && a.hint && (
        <div className="item__hint" ref={hint} tabIndex={-1}>
          <p className="item__label">Hint</p>
          <p>{a.hint}</p>
          <p className="item__hint-cost">You asked for this hint, so this answer counts as assisted.</p>
        </div>
      )}
      <div className="item__answer">
        {v.type === "choice" ? (
          <ChoiceList
            legend="Your answer"
            options={v.options.map((o) => ({ value: o.id, label: o.label }))}
            value={draft.choice}
            onChange={(choice) => setDraft((d) => ({ ...d, choice }))}
            error={problem && !draft.choice ? "Choose one of the answers." : undefined}
          />
        ) : (
          <div className="item__fields" data-count={labels.length}>
            {labels.map((label, i) => (
              <NumberField
                key={label}
                id={`${uid}-${i}`}
                label={label}
                unit={v.unit}
                unitLabel={SPOKEN[v.unit]}
                multipleOf="any"
                value={at(i)}
                onChange={(n) => setDraft((d) => ({ ...d, numbers: Object.assign([...d.numbers], { [i]: n }) }))}
                error={problem && at(i) === null ? "Enter a number." : undefined}
              />
            ))}
          </div>
        )}
        <div className="item__actions">
          <Button type="submit" variant={record ? "quiet" : "primary"}>
            {record ? "Check again, for practice" : "Check answer"}
          </Button>
          {a.hint && !hinted && !record && (
            <span className="item__hint-offer">
              <Button onClick={() => showHint(a.id)}>Show a hint</Button>
              <span className="item__hint-cost">With a hint, your answer counts as assisted.</span>
            </span>
          )}
        </div>
      </div>
      {shown && (
        <div className="item__feedback">
          <div className="item__verdict">
            <StatusTag status={shown.correct ? "ok" : "warning"}>{shown.correct ? "That matches" : "That does not match yet"}</StatusTag>
            {record?.assisted && <span className="item__assisted">Counted as assisted</span>}
          </div>
          <Sent a={a} answer={shown.answer} />
          {record && record.tries > 1 && <p className="item__evidence">Your first answer is the one that counts as evidence. Later checks are practice.</p>}
          <p className="item__label">Why</p>
          <p className="item__explanation">{a.explanation}</p>
          <p className="item__label">A full answer does this</p>
          <ul className="item__rubric">
            {a.rubric.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
