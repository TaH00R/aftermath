// One question, checked against its authored rubric. The first answer is the evidence; later tries are practice.
import type { AnswerResult } from "@aftermath/simulation";
import { useId, useState, type FormEvent } from "react";
import { assessmentById } from "../game/session.js";
import { useGame } from "../game/store.js";
import { announce, Choices, useFocusWhen } from "./ui.js";

export function Item({ id }: { id: string }) {
  const a = assessmentById(id);
  const record = useGame((g) => g.session.answers[id]);
  const hinted = useGame((g) => g.session.hints.includes(id));
  const answer = useGame((g) => g.answer);
  const showHint = useGame((g) => g.showHint);
  const [draft, setDraft] = useState<string[]>([]);
  const [choice, setChoice] = useState<string | null>(null);
  const [last, setLast] = useState<AnswerResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const uid = useId();
  const hint = useFocusWhen<HTMLParagraphElement>(hinted);
  if (!a) return null;
  const v = a.answerValidator;
  const at = (i: number): string => draft[i] ?? "";
  const set = (i: number, value: string): void => setDraft((d) => Object.assign([...d], { [i]: value }));

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    let value: unknown;
    if (v.type === "choice") {
      if (!choice) return setProblem("Choose one of the answers.");
      value = choice;
    } else {
      const raw = v.type === "numeric" ? [at(0)] : v.labels.map((_, i) => at(i));
      if (raw.some((x) => x.trim() === "" || !Number.isFinite(Number(x)))) return setProblem(v.type === "numeric" ? "Enter a number." : "Enter a number for each one.");
      value = v.type === "numeric" ? Number(raw[0]) : raw.map(Number);
    }
    setProblem(null);
    const r = answer(a.id, value);
    setLast(r);
    if (r) announce(r.feedback);
  };

  const shown = last ?? (record ? { correct: record.correct } : null);
  return (
    <form className="item" onSubmit={submit} aria-labelledby={`${uid}-prompt`} noValidate>
      <p className="context">{a.context}</p>
      {v.type === "choice" ? (
        <Choices legend={<span id={`${uid}-prompt`}>{a.prompt}</span>} options={v.options} value={choice} onChange={setChoice} />
      ) : (
        <>
          <p id={`${uid}-prompt`} className="prompt">
            {a.prompt}
          </p>
          {(v.type === "numeric" ? ["Your answer"] : v.labels).map((label, i) => (
            <div className="amount" key={label}>
              <label htmlFor={`${uid}-${i}`}>{label}</label>
              <div className="amount-row">
                <input id={`${uid}-${i}`} type="number" inputMode="decimal" step="any" value={at(i)} onChange={(e) => set(i, e.target.value)} aria-describedby={problem ? `${uid}-problem` : undefined} />
                <span className="unit">{v.unit}</span>
              </div>
            </div>
          ))}
        </>
      )}
      {problem && (
        <p id={`${uid}-problem`} className="error" role="alert">
          {problem}
        </p>
      )}
      {hinted && a.hint && (
        <p className="note" ref={hint} tabIndex={-1}>
          Hint: {a.hint} With a hint, this answer counts as assisted.
        </p>
      )}
      <div className="actions">
        <button type="submit" className={record ? undefined : "primary"}>
          {record ? "Check again, for practice" : "Check answer"}
        </button>
        {a.hint && !hinted && !record && (
          <button type="button" onClick={() => showHint(a.id)}>
            Show a hint
          </button>
        )}
      </div>
      {shown && (
        <div className="feedback">
          <p>
            <strong>{shown.correct ? "● That matches." : "○ That does not match yet."}</strong> {record && record.tries > 1 ? "Your first answer is the one that counts as evidence." : ""}
          </p>
          <p>{a.explanation}</p>
          <p>A full answer does this:</p>
          <ul>
            {a.rubric.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
