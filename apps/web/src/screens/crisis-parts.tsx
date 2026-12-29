// The parts of a crisis that both views are made of: the goals, the prediction, the outcome, Archive's help, and
// the rules for running the season. The page (Crisis.tsx) and the 3D shell (CrisisShell.tsx) only lay them out.
import type { Scenario } from "@aftermath/contracts";
import { moduleFor, type BaseState } from "@aftermath/simulation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { currentPlay, isEvidence, mainOf, type Play } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, Callout, DataTable, Disclosure, Icon, NumberField, SelectField, StatusTag } from "../ui/kit/index.js";
import "./crisis.css";
import type { Act } from "./Thing.js";
import { announce, useFocusWhen } from "./ui.js";
import { inTerms, objectiveResult } from "./words.js";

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
export function Goals({ play, heading: H = "h2" }: { play: Play; heading?: "h2" | "h3" }) {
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

export function Predictions({ scenario, state, act }: { scenario: Scenario; state: BaseState; act: Act }) {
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
export function Predicted({ scenario, state }: { scenario: Scenario; state: BaseState }) {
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

export function Outcome({ play, headingRef }: { play: Play; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const { scenario, state, whatIf, objectives } = play;
  const crisis = mainOf(scenario);
  const said = useGame((g) => g.session.observations.find((o) => o.id === `self/${crisis.id}/self.clarity`)?.outcome ?? null);
  const selfReport = useGame((g) => g.selfReport);
  const leaveOutcome = useGame((g) => g.leaveOutcome);
  const tryAgain = useGame((g) => g.tryAgain);
  const startPractice = useGame((g) => g.startPractice);
  const counts = isEvidence(scenario);
  const lines = moduleFor(scenario).explain(state, scenario);
  const notes = lines.filter((l) => l.startsWith("Model note: ")).map((l) => l.slice("Model note: ".length));
  const met = objectives.filter((o) => o.met).length;
  const canSay = counts && !whatIf && !scenario.independent && crisis.diagnostics.signals.some((s) => s.id === "self.clarity");
  return (
    <section className="crisis__outcome" aria-labelledby="outcome-h">
      <header className="crisis__outcome-head">
        <h2 id="outcome-h" className="crisis__outcome-title" ref={headingRef} tabIndex={-1}>
          {inTerms(scenario, "The season is over")}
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
          {whatIf ? "Back to Rewind" : !counts ? "Back to the city" : scenario.independent ? "Go to the new problems" : "See what Archive noticed"}
        </Button>
        {!whatIf && (scenario.independent || !counts) && met < objectives.length && (
          <Button icon="reset" onClick={tryAgain}>
            {inTerms(scenario, "Try this season again")}
          </Button>
        )}
        {!whatIf && !counts && scenario.kind !== "nexus" && (
          <Button icon="step" onClick={() => startPractice(scenario.district)}>
            Practise with other numbers
          </Button>
        )}
      </div>
    </section>
  );
}

/** Ask Archive what limits the plan, and its answer. Asking marks the attempt as assisted. */
export function Help({ play }: { play: Play }) {
  const askForHelp = useGame((g) => g.askForHelp);
  const { scenario, state, attempt } = play;
  const help = useFocusWhen<HTMLDivElement>(attempt.hinted);
  if (!attempt.hinted) {
    return (
      <div className="crisis__ask">
        <Button icon="model" onClick={askForHelp}>
          Ask Archive to explain what limits each part of this plan
        </Button>
        <p className="crisis__note">{inTerms(scenario, "If you ask, this season counts as assisted.")}</p>
      </div>
    );
  }
  return (
    <Callout tone="model" className="crisis__archive" ref={help} tabIndex={-1}>
      <p>
        <strong>Archive, on your plan as it stands.</strong> {inTerms(scenario, "This season now counts as assisted.")}
      </p>
      <ul className="crisis__lines">
        {moduleFor(scenario)
          .explain(state, scenario)
          .filter((l) => !l.startsWith("Model note: "))
          .map((l) => (
            <li key={l}>{l}</li>
          ))}
      </ul>
    </Callout>
  );
}

/** Sending commands and running the season, with the same checks and the same announcements in both views. */
export function useSeason() {
  const send = useGame((g) => g.act);
  const invalid = useRef(new Set<string>());
  const [blocked, setBlocked] = useState<string | null>(null);
  const say = (text: string): string => {
    const play = currentPlay(useGame.getState().session);
    return play ? inTerms(play.scenario, text) : text;
  };
  const act: Act = (action) => send(action)?.message ?? null;
  const onInvalid = useCallback((id: string, bad: boolean): void => {
    if (bad) invalid.current.add(id);
    else invalid.current.delete(id);
  }, []);
  /** Step or run. Says whether it ran; `quiet` leaves a step unannounced. An amount that was typed but refused must be fixed first, or the season would run on the old value. */
  const season = (type: "step" | "run", quiet = false): boolean => {
    const first = [...invalid.current][0];
    if (first) {
      setBlocked(say("One amount was not accepted. Fix it before the season runs."));
      document.getElementById(first)?.focus();
      return false;
    }
    setBlocked(null);
    const refused = act({ type });
    if (refused) {
      setBlocked(refused);
      return false;
    }
    const now = currentPlay(useGame.getState().session)?.state;
    if (now?.status === "complete") announce(say("The season is over. The results are below."));
    else if (now && !quiet) announce(`Step ${now.tick} of ${now.maxTicks}.`);
    return true;
  };
  const startOver = (): void => {
    act({ type: "reset" });
    setBlocked(null);
    announce("Started over. The plan is empty.");
  };
  return { act, onInvalid, invalid, blocked, setBlocked, season, startOver };
}

/** Focus goes to the outcome's heading when the season ends, and not when a finished season is opened again. */
export function useOutcomeFocus(status: BaseState["status"]) {
  const heading = useRef<HTMLHeadingElement>(null);
  const before = useRef(status);
  useEffect(() => {
    if (status === "complete" && before.current !== "complete") heading.current?.focus();
    before.current = status;
  }, [status]);
  return heading;
}
