// The crisis: read the briefing, make a plan on the workbench, predict, run the season, see what happened.
// Everything here is ordinary DOM and works by keyboard. The district's drawing shows the same state as the text.
import type { Scenario } from "@aftermath/contracts";
import { moduleFor, type BaseState, type BlackoutState } from "@aftermath/simulation";
import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { webglAvailable } from "../three/support.js";
import { currentPlay, mainOf, type Play } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, Callout, DataTable, Disclosure, Icon, Meter, NumberField, SelectField, StatusTag, Toolbar } from "../ui/kit/index.js";
import { BOARDS } from "./boards/index.js";
import "./crisis.css";
import { Thing, type Act } from "./Thing.js";
import { announce, useFocusWhen } from "./ui.js";

// three.js loads only when the 3D view is chosen and the browser can draw it; otherwise the drawing stays.
const CrisisScene = lazy(() => import("../three/CrisisScene.js"));
import { objectiveResult } from "./words.js";

type Sure = "" | "low" | "medium" | "high";
const CONFIDENCE: { value: Sure; label: string }[] = [
  { value: "", label: "Not saying" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
interface Draft {
  value: number | null;
  confidence: Sure;
}

/** The goals as a strip. Open until the season is over, then met or not met, as a shape and a word. */
function Goals({ play, heading: H = "h2" }: { play: Play; heading?: "h2" | "h3" }) {
  const done = play.state.status === "complete";
  return (
    <section className="crisis__goals" aria-labelledby="goals-h" data-done={done || undefined}>
      <H id="goals-h" className="crisis__label">
        Goals
      </H>
      <ul className="crisis__goal-list">
        {play.objectives.map((o) => (
          <li key={o.id} className="crisis__goal" data-met={done ? String(o.met) : undefined}>
            {done ? <StatusTag status={o.met ? "ok" : "critical"}>{o.met ? "Met" : "Not met"}</StatusTag> : <StatusTag status="inactive">Open</StatusTag>}
            <span className="crisis__goal-text">{o.description}</span>
            {done && <span className="crisis__goal-result">{objectiveResult(o)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Predictions({ scenario, state, act }: { scenario: Scenario; state: BaseState; act: Act }) {
  const fromState = (): Record<string, Draft> =>
    Object.fromEntries(state.predictions.map((p) => [p.metric, { value: p.value, confidence: (p.confidence ?? "") as Sure }]));
  const [drafts, setDrafts] = useState<Record<string, Draft>>(fromState);
  const [problem, setProblem] = useState<string | null>(null);
  // The recorded predictions changed (recorded, or the season was started over): show what the engine holds.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setDrafts(fromState()), [state.predictions]);
  const edit = (metric: string, patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [metric]: { value: d[metric]?.value ?? null, confidence: d[metric]?.confidence ?? "", ...patch } }));

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    let recorded = 0;
    for (const t of scenario.predictionTargets) {
      const d = drafts[t.metric];
      if (!d || d.value === null) continue;
      const refused = Number.isInteger(d.value) ? act({ type: "predict", metric: t.metric, value: d.value, ...(d.confidence ? { confidence: d.confidence } : {}) }) : "A prediction is a whole number.";
      if (refused) return setProblem(`${t.label}: ${refused}`);
      recorded += 1;
    }
    setProblem(recorded === 0 ? "Enter at least one number to record a prediction, or leave this out." : null);
    if (recorded > 0) announce(recorded === 1 ? "Prediction recorded." : `${recorded} predictions recorded.`);
  };
  return (
    <form className="crisis__predict-form" onSubmit={submit} noValidate>
      <div className="crisis__targets">
        {scenario.predictionTargets.map((t) => {
          const recorded = state.predictions.find((p) => p.metric === t.metric);
          return (
            <div className="crisis__target" role="group" aria-label={t.label} key={t.metric}>
              <NumberField id={`predict-${t.metric}`} label={t.label} unit={t.unit} min={0} value={drafts[t.metric]?.value ?? null} onChange={(value) => edit(t.metric, { value })} />
              <SelectField label="How sure are you?" options={CONFIDENCE} value={drafts[t.metric]?.confidence ?? ""} onChange={(confidence) => edit(t.metric, { confidence })} />
              {recorded && (
                <p className="crisis__recorded">
                  <Icon name="check" /> Recorded: {recorded.value} {t.unit}
                  {recorded.confidence ? `, ${recorded.confidence} confidence` : ""}.
                </p>
              )}
            </div>
          );
        })}
      </div>
      {problem && (
        <p className="crisis__problem" role="alert">
          <Icon name="critical" /> <span>{problem}</span>
        </p>
      )}
      <Button type="submit">Record prediction</Button>
    </form>
  );
}

/** What the learner said they expect, once the season has started. */
function Predicted({ scenario, state }: { scenario: Scenario; state: BaseState }) {
  return (
    <ul className="crisis__predicted">
      {state.predictions.map((p) => {
        const t = scenario.predictionTargets.find((x) => x.metric === p.metric);
        return (
          <li key={p.metric}>
            {t?.label ?? p.metric}: you predicted {p.value} {t?.unit}
            {p.confidence ? `, ${p.confidence} confidence` : ""}.
          </li>
        );
      })}
    </ul>
  );
}

const SELF_REPORT = [
  { id: "clear", label: "No, it was clear" },
  { id: "instructions-unclear", label: "The instructions were unclear" },
  { id: "controls-hard", label: "The controls were hard to use" },
  { id: "unsure", label: "I am not sure" },
];

/**
 * A one-off answer as a row of buttons. Each press is a deliberate act, so moving through the options
 * with the keyboard never records anything. The pressed button stays where it is, so focus stays with it.
 */
function SelfReport({ said, onSay }: { said: string | null; onSay(id: string): void }) {
  const id = useId();
  return (
    <div className="crisis__self" role="group" aria-labelledby={id}>
      <p id={id} className="crisis__self-prompt">
        Was anything in the way? You can leave this out.
      </p>
      <div className="crisis__self-options">
        {SELF_REPORT.filter((o) => said === null || o.id === said).map((o) => (
          <Button key={o.id} icon={said === null ? undefined : "check"} aria-pressed={said === null ? undefined : true} onClick={() => said === null && onSay(o.id)}>
            {o.label}
          </Button>
        ))}
      </div>
      {said !== null && (
        <p className="crisis__note" role="status">
          Noted. Archive weighs this with everything else.
        </p>
      )}
    </div>
  );
}

function Outcome({ play, headingRef }: { play: Play; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const { scenario, state, whatIf, objectives } = play;
  const crisis = mainOf(scenario);
  const said = useGame((g) => g.session.observations.find((o) => o.id === `self/${crisis.id}/self.clarity`)?.outcome ?? null);
  const selfReport = useGame((g) => g.selfReport);
  const leaveOutcome = useGame((g) => g.leaveOutcome);
  const tryAgain = useGame((g) => g.tryAgain);
  const lines = moduleFor(scenario).explain(state, scenario);
  const notes = lines.filter((l) => l.startsWith("Model note: ")).map((l) => l.slice("Model note: ".length));
  const met = objectives.filter((o) => o.met).length;
  const canSay = !whatIf && !scenario.independent && crisis.diagnostics.signals.some((s) => s.id === "self.clarity");
  return (
    <section className="crisis__outcome" aria-labelledby="outcome-h">
      <header className="crisis__outcome-head">
        <h2 id="outcome-h" className="crisis__outcome-title" ref={headingRef} tabIndex={-1}>
          The season is over
        </h2>
        <p className="crisis__tally">
          {met === objectives.length ? "Every goal met." : `${met} of ${objectives.length} goals met.`}
        </p>
      </header>
      <Goals play={play} heading="h3" />
      <div className="crisis__outcome-grid">
        {state.resolved.length > 0 && (
          <div className="crisis__resolved">
            <DataTable
              caption="Your predictions against the result"
              rowHeader="Prediction"
              columns={[
                { key: "said", header: "You predicted", numeric: true },
                { key: "was", header: "Result", numeric: true },
                { key: "gap", header: "How close" },
              ]}
              rows={state.resolved.map((r) => {
                const t = scenario.predictionTargets.find((x) => x.metric === r.metric);
                const unit = t?.unit ?? "";
                return {
                  key: r.metric,
                  header: t?.label ?? r.metric,
                  cells: {
                    said: `${r.value} ${unit}`,
                    was: `${r.actual} ${unit}`,
                    gap: r.correct ? <StatusTag status="ok">Close</StatusTag> : <StatusTag status="warning">{`${Math.abs(r.value - r.actual)} ${unit} apart`}</StatusTag>,
                  },
                };
              })}
            />
          </div>
        )}
        <div className="crisis__why">
          <h3 className="crisis__label">Why it came out this way</h3>
          <ul className="crisis__lines">
            {lines
              .filter((l) => !l.startsWith("Model note: "))
              .map((l) => (
                <li key={l}>{l}</li>
              ))}
          </ul>
          {notes.length > 0 && (
            <Disclosure className="crisis__leaves-out" summary="What this model leaves out">
              <ul className="crisis__lines">
                {notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </Disclosure>
          )}
        </div>
      </div>
      {canSay && <SelfReport said={said} onSay={(id) => selfReport(crisis.id, "self.clarity", id)} />}
      <div className="crisis__next">
        <Button variant="primary" icon="run" onClick={leaveOutcome}>
          {whatIf ? "Back to Echo" : scenario.independent ? "Go to the transfer problems" : "See what Archive noticed"}
        </Button>
        {!whatIf && scenario.independent && met < objectives.length && (
          <Button icon="reset" onClick={tryAgain}>
            Try this season again
          </Button>
        )}
      </div>
    </section>
  );
}

export function Crisis() {
  const session = useGame((g) => g.session);
  const send = useGame((g) => g.act);
  const askForHelp = useGame((g) => g.askForHelp);
  const goTo = useGame((g) => g.goTo);
  const play = currentPlay(session);
  const outcome = useRef<HTMLHeadingElement>(null);
  const invalid = useRef(new Set<string>());
  const [blocked, setBlocked] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const in3d = session.prefs.renderer === "3d" && webglAvailable();
  const help = useFocusWhen<HTMLDivElement>(play?.attempt.hinted === true);
  const status = play?.state.status;
  const before = useRef(status);
  useEffect(() => {
    if (status === "complete" && before.current !== undefined && before.current !== "complete") outcome.current?.focus();
    before.current = status;
  }, [status]);

  if (!play) {
    return (
      <div className="screen crisis">
        <header className="screen__head">
          <h1 className="screen__title" tabIndex={-1}>
            No crisis is open
          </h1>
          <p className="screen__lede">Choose a district in the city to begin.</p>
        </header>
        <div>
          <Button variant="primary" onClick={() => goTo("world")}>
            Go to the city
          </Button>
        </div>
      </div>
    );
  }
  const { scenario, state, attempt, whatIf } = play;
  const mod = moduleFor(scenario);
  const act: Act = (action) => send(action)?.message ?? null;
  const Board = BOARDS[scenario.kind];
  const planning = state.status === "planning";
  const complete = state.status === "complete";

  /** Step or run. An amount that was typed but refused must be fixed first, or the season would run on the old value. */
  const season = (type: "step" | "run"): void => {
    const first = [...invalid.current][0];
    if (first) {
      setBlocked("One amount was not accepted. Fix it before the season runs.");
      document.getElementById(first)?.focus();
      return;
    }
    setBlocked(null);
    const refused = act({ type });
    if (refused) return setBlocked(refused);
    const now = currentPlay(useGame.getState().session)?.state;
    if (now?.status === "complete") announce("The season is over. The results are below.");
    else if (now) announce(`Step ${now.tick} of ${now.maxTicks}.`);
  };

  const bench = (
    <section className="crisis__bench" aria-labelledby="plan-h">
      <h2 id="plan-h" className="crisis__label">
        {planning ? "Your plan" : complete ? "How the season went" : `The season, step ${state.tick} of ${state.maxTicks}`}
      </h2>
      {planning && <p className="crisis__how">{scenario.accessibleDescriptions.controls}</p>}
      <div className="crisis__workbench">
        {Board?.Scene && (
          <figure className="crisis__schematic" data-view={in3d ? "3d" : "drawing"}>
            {in3d ? (
              <div className="crisis__scene">
                <Suspense fallback={<Board.Scene scenario={scenario} state={state} />}>
                  <CrisisScene scenario={scenario} state={state} selected={picked} onSelect={(id) => setPicked((was) => (was === id ? null : id))} reducedMotion={session.prefs.reducedMotion} />
                </Suspense>
              </div>
            ) : (
              <Board.Scene scenario={scenario} state={state} />
            )}
            <figcaption className="crisis__caption">{planning ? "The district as you have planned it. Every number in the drawing is also written in the plan." : "The district as the season stands. Every number in the drawing is also written beside it."}</figcaption>
          </figure>
        )}
        <div className="crisis__plan">
          {Board ? (
            <Board.Plan
              scenario={scenario}
              state={state}
              act={act}
              onInvalid={(id, bad) => {
                if (bad) invalid.current.add(id);
                else invalid.current.delete(id);
              }}
            />
          ) : (
            <div className="crisis__things">
              {mod.entities(state, scenario).map((e) => (
                <Thing key={e.id} entity={e} state={state} act={act} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );

  return (
    <div className="screen crisis" data-status={state.status} data-what-if={whatIf || undefined}>
      <div className="crisis__intro">
        <header className="screen__head crisis__head">
          <h1 className="screen__title" tabIndex={-1}>
            {scenario.title}
          </h1>
          <p className="screen__lede">{scenario.briefing}</p>
          {whatIf && (
            <Callout className="crisis__what-if">
              <p>
                <strong>This is a what-if.</strong> It is a copy of your season from an earlier point. Change anything and run it. It is never counted as evidence about you.
              </p>
              <Button onClick={() => goTo("echo")}>Back to Echo</Button>
            </Callout>
          )}
        </header>
        {!complete && <Goals play={play} />}
      </div>

      {complete && <Outcome play={play} headingRef={outcome} />}

      {bench}

      {planning && scenario.predictionTargets.length > 0 && (
        <section className="crisis__predict" aria-labelledby="predict-h">
          <div className="crisis__step-head">
            <h2 id="predict-h" className="crisis__label">
              Your prediction
            </h2>
            <p className="crisis__note">Before the season runs, say what you expect. This is optional, and it is how you check your own reasoning. Any of the three is enough.</p>
          </div>
          <Predictions scenario={scenario} state={state} act={act} />
        </section>
      )}
      {!planning && !complete && state.predictions.length > 0 && (
        <section className="crisis__predict" aria-labelledby="predict-h">
          <h2 id="predict-h" className="crisis__label">
            Your prediction
          </h2>
          <Predicted scenario={scenario} state={state} />
        </section>
      )}

      {!complete && (
        <section className="crisis__run" aria-labelledby="season-h">
          <h2 id="season-h" className="crisis__label">
            Run the season
          </h2>
          <div className="crisis__run-body">
            <Toolbar label="Season controls" className="crisis__controls">
              <Button variant="primary" icon="run" onClick={() => season("run")}>
                {planning ? "Run the season" : "Run to the end"}
              </Button>
              <Button icon="step" onClick={() => season("step")}>
                {state.kind === "exchange"
                  ? "Run one market day"
                  : state.kind === "blackout"
                    ? (state as BlackoutState).hoursPerTick === 1
                      ? "Run one hour"
                      : `Run ${(state as BlackoutState).hoursPerTick} hours`
                    : "Step one tenth of the season"}
              </Button>
              <Button
                icon="reset"
                onClick={() => {
                  act({ type: "reset" });
                  setBlocked(null);
                  announce("Started over. The plan is empty.");
                }}
              >
                Start over
              </Button>
            </Toolbar>
            {!planning && (
              <div className="crisis__season">
                <Meter label="Season" value={state.tick} max={state.maxTicks} unit="steps" />
              </div>
            )}
          </div>
          {blocked && (
            <p className="crisis__problem" role="alert">
              <Icon name="critical" /> <span>{blocked}</span>
            </p>
          )}
          {!whatIf &&
            !attempt.recorded &&
            (attempt.hinted ? (
              <Callout tone="model" className="crisis__archive" ref={help} tabIndex={-1}>
                <p>
                  <strong>Archive, on your plan as it stands.</strong> This season now counts as assisted.
                </p>
                <ul className="crisis__lines">
                  {mod
                    .explain(state, scenario)
                    .filter((l) => !l.startsWith("Model note: "))
                    .map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                </ul>
              </Callout>
            ) : (
              <div className="crisis__ask">
                <Button icon="model" onClick={askForHelp}>
                  Ask Archive to explain what limits each part of this plan
                </Button>
                <p className="crisis__note">If you ask, this season counts as assisted.</p>
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
