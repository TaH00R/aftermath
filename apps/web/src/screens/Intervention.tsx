// One intervention: a lab with a prediction before its result, a one-question probe, a clearer
// presentation of the same briefing, a different way to work, or a worked example.
import type { Intervention as InterventionContent, Scenario } from "@aftermath/contracts";
import { moduleFor, type HarvestState } from "@aftermath/simulation";
import { useState } from "react";
import { scenarioById } from "../content.js";
import { activeAttempt, interventionById, mainOf } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Item } from "./Item.js";
import { BENCHES } from "./benches/index.js";
import { Choices, Say, Scroll, useFocusWhen } from "./ui.js";

function Lab({ i }: { i: InterventionContent & { lab: NonNullable<InterventionContent["lab"]> } }) {
  const done = useGame((g) => g.session.labs[i.id]);
  const predictInLab = useGame((g) => g.predictInLab);
  const [choice, setChoice] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const bench = useFocusWhen<HTMLParagraphElement>(Boolean(done));
  const { lab } = i;
  if (!done) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (choice) predictInLab(i.id, choice);
          else setProblem(true);
        }}
      >
        <p>First say what you expect. The experiment opens after that, and your prediction is what Archive keeps.</p>
        <Choices legend={lab.prediction.prompt} options={lab.prediction.options} value={choice} onChange={setChoice} />
        {problem && !choice && (
          <p className="error" role="alert">
            Choose what you expect to happen.
          </p>
        )}
        <button type="submit" className="primary">
          Lock in my prediction
        </button>
      </form>
    );
  }
  const predicted = lab.prediction.options.find((o) => o.id === done.choice);
  const Bench = BENCHES[lab.type];
  return (
    <>
      <p className="callout" ref={bench} tabIndex={-1}>
        You predicted: <strong>{predicted?.label ?? done.choice}</strong>. {done.choice === lab.prediction.correct ? "Try it and check." : "Try it and see what happens."}
      </p>
      <section aria-labelledby="bench-h" data-walk="bench">
        <h2 id="bench-h">The experiment</h2>
        {Bench ? <Bench params={lab.params} /> : <p>This experiment has no bench in this version. Its idea is below.</p>}
      </section>
      <section aria-labelledby="idea-h">
        <h2 id="idea-h">The idea this tests</h2>
        <p>{lab.hypothesis}</p>
        <p>{lab.takeaway}</p>
      </section>
    </>
  );
}

/** The Harvest briefing as a real table, built from the scenario's own numbers. */
function HarvestTable({ scenario }: { scenario: Scenario }) {
  const s = moduleFor(scenario).init(scenario) as HarvestState;
  return (
    <Scroll label="What each terrace needs">
    <table>
      <caption>
        What each terrace needs. Supplies: {s.reservoir.initial} L of water and {s.compost.initial} compost units.
      </caption>
      <thead>
        <tr>
          <th scope="col">Terrace</th>
          <th scope="col">Crop</th>
          <th scope="col">Water needed</th>
          <th scope="col">Nutrients needed</th>
          <th scope="col">Nutrients it has</th>
          <th scope="col">Full harvest</th>
        </tr>
      </thead>
      <tbody>
        {s.fields.map((f) => (
          <tr key={f.id}>
            <th scope="row">{f.name}</th>
            <td>{f.crop}</td>
            <td>{f.waterDemand} L</td>
            <td>{f.nutrientNeed} units</td>
            <td>{f.nutrientBase} units</td>
            <td>{f.potentialYield} kg</td>
          </tr>
        ))}
      </tbody>
    </table>
    </Scroll>
  );
}

const SAID: Record<string, string> = { easier: "Easier", same: "About the same", harder: "Harder" };

export function Intervention() {
  const session = useGame((g) => g.session);
  const closeIntervention = useGame((g) => g.closeIntervention);
  const finishLab = useGame((g) => g.finishLab);
  const selfReport = useGame((g) => g.selfReport);
  const setPrefs = useGame((g) => g.setPrefs);
  const open = useGame((g) => g.open);
  const structured = useFocusWhen<HTMLParagraphElement>(session.prefs.renderer === "structured");
  const i = session.interventionId ? interventionById(session.interventionId) : undefined;
  const attempt = activeAttempt(session);
  const back = (
    <button
      type="button"
      className="primary"
      onClick={() => {
        if (i) finishLab(i.id);
        closeIntervention();
      }}
    >
      Back to Archive's review
    </button>
  );
  if (!i || !attempt) {
    return (
      <>
        <h1 tabIndex={-1}>Nothing is open</h1>
        {back}
      </>
    );
  }
  const crisis = mainOf(scenarioById(attempt.scenarioId));
  const signal = i.expectedObservations;
  const said = session.observations.find((o) => o.id === `self/${i.id}/${signal.id}`)?.outcome ?? null;
  const fieldNames = crisis.kind === "harvest" ? (moduleFor(crisis).init(crisis) as HarvestState).fields.map((f) => f.name) : [];
  const asTable = i.kind === "clarification" && i.representations.includes("table") && fieldNames.length > 0 && Boolean(i.assessmentId);
  const body = (i.body ?? []).filter((line) => !asTable || !fieldNames.some((n) => line.startsWith(n)));

  return (
    <>
      <h1 tabIndex={-1}>{i.title}</h1>
      <p className="lede">{i.summary}</p>
      {i.lab && <Lab i={{ ...i, lab: i.lab }} />}
      {body.length > 0 &&
        (i.kind === "worked-example" ? (
          <ol>
            {body.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        ) : (
          <ul>
            {body.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ))}
      {asTable && <HarvestTable scenario={crisis} />}
      {i.kind === "worked-example" && i.assessmentId && <p className="note">You have just seen the method, so the question below counts as assisted practice.</p>}
      {i.assessmentId && <Item id={i.assessmentId} />}
      {!i.lab && !i.assessmentId && (
        <>
          <div className="actions">
            {session.prefs.renderer === "3d" ? (
              <button type="button" onClick={() => setPrefs({ renderer: "structured" })}>
                Switch to the structured view
              </button>
            ) : (
              <p className="note" ref={structured} tabIndex={-1}>
                You are using the structured view.
              </p>
            )}
            <button type="button" onClick={() => open("settings")}>
              Open the settings
            </button>
          </div>
          <Say label="Compared with before, entering amounts as plain number fields is:" options={signal.outcomes.map((id) => ({ id, label: SAID[id] ?? id }))} said={said} onSay={(id) => selfReport(i.id, signal.id, id)} />
        </>
      )}
      <div className="actions">{back}</div>
    </>
  );
}
