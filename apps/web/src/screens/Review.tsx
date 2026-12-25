// Archive's review: what it saw, which explanations it is weighing and how sure it is, one suggested
// next step with its reason, and the alternatives. Every line is composed from the model's output.
import { activeAttempt, directorFor, interventionById, learnerOf, mainOf, planFor } from "../game/session.js";
import { scenarioById } from "../content.js";
import { useEffect, useRef } from "react";
import { useGame } from "../game/store.js";
import { evidenceWords, excludedWords, likelihoodWords, percent, whySuggested } from "./words.js";

export function Review() {
  const session = useGame((g) => g.session);
  const openIntervention = useGame((g) => g.openIntervention);
  const skipIntervention = useGame((g) => g.skipIntervention);
  const openEcho = useGame((g) => g.openEcho);
  const tryAgain = useGame((g) => g.tryAgain);
  const startRetry = useGame((g) => g.startRetry);
  const goTo = useGame((g) => g.goTo);
  const open = useGame((g) => g.open);
  // Declining a suggestion replaces it with the next one (or none): focus goes to that section's heading.
  const next = useRef<HTMLHeadingElement>(null);
  const skips = useRef(session.skipped.length);
  useEffect(() => {
    if (session.skipped.length > skips.current) next.current?.focus();
    skips.current = session.skipped.length;
  }, [session.skipped.length]);
  const attempt = activeAttempt(session);
  if (!attempt) {
    return (
      <>
        <h1 tabIndex={-1}>Nothing to review yet</h1>
        <p>Archive reviews a season after it has run.</p>
        <button type="button" className="primary" onClick={() => goTo("world")}>
          Go to the city
        </button>
      </>
    );
  }
  const crisis = mainOf(scenarioById(attempt.scenarioId));
  const d = directorFor(session, crisis);
  const hypothesis = (id: string) => crisis.diagnostics.hypotheses.find((h) => h.id === id);
  const seen = (learnerOf(session).hypotheses[crisis.id]?.evidence ?? []).flatMap((e) => session.observations.filter((o) => o.id === e.obsId));
  const leading = d.diagnosis.leading ? hypothesis(d.diagnosis.leading.id) : undefined;
  const suggested = d.ranked.find((r) => r.interventionId === d.recommended);
  const others = d.ranked.filter((r) => r.interventionId !== d.recommended);
  const hasRetry = Boolean(planFor(crisis.district)?.retry);

  return (
    <>
      <h1 tabIndex={-1}>Archive's review</h1>
      <p className="lede">This is about one season and the evidence from it. It is not a judgement of you.</p>

      <section aria-labelledby="saw-h">
        <h2 id="saw-h">What I saw</h2>
        {seen.length === 0 ? (
          <p>Nothing yet that tells me how you reasoned.</p>
        ) : (
          <ul>
            {seen.map((o) => (
              <li key={o.id}>{evidenceWords(o)}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="think-h">
        <h2 id="think-h">What might explain it</h2>
        {d.diagnosis.abstain || !leading || !d.diagnosis.leading ? (
          <p>
            <strong>I cannot tell yet.</strong> {d.diagnosis.reason}
          </p>
        ) : (
          <p>
            <strong>{leading.label}</strong> fits best: {likelihoodWords(d.diagnosis.leading.p)} ({percent(d.diagnosis.leading.p)}). {leading.plain}
          </p>
        )}
        <details>
          <summary>Every explanation I am weighing</summary>
          <ul>
            {d.diagnosis.ranked.map((r) => (
              <li key={r.id}>
                <strong>{hypothesis(r.id)?.label ?? r.id}</strong>: {likelihoodWords(r.p)} ({percent(r.p)}). {hypothesis(r.id)?.plain}
              </li>
            ))}
          </ul>
          <p className="note">These numbers come from a small authored model. Its settings were chosen by the authors, not fitted to data from learners.</p>
        </details>
      </section>

      <section aria-labelledby="next-h">
        <h2 id="next-h" ref={next} tabIndex={-1}>
          A next step
        </h2>
        {d.proceed ? (
          <p>Your plan fits the model's rules, so I have nothing to add before you go on.</p>
        ) : suggested ? (
          <div className="callout">
            <h3 data-walk="suggested">{interventionById(suggested.interventionId)?.title}</h3>
            <p>{interventionById(suggested.interventionId)?.summary}</p>
            <p className="note">Why this one: {whySuggested(suggested)}</p>
            <div className="actions">
              <button type="button" className="primary" onClick={() => openIntervention(suggested.interventionId)}>
                Start this
              </button>
              <button type="button" onClick={() => skipIntervention(suggested.interventionId)}>
                Not now
              </button>
            </div>
            <p className="note">Saying no costs nothing. I will suggest something else if there is anything worth your time.</p>
          </div>
        ) : (
          <p>Nothing here looks worth your time right now.</p>
        )}
        {others.length > 0 && (
          <details>
            <summary>Other steps you can choose</summary>
            <ul className="plain">
              {others.map((r) => {
                const i = interventionById(r.interventionId);
                if (!i) return null;
                return (
                  <li key={i.id}>
                    <strong>{i.title}.</strong> {i.summary} {r.excludedReason && <span className="note">{excludedWords(r.excludedReason)}</span>}{" "}
                    <button type="button" className="quiet" onClick={() => openIntervention(i.id)}>
                      Open: {i.title}
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="on-h">
        <h2 id="on-h">Or move on</h2>
        <div className="actions">
          {hasRetry && (
            <button type="button" className={d.proceed || !suggested ? "primary" : undefined} onClick={startRetry}>
              Go on to the drought season
            </button>
          )}
          <button type="button" onClick={openEcho}>
            Go back and change one decision
          </button>
          <button type="button" onClick={tryAgain}>
            Run this season again
          </button>
          <button type="button" className="quiet" onClick={() => open("mirror")}>
            Open Mirror
          </button>
        </div>
        <p className="note">The drought season is on your own: different numbers, and no help unless you ask. Running this season again counts as assisted, because you have seen its numbers.</p>
      </section>
    </>
  );
}
