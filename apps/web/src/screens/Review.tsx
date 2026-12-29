// Archive's review: what it saw, which explanations it is weighing and how sure it is, one suggested
// next step with its reason, and the alternatives. Every line is composed from the model's output.
import { activeAttempt, directorFor, interventionById, learnerOf, mainOf, planFor } from "../game/session.js";
import { scenarioById } from "../content.js";
import { useEffect, useRef } from "react";
import { forPilot, pilotVersion } from "../game/export.js";
import { useGame } from "../game/store.js";
import { Button, Callout, Disclosure, EmptyState, Heading, Icon, Panel, Readout, Toolbar } from "../ui/kit/index.js";
import { EvidenceList, Explanations, Verdict } from "./mirror-parts.js";
import { countWords, excludedWords, inTerms, whySuggested } from "./words.js";
import { RETRY_NAME } from "./places.js";
import "./review.css";

export function Review() {
  const session = useGame((g) => g.session);
  const openIntervention = useGame((g) => g.openIntervention);
  const skipIntervention = useGame((g) => g.skipIntervention);
  const openEcho = useGame((g) => g.openEcho);
  const tryAgain = useGame((g) => g.tryAgain);
  const startRetry = useGame((g) => g.startRetry);
  const goTo = useGame((g) => g.goTo);
  const open = useGame((g) => g.open);
  // Declining a suggestion replaces it with the next one (or with none): focus goes to the title of what replaced it.
  const next = useRef<HTMLHeadingElement>(null);
  const skips = useRef(session.skipped.length);
  useEffect(() => {
    if (session.skipped.length > skips.current) next.current?.focus();
    skips.current = session.skipped.length;
  }, [session.skipped.length]);
  const attempt = activeAttempt(session);
  if (!attempt) {
    return (
      <div className="screen review">
        <h1 className="screen__title" tabIndex={-1}>
          Nothing to review yet
        </h1>
        <EmptyState
          title="No season has run"
          next="Archive reviews a season after it has run."
          action={
            <Button variant="primary" onClick={() => goTo("world")}>
              Go to the city
            </Button>
          }
        />
      </div>
    );
  }
  const crisis = mainOf(scenarioById(attempt.scenarioId));
  const pilot = pilotVersion();
  const advised = directorFor(session, crisis);
  const d = pilot ? forPilot(advised, session, crisis, pilot) : advised;
  const seen = (learnerOf(session).hypotheses[crisis.id]?.evidence ?? []).flatMap((e) => session.observations.filter((o) => o.id === e.obsId));
  const leading = !d.diagnosis.abstain && d.diagnosis.leading !== null;
  const suggested = d.ranked.find((r) => r.interventionId === d.recommended);
  const step = suggested ? interventionById(suggested.interventionId) : undefined;
  const others = d.ranked.filter((r) => r.interventionId !== d.recommended);
  const hasRetry = Boolean(planFor(crisis.district)?.retry);
  const retryName = RETRY_NAME[crisis.district] ?? "retry season";

  return (
    <div className="screen review" data-verdict={leading ? "leading" : "abstain"}>
      <header className="screen__head review__head">
        <p className="review__source">
          <Icon name="model" /> Archive, on {crisis.title}
        </p>
        <h1 className="screen__title" tabIndex={-1}>
          Archive's review
        </h1>
        <p className="screen__lede">This is about one {inTerms(crisis, "season")} and the evidence from it. It is not a judgement of you.</p>
        <div className="review__readouts">
          <Readout label="Evidence" value={countWords(seen.length, "piece")} />
          <Readout label="Explanations weighed" value={String(d.diagnosis.ranked.length)} />
          <Readout label="Archive's call" value={leading ? "One fits best" : "Cannot tell yet"} />
        </div>
      </header>

      <div className="review__body">
        <div className="review__reading">
          <Panel title="What I saw" className="review__saw">
            {seen.length === 0 ? <p className="review__empty">Nothing yet that tells me how you reasoned.</p> : <EvidenceList items={seen} />}
          </Panel>

          <Panel title="What might explain it" className="review__explain">
            <Verdict scenario={crisis} diagnosis={d.diagnosis} />
            <Explanations scenario={crisis} diagnosis={d.diagnosis} />
            <Callout tone="model" className="review__model">
              <p>These numbers come from a small authored model. Its settings were chosen by the authors, not fitted to data from learners.</p>
            </Callout>
          </Panel>
        </div>

        <div className="review__actions">
        <Panel title="A next step" className="review__next">
          {d.proceed ? (
            <div className="review__none">
              <Heading ref={next} tabIndex={-1} className="review__none-title">
                Nothing to add
              </Heading>
              <p>Your plan fits the model's rules, so I have nothing to add before you go on.</p>
            </div>
          ) : suggested && step ? (
            <article className="suggestion" aria-labelledby="suggested-title">
              <p className="suggestion__kicker">Suggested by Archive</p>
              <Heading ref={next} id="suggested-title" tabIndex={-1} className="suggestion__title" data-walk="suggested">
                {step.title}
              </Heading>
              <p className="suggestion__summary">{step.summary}</p>
              <div className="suggestion__why">
                <p className="suggestion__why-label">Why this one</p>
                <p>{pilot === "static" ? "It is the next one in a fixed order. This version does not choose from what you did." : whySuggested(suggested, leading)}</p>
              </div>
              <Toolbar label="This suggestion" className="suggestion__actions">
                <Button variant="primary" onClick={() => openIntervention(step.id)}>
                  Start this
                </Button>
                <Button onClick={() => skipIntervention(step.id)}>Not now</Button>
              </Toolbar>
              <p className="suggestion__aside">Saying no costs nothing. I will suggest something else if there is anything worth your time.</p>
            </article>
          ) : (
            <div className="review__none">
              <Heading ref={next} tabIndex={-1} className="review__none-title">
                Nothing to suggest
              </Heading>
              <p>Nothing here looks worth your time right now.</p>
            </div>
          )}
          {others.length > 0 && (
            <Disclosure summary="Other steps you can choose" className="review__others">
              <ul className="steps-list">
                {others.map((r) => {
                  const i = interventionById(r.interventionId);
                  if (!i) return null;
                  return (
                    <li key={i.id} className="steps-list__item" data-excluded={r.excludedReason ? true : undefined}>
                      <p className="steps-list__title">{i.title}</p>
                      <p className="steps-list__summary">{i.summary}</p>
                      {r.excludedReason && <p className="steps-list__note">{excludedWords(r.excludedReason)}</p>}
                      <Button onClick={() => openIntervention(i.id)}>Open: {i.title}</Button>
                    </li>
                  );
                })}
              </ul>
            </Disclosure>
          )}
        </Panel>

      <Panel title="Or move on" className="review__onward">
        <Toolbar label="Or move on">
          {hasRetry && (
            <Button variant={d.proceed || !suggested ? "primary" : "quiet"} onClick={startRetry}>
              Go on to the {retryName}
            </Button>
          )}
          <Button onClick={openEcho}>Go back and change one decision</Button>
          <Button onClick={tryAgain}>{inTerms(crisis, "Run this season again")}</Button>
          <Button onClick={() => open("mirror")}>See my progress</Button>
        </Toolbar>
        <p className="review__onward-note">
          The {retryName} is on your own: different numbers, and no help unless you ask. Running this {inTerms(crisis, "season")} again counts as assisted, because you have seen its numbers.
        </p>
      </Panel>
        </div>
      </div>
    </div>
  );
}
