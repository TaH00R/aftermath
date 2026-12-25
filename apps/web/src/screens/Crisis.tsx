// The crisis: read the briefing, make a plan, predict, run the season, see what happened.
// Everything here is ordinary DOM and works by keyboard. The 3D scene, when it is on, shows the same state.
import type { Scenario } from "@aftermath/contracts";
import { moduleFor, totalAllocated, totalCompost, type BaseState, type Entity, type HarvestState } from "@aftermath/simulation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { currentPlay, mainOf, type Play } from "../game/session.js";
import { useGame } from "../game/store.js";
import { objectiveResult } from "./words.js";
import { Amount, announce, Done, Say, Tag, useFocusWhen } from "./ui.js";

type Act = (action: unknown) => string | null;

function Facts({ entity }: { entity: Entity }) {
  return (
    <dl className="facts">
      {entity.facts.map((f) => (
        <div key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One object of the crisis: its name, its state in a symbol and a word, its numbers, and a full description on request. */
function Thing({ entity, state, act, children }: { entity: Entity; state: BaseState; act: Act; children?: React.ReactNode }) {
  const described = state.inspected.includes(entity.id);
  return (
    <section className="thing" aria-labelledby={`thing-${entity.id}`}>
      <h3 id={`thing-${entity.id}`}>
        {entity.label} <Tag tone={entity.status}>{entity.statusText}</Tag>
      </h3>
      <Facts entity={entity} />
      {children}
      {described && <p className="summary">{entity.summary}</p>}
      <button
        type="button"
        className="quiet"
        onClick={() => {
          if (!described) act({ type: "inspect", target: entity.id });
          announce(entity.summary);
        }}
      >
        {described ? `Read the description of ${entity.label} again` : `Describe ${entity.label}`}
      </button>
    </section>
  );
}

/** Harvest: the reservoir, the compost store and the terraces, each terrace with its two amounts. */
function HarvestBoard({ scenario, state, act, onInvalid }: { scenario: Scenario; state: HarvestState; act: Act; onInvalid(id: string, invalid: boolean): void }) {
  const entities = moduleFor(scenario).entities(state, scenario);
  const planning = state.status === "planning";
  const waterLeft = state.reservoir.initial - totalAllocated(state);
  const compostLeft = state.compost.initial - totalCompost(state);
  return (
    <>
      {planning && (
        <p className="remaining">
          Still to assign: <strong>{waterLeft} L</strong> of {state.reservoir.initial} L of water, <strong>{compostLeft}</strong> of {state.compost.initial} compost units.
        </p>
      )}
      <div className="things">
        {entities.map((e) => {
          const f = state.fields.find((x) => x.id === e.id);
          return (
            <Thing key={e.id} entity={e} state={state} act={act}>
              {f && planning && (
                <>
                  <Amount
                    id={`water-${f.id}`}
                    label={`Water for ${f.name}`}
                    unit="L"
                    step={10}
                    value={f.waterAllocated}
                    onInvalid={onInvalid}
                    onCommit={(liters) => {
                      const refused = act({ type: "allocate", fieldId: f.id, liters });
                      if (!refused) announce(`${f.name} gets ${liters} litres. ${waterLeft + f.waterAllocated - liters} litres still to assign.`);
                      return refused;
                    }}
                  />
                  <Amount
                    id={`compost-${f.id}`}
                    label={`Compost for ${f.name}`}
                    unit="units"
                    step={1}
                    value={f.compostAllocated}
                    onInvalid={onInvalid}
                    onCommit={(units) => {
                      const refused = act({ type: "compost", fieldId: f.id, units });
                      if (!refused) announce(`${f.name} gets ${units} compost units. ${compostLeft + f.compostAllocated - units} units still to assign.`);
                      return refused;
                    }}
                  />
                </>
              )}
            </Thing>
          );
        })}
      </div>
      {planning && (
        <button type="button" className="quiet" onClick={() => act({ type: "clear" })}>
          Clear the plan
        </button>
      )}
    </>
  );
}

const CONFIDENCE = [
  { id: "", label: "Not saying" },
  { id: "low", label: "Low" },
  { id: "medium", label: "Medium" },
  { id: "high", label: "High" },
] as const;

function Predictions({ scenario, state, act }: { scenario: Scenario; state: BaseState; act: Act }) {
  const fromState = () => Object.fromEntries(state.predictions.map((p) => [p.metric, { value: String(p.value), confidence: p.confidence ?? "" }]));
  const [drafts, setDrafts] = useState<Record<string, { value: string; confidence: string }>>(fromState);
  const [problem, setProblem] = useState<string | null>(null);
  // The recorded predictions changed (recorded, or the season was started over): show what the engine holds.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setDrafts(fromState()), [state.predictions]);
  const edit = (metric: string, patch: Partial<{ value: string; confidence: string }>) =>
    setDrafts((d) => ({ ...d, [metric]: { value: d[metric]?.value ?? "", confidence: d[metric]?.confidence ?? "", ...patch } }));

  if (state.status !== "planning") {
    return state.predictions.length === 0 ? null : (
      <ul>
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
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    let recorded = 0;
    for (const t of scenario.predictionTargets) {
      const d = drafts[t.metric];
      if (!d || d.value.trim() === "") continue;
      const value = Number(d.value);
      const refused = Number.isInteger(value) ? act({ type: "predict", metric: t.metric, value, ...(d.confidence ? { confidence: d.confidence } : {}) }) : "A prediction is a whole number.";
      if (refused) return setProblem(`${t.label}: ${refused}`);
      recorded += 1;
    }
    setProblem(recorded === 0 ? "Enter at least one number to record a prediction, or leave this out." : null);
    if (recorded > 0) announce(recorded === 1 ? "Prediction recorded." : `${recorded} predictions recorded.`);
  };
  return (
    <form onSubmit={submit} noValidate>
      <p>Before the season runs, say what you expect. This is optional, and it is how you check your own reasoning. Any of the three is enough.</p>
      {scenario.predictionTargets.map((t) => {
        const recorded = state.predictions.find((p) => p.metric === t.metric);
        return (
          <div className="prediction" key={t.metric}>
            <div className="amount">
              <label htmlFor={`predict-${t.metric}`}>{t.label}</label>
              <div className="amount-row">
                <input id={`predict-${t.metric}`} type="number" inputMode="numeric" step={1} value={drafts[t.metric]?.value ?? ""} onChange={(e) => edit(t.metric, { value: e.target.value })} />
                <span className="unit">{t.unit}</span>
              </div>
            </div>
            <label className="inline">
              How sure are you?
              <select value={drafts[t.metric]?.confidence ?? ""} onChange={(e) => edit(t.metric, { confidence: e.target.value })}>
                {CONFIDENCE.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            {recorded && (
              <p className="note">
                Recorded: {recorded.value} {t.unit}
                {recorded.confidence ? `, ${recorded.confidence} confidence` : ""}.
              </p>
            )}
          </div>
        );
      })}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      <button type="submit">Record prediction</button>
    </form>
  );
}

const SELF_REPORT = [
  { id: "clear", label: "No, it was clear" },
  { id: "instructions-unclear", label: "The instructions were unclear" },
  { id: "controls-hard", label: "The controls were hard to use" },
  { id: "unsure", label: "I am not sure" },
];

function Outcome({ play, headingRef }: { play: Play; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const { scenario, state, whatIf, objectives } = play;
  const crisis = mainOf(scenario);
  const said = useGame((g) => g.session.observations.find((o) => o.id === `self/${crisis.id}/self.clarity`)?.outcome ?? null);
  const selfReport = useGame((g) => g.selfReport);
  const leaveOutcome = useGame((g) => g.leaveOutcome);
  const tryAgain = useGame((g) => g.tryAgain);
  const lines = moduleFor(scenario).explain(state, scenario);
  const notes = lines.filter((l) => l.startsWith("Model note: ")).map((l) => l.slice("Model note: ".length));
  const allMet = objectives.every((o) => o.met);
  const canSay = !whatIf && !scenario.independent && crisis.diagnostics.signals.some((s) => s.id === "self.clarity");
  return (
    <section aria-labelledby="outcome-h">
      <h2 id="outcome-h" ref={headingRef} tabIndex={-1}>
        The season is over
      </h2>
      <ul className="objectives">
        {objectives.map((o) => (
          <li key={o.id}>
            <Done done={o.met} yes="Met" no="Not met" /> {o.description} <span className="note">{objectiveResult(o)}</span>
          </li>
        ))}
      </ul>
      {state.resolved.length > 0 && (
        <>
          <h3>Your predictions</h3>
          <ul>
            {state.resolved.map((r) => {
              const t = scenario.predictionTargets.find((x) => x.metric === r.metric);
              return (
                <li key={r.metric}>
                  {t?.label ?? r.metric}: you predicted {r.value} {t?.unit}, the result was {r.actual} {t?.unit}. {r.correct ? "That is close." : `That is ${Math.abs(r.value - r.actual)} ${t?.unit ?? ""} apart.`}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h3>Why it came out this way</h3>
      <ul>
        {lines
          .filter((l) => !l.startsWith("Model note: "))
          .map((l) => (
            <li key={l}>{l}</li>
          ))}
      </ul>
      <details>
        <summary>What this model leaves out</summary>
        <ul>
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </details>
      {canSay && <Say label="Was anything in the way? You can leave this out." options={SELF_REPORT} said={said} onSay={(id) => selfReport(crisis.id, "self.clarity", id)} />}
      <div className="actions">
        <button type="button" className="primary" onClick={leaveOutcome}>
          {whatIf ? "Back to Echo" : scenario.independent ? "Go to the transfer problems" : "See what Archive noticed"}
        </button>
        {!whatIf && scenario.independent && !allMet && (
          <button type="button" onClick={tryAgain}>
            Try this season again
          </button>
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
  const help = useFocusWhen<HTMLDivElement>(play?.attempt.hinted === true);
  const status = play?.state.status;
  const before = useRef(status);
  useEffect(() => {
    if (status === "complete" && before.current !== undefined && before.current !== "complete") outcome.current?.focus();
    before.current = status;
  }, [status]);

  if (!play) {
    return (
      <>
        <h1 tabIndex={-1}>No crisis is open</h1>
        <p>Choose a district in the city to begin.</p>
        <button type="button" className="primary" onClick={() => goTo("world")}>
          Go to the city
        </button>
      </>
    );
  }
  const { scenario, state, attempt, whatIf, objectives } = play;
  const mod = moduleFor(scenario);
  const act: Act = (action) => send(action)?.message ?? null;
  const metrics = mod.metrics(state);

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

  return (
    <>
      <h1 tabIndex={-1}>{scenario.title}</h1>
      {whatIf && (
        <p className="callout">
          <strong>This is a what-if.</strong> It is a copy of your season from an earlier point. Change anything and run it. It is never counted as evidence about you.{" "}
          <button type="button" className="quiet" onClick={() => goTo("echo")}>
            Back to Echo
          </button>
        </p>
      )}
      <p className="lede">{scenario.briefing}</p>
      <p>{scenario.accessibleDescriptions.controls}</p>

      {state.status === "complete" ? (
        <Outcome play={play} headingRef={outcome} />
      ) : (
        <section aria-labelledby="goals-h">
          <h2 id="goals-h">Goals</h2>
          <ul className="objectives">
            {objectives.map((o) => (
              <li key={o.id}>
                <Tag tone="inactive">○ Open</Tag> {o.description}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="plan-h">
        <h2 id="plan-h">{state.status === "planning" ? "Your plan" : state.status === "running" ? `The season, step ${state.tick} of ${state.maxTicks}` : "How the season went"}</h2>
        {state.kind === "harvest" ? (
          <HarvestBoard
            scenario={scenario}
            state={state as HarvestState}
            act={act}
            onInvalid={(id, bad) => {
              if (bad) invalid.current.add(id);
              else invalid.current.delete(id);
            }}
          />
        ) : (
          <div className="things">
            {mod.entities(state, scenario).map((e) => (
              <Thing key={e.id} entity={e} state={state} act={act} />
            ))}
          </div>
        )}
        {state.status === "running" && typeof metrics.totalYield === "number" && <p className="remaining">Grown so far: {metrics.totalYield} kg.</p>}
      </section>

      {(state.status === "planning" || state.predictions.length > 0) && scenario.predictionTargets.length > 0 && (
        <section aria-labelledby="predict-h">
          <h2 id="predict-h">Your prediction</h2>
          <Predictions scenario={scenario} state={state} act={act} />
        </section>
      )}

      {state.status !== "complete" && (
        <section aria-labelledby="season-h">
          <h2 id="season-h">Run the season</h2>
          {blocked && (
            <p className="error" role="alert">
              {blocked}
            </p>
          )}
          <div className="actions">
            <button type="button" className="primary" onClick={() => season("run")}>
              {state.status === "planning" ? "Run the season" : "Run to the end"}
            </button>
            <button type="button" onClick={() => season("step")}>
              Step one tenth of the season
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                act({ type: "reset" });
                setBlocked(null);
                announce("Started over. The plan is empty.");
              }}
            >
              Start over
            </button>
          </div>
          {!whatIf &&
            !attempt.recorded &&
            (attempt.hinted ? (
              <div className="callout" ref={help} tabIndex={-1}>
                <p>
                  <strong>Archive, on your plan as it stands.</strong> This season now counts as assisted.
                </p>
                <ul>
                  {mod
                    .explain(state, scenario)
                    .filter((l) => !l.startsWith("Model note: "))
                    .map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                </ul>
              </div>
            ) : (
              <p>
                <button type="button" className="quiet" onClick={askForHelp}>
                  Ask Archive to explain what limits each part of this plan
                </button>{" "}
                <span className="note">If you ask, this season counts as assisted.</span>
              </p>
            ))}
        </section>
      )}
    </>
  );
}
