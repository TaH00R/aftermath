import { useContext, useId, useMemo, useState, type CSSProperties } from "react";
import { diagnoseDemo, EVIDENCE_OPTIONS, masteryConcepts, traceMasteryDemo } from "@aftermath/showcase";
import { Button } from "@/components/fabricui/button";
import { ProgressSteps } from "@/components/fabricui/progress";
import { RadioGroup } from "@/components/fabricui/radio";
import { NEXT, SHOWN, WHY } from "./copy";
import { AsText, Meter, pct } from "./ui";

type Answer = { correct: boolean; assisted: boolean };
const NONE = "";   // the "Not observed" choice

/** What the station's instruments hold. It lives in the page, so the sheet and the text view agree. */
export function useStation(announce: (message: string) => void) {
  const [seen, setSeen] = useState<Record<string, string>>({});
  const [concept, setConcept] = useState(masteryConcepts[0]?.id ?? "");
  const [answers, setAnswers] = useState<Answer[]>([]);
  // the engine's own order before any evidence: the rows keep it, so a bar moves and its row does not
  const order = useMemo(() => diagnoseDemo([]).hypotheses.map(h => h.id), []);
  const diagnosis = useMemo(
    () => diagnoseDemo(EVIDENCE_OPTIONS.flatMap(q => (seen[q.signalId] ? [{ signalId: q.signalId, outcome: seen[q.signalId]! }] : []))),
    [seen],
  );
  const mastery = useMemo(() => traceMasteryDemo(concept, answers), [concept, answers]);
  return {
    seen, order, diagnosis, concept, answers, mastery,
    observe: (signalId: string, outcome: string) => {
      const next = { ...seen, [signalId]: outcome };
      setSeen(next);
      const d = diagnoseDemo(EVIDENCE_OPTIONS.flatMap(q => (next[q.signalId] ? [{ signalId: q.signalId, outcome: next[q.signalId]! }] : [])));
      announce(d.abstain ? `${WHY.holding} ${d.reason}` : `${WHY.naming} ${d.hypotheses[0]?.label ?? ""}. ${d.reason}`);
    },
    clearSeen: () => { setSeen({}); announce(`${WHY.holding} ${diagnoseDemo([]).reason}`); },
    setConcept: (id: string) => { setConcept(id); setAnswers([]); },
    answer: (a: Answer) => {
      const next = [...answers, a];
      setAnswers(next);
      announce(`${SHOWN.band}: ${traceMasteryDemo(concept, next).band}.`);
    },
    undo: () => setAnswers(answers.slice(0, -1)),
    clearAnswers: () => setAnswers([]),
  };
}

type S = ReturnType<typeof useStation>;

function Diagnosis({ s }: { s: S }) {
  const id = useId();
  const d = s.diagnosis;
  const byId = new Map(d.hypotheses.map(h => [h.id, h]));
  const lead = d.abstain ? null : d.hypotheses[0];
  return (
    <section className="inst diagnosis flex flex-col gap-5" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{WHY.heading}</h3>
      <div className="prose">{WHY.text.map(p => <p key={p}>{p}</p>)}</div>

      <div className="reading -mx-2 flex flex-col gap-1 px-2 pb-3 pt-2" data-reading={d.abstain ? "abstain" : "named"}>
        <h4 id={`${id}-reading`}>{WHY.readingHeading}</h4>
        <p className="text-[0.9375rem]">
          <span aria-hidden="true">{d.abstain ? "◇ " : "◆ "}</span>
          <strong className="font-medium">{d.abstain ? WHY.holding : `${WHY.naming} ${lead?.label}.`}</strong>{" "}
          <span className="text-mid">{d.reason}</span>
        </p>
        <ul aria-labelledby={`${id}-reading`} className="mt-1">
          {s.order.map(hid => {
            const h = byId.get(hid);
            return h && (
              <li key={hid} className="reading-row">
                <span>{h.label}</span>
                <Meter share={h.p} size="lg" ink={lead?.id === hid ? "var(--color-recovery)" : "var(--color-scientific)"} />
                <span className="num text-right">{pct(h.p)}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex flex-col gap-1">
        <h4>{WHY.observeHeading}</h4>
        <p className="text-[0.9375rem] text-mid">{WHY.observeHint}</p>
      </div>
      {EVIDENCE_OPTIONS.map(q => (
        <div key={q.signalId} className="flex flex-col">
          <p id={`${id}-${q.signalId}`} className="font-medium">{q.question}</p>
          <RadioGroup
            aria-labelledby={`${id}-${q.signalId}`}
            data-signal={q.signalId}
            value={s.seen[q.signalId] ?? NONE}
            onValueChange={v => s.observe(q.signalId, v)}
            options={[{ value: NONE, label: WHY.notObserved }, ...q.outcomes.map(o => ({ value: o.id, label: o.label }))]}
          />
        </div>
      ))}
      <div><Button variant="ghost" onClick={s.clearSeen}>{WHY.clear}</Button></div>
      <p className="note">{WHY.boundary}</p>

      <div className="flex flex-col gap-2">
        <h4>{WHY.plainHeading}</h4>
        <dl className="flex flex-col gap-2 text-[0.9375rem]">
          {s.order.map(hid => {
            const h = byId.get(hid);
            return h && <div key={hid}><dt className="font-medium">{h.label}</dt><dd className="m-0 text-mid">{h.plain}</dd></div>;
          })}
        </dl>
      </div>
    </section>
  );
}

function NextStep({ s }: { s: S }) {
  const id = useId();
  const d = s.diagnosis;
  const two = (n: number) => n.toFixed(2);
  return (
    <section className="inst flex flex-col gap-5" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{NEXT.heading}</h3>
      <div className="prose">{NEXT.text.map(p => <p key={p}>{p}</p>)}</div>
      <p data-next={d.recommended?.id ?? (d.proceed ? "proceed" : "none")}>
        {d.recommended ? (
          <><strong className="font-medium">{NEXT.offer} {d.recommended.title}.</strong> <span className="text-mid">{d.recommended.summary}</span></>
        ) : (
          <strong className="font-medium">{d.proceed ? NEXT.proceed : NEXT.nothing}</strong>
        )}
      </p>
      <div>
        <table className="steps">
          <caption>{NEXT.tableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{NEXT.cols.step}</th>
              <th scope="col" className="num">{NEXT.cols.narrows}</th>
              <th scope="col" className="num">{NEXT.cols.bears}</th>
              <th scope="col" className="num">{NEXT.cols.effort}</th>
              <th scope="col" className="num">{NEXT.cols.score}</th>
            </tr>
          </thead>
          <tbody>
            {d.ranked.map(r => (
              <tr key={r.id}>
                <th scope="row" className="text-text">{r.title} <span className="font-normal text-mid">({r.kind})</span></th>
                <td className="num">{two(r.infoGainBits)}</td>
                <td className="num">{two(r.relevance)}</td>
                <td className="num">{two(r.burden)}</td>
                <td className="num">{two(r.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const BANDS = ["Still forming", "Developing", "Demonstrated"];

function Mastery({ s }: { s: S }) {
  const id = useId();
  const asText = useContext(AsText);
  const m = s.mastery;
  const kind = (a: Answer) => (a.correct ? (a.assisted ? SHOWN.answers.helped : SHOWN.answers.correct) : a.assisted ? SHOWN.answers.wrongHelped : SHOWN.answers.wrong);
  // the band as steps: a coarse reading, drawn coarsely (Demonstrated fills all three)
  const step = BANDS.indexOf(m.band);
  return (
    <section className="inst flex flex-col gap-5" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{SHOWN.heading}</h3>
      <div className="prose">{SHOWN.text.map(p => <p key={p}>{p}</p>)}</div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-idea`} className="font-medium">{SHOWN.idea}</label>
        <select id={`${id}-idea`} className="field" value={s.concept} onChange={e => s.setConcept(e.target.value)}>
          {masteryConcepts.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>

      <div className="flex flex-col gap-2" data-band={m.band}>
        <p className="text-[1.0625rem]">{SHOWN.band}: <strong className="font-head text-[1.25rem] font-medium">{m.band}</strong></p>
        {!asText && (
          <div className="max-w-[18rem]">
            {/* (no evidence yet: the three empty tracks, nothing lit) */}
            <ProgressSteps aria-hidden="true" steps={BANDS.length} value={step < 0 ? 0 : step === BANDS.length - 1 ? BANDS.length : step} style={step < 0 ? ({ "--fill": "transparent" } as CSSProperties) : undefined} />
          </div>
        )}
      </div>

      <div role="group" aria-labelledby={`${id}-add`} className="flex flex-col gap-2">
        <h4 id={`${id}-add`}>{SHOWN.add}</h4>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => s.answer({ correct: true, assisted: false })}>{SHOWN.answers.correct}</Button>
          <Button variant="soft" onClick={() => s.answer({ correct: true, assisted: true })}>{SHOWN.answers.helped}</Button>
          <Button variant="soft" onClick={() => s.answer({ correct: false, assisted: false })}>{SHOWN.answers.wrong}</Button>
          <Button variant="soft" onClick={() => s.answer({ correct: false, assisted: true })}>{SHOWN.answers.wrongHelped}</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={s.undo} disabled={!s.answers.length}>{SHOWN.undo}</Button>
          <Button variant="ghost" onClick={s.clearAnswers} disabled={!s.answers.length}>{SHOWN.clear}</Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h4>{SHOWN.traceHeading}</h4>
        {m.steps.length === 0 ? <p className="text-[0.9375rem] text-mid">{SHOWN.none}</p> : (
          <ol className="flex list-decimal flex-col gap-1 pl-6 text-[0.9375rem]">
            {m.steps.map((st, i) => (
              <li key={i}>{kind(st)}: <span className="num">{st.before.toFixed(2)}</span> to <span className="num">{st.after.toFixed(2)}</span></li>
            ))}
          </ol>
        )}
      </div>

      <div className="note flex flex-col gap-1.5">
        <p>{SHOWN.honesty}</p>
        <p>
          {SHOWN.authored}: <span className="num">prior {m.params.prior}, slip {m.params.slip}, guess {m.params.guess}, transit {m.params.transit}</span>.
        </p>
      </div>
    </section>
  );
}

export function Station({ s }: { s: S }) {
  return (
    <div className="flex flex-col gap-10">
      <Diagnosis s={s} />
      <hr className="border-rule" />
      <NextStep s={s} />
      <hr className="border-rule" />
      <Mastery s={s} />
    </div>
  );
}
