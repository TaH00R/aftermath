// One intervention: a lab with a prediction before its result, a one-question probe, a clearer
// presentation of the same briefing, a different way to work, or a worked example.
import type { Intervention as InterventionContent, Scenario } from "@aftermath/contracts";
import { moduleFor, type HarvestState } from "@aftermath/simulation";
import { useState } from "react";
import { scenarioById } from "../content.js";
import { activeAttempt, interventionById, mainOf } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, Callout, ChoiceList, DataTable, Icon, Panel, VisuallyHidden, formatNumber } from "../ui/kit/index.js";
import { Item } from "./Item.js";
import { BENCHES } from "./benches/index.js";
import { useFocusWhen } from "./ui.js";
import "./lab.css";

const KIND: Record<InterventionContent["kind"], string> = {
  lab: "Lab",
  probe: "Quick check",
  clarification: "Another view",
  "worked-example": "Worked example",
};

/** Where the learner is in a lab: predict, then test, then the idea. Position only, not navigation. */
function Protocol({ stage }: { stage: 0 | 1 }) {
  const steps = ["Predict", "Test it on the bench", "The idea"];
  return (
    <ol className="experiment__protocol" aria-label="Parts of this lab">
      {steps.map((s, i) => {
        // Once the prediction is locked, the bench and the idea are both open.
        const state = i < stage ? "done" : i === stage || stage === 1 ? "current" : "todo";
        return (
          <li key={s} className="experiment__protocol-step" data-state={state}>
            <span className="experiment__protocol-mark" aria-hidden="true">
              {state === "done" ? <Icon name="check" /> : i + 1}
            </span>
            <span>
              {s}
              <VisuallyHidden>{state === "done" ? ", done" : state === "current" ? ", open" : ", not open yet"}</VisuallyHidden>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Lab({ i }: { i: InterventionContent & { lab: NonNullable<InterventionContent["lab"]> } }) {
  const done = useGame((g) => g.session.labs[i.id]);
  const predictInLab = useGame((g) => g.predictInLab);
  const [choice, setChoice] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const locked = useFocusWhen<HTMLDivElement>(Boolean(done));
  const { lab } = i;
  if (!done) {
    return (
      <>
        <Protocol stage={0} />
        <Panel title="Your prediction" className="experiment__predict">
          <form
            className="experiment__predict-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (choice) predictInLab(i.id, choice);
              else setProblem(true);
            }}
          >
            <p className="experiment__note">First say what you expect. The experiment opens after that, and your prediction is what Archive keeps.</p>
            <ChoiceList
              legend={lab.prediction.prompt}
              options={lab.prediction.options.map((o) => ({ value: o.id, label: o.label }))}
              value={choice}
              onChange={setChoice}
              error={problem && !choice ? "Choose what you expect to happen." : undefined}
            />
            <div className="experiment__actions">
              <Button type="submit" variant="primary">
                Lock in my prediction
              </Button>
            </div>
          </form>
        </Panel>
      </>
    );
  }
  const predicted = lab.prediction.options.find((o) => o.id === done.choice);
  const Bench = BENCHES[lab.type];
  return (
    <div className="experiment__stage">
      <Protocol stage={1} />
      <div className="experiment__locked" ref={locked} tabIndex={-1}>
        <p className="experiment__locked-label">Your prediction, locked</p>
        <p className="experiment__locked-choice">{predicted?.label ?? done.choice}</p>
        <p className="experiment__locked-next">{done.choice === lab.prediction.correct ? "Try it and check." : "Try it and see what happens."}</p>
      </div>
      <Panel title="The experiment" className="experiment__bench" data-walk="bench">
        {Bench ? <Bench params={lab.params} /> : <p>This experiment has no bench in this version. Its idea is below.</p>}
      </Panel>
      <Panel title="The idea this tests" className="experiment__idea">
        <p className="experiment__hypothesis">{lab.hypothesis}</p>
        <p className="experiment__takeaway">{lab.takeaway}</p>
      </Panel>
    </div>
  );
}

/** The Harvest briefing as a real table, built from the scenario's own numbers. */
function HarvestTable({ scenario }: { scenario: Scenario }) {
  const s = moduleFor(scenario).init(scenario) as HarvestState;
  return (
    <DataTable
      caption={`What each terrace needs. Supplies: ${formatNumber(s.reservoir.initial)} L of water and ${formatNumber(s.compost.initial)} compost units.`}
      rowHeader="Terrace"
      columns={[
        { key: "crop", header: "Crop" },
        { key: "water", header: "Water needed", numeric: true },
        { key: "need", header: "Nutrients needed", numeric: true },
        { key: "has", header: "Nutrients it has", numeric: true },
        { key: "yield", header: "Full harvest", numeric: true },
      ]}
      rows={s.fields.map((f) => ({
        key: f.id,
        header: f.name,
        cells: { crop: f.crop, water: `${formatNumber(f.waterDemand)} L`, need: `${f.nutrientNeed} units`, has: `${f.nutrientBase} units`, yield: `${formatNumber(f.potentialYield)} kg` },
      }))}
    />
  );
}

/**
 * A one-off answer as a row of buttons. Each press is a deliberate act, so moving through the options
 * with the keyboard never records anything (arrowing through radio buttons would).
 */
function Say({ label, options, said, onSay }: { label: string; options: readonly { id: string; label: string }[]; said: string | null; onSay(id: string): void }) {
  return (
    <fieldset className="experiment__say">
      <legend className="experiment__say-prompt">{label}</legend>
      <div className="experiment__actions">
        {options
          .filter((o) => said === null || o.id === said)
          .map((o) => (
            // The pressed button stays where it is, so focus stays with it.
            <Button key={o.id} aria-pressed={said === null ? undefined : true} icon={said === null ? undefined : "check"} onClick={() => said === null && onSay(o.id)}>
              {o.label}
            </Button>
          ))}
      </div>
      {said !== null && (
        <p className="experiment__note" role="status">
          Noted. Archive weighs this with everything else.
        </p>
      )}
    </fieldset>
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
    <div className="experiment__foot">
      <Button
        variant="primary"
        onClick={() => {
          if (i) finishLab(i.id);
          closeIntervention();
        }}
      >
        Back to Archive's review
      </Button>
    </div>
  );
  if (!i || !attempt) {
    return (
      <div className="screen experiment">
        <h1 className="screen__title" tabIndex={-1}>
          Nothing is open
        </h1>
        {back}
      </div>
    );
  }
  const crisis = mainOf(scenarioById(attempt.scenarioId));
  const signal = i.expectedObservations;
  const said = session.observations.find((o) => o.id === `self/${i.id}/${signal.id}`)?.outcome ?? null;
  const fieldNames = crisis.kind === "harvest" ? (moduleFor(crisis).init(crisis) as HarvestState).fields.map((f) => f.name) : [];
  const asTable = i.kind === "clarification" && i.representations.includes("table") && fieldNames.length > 0 && Boolean(i.assessmentId);
  const body = (i.body ?? []).filter((line) => !asTable || !fieldNames.some((n) => line.startsWith(n)));
  const List = i.kind === "worked-example" ? "ol" : "ul";

  return (
    <div className="screen experiment" data-kind={i.kind}>
      <header className="screen__head experiment__head">
        <p className="experiment__kicker">{KIND[i.kind]}</p>
        <h1 className="screen__title" tabIndex={-1}>
          {i.title}
        </h1>
        <p className="screen__lede">{i.summary}</p>
      </header>
      {i.lab && <Lab i={{ ...i, lab: i.lab }} />}
      {body.length > 0 && (
        <List className="experiment__body" data-kind={i.kind}>
          {body.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </List>
      )}
      {asTable && <HarvestTable scenario={crisis} />}
      {i.kind === "worked-example" && i.assessmentId && <Callout>You have just seen the method, so the question below counts as assisted practice.</Callout>}
      {i.assessmentId && (
        <Panel title="Your turn" className="experiment__check">
          <Item id={i.assessmentId} />
        </Panel>
      )}
      {!i.lab && !i.assessmentId && (
        <Panel title="Try it" className="experiment__try">
          <div className="experiment__actions">
            {session.prefs.renderer === "3d" ? (
              <Button onClick={() => setPrefs({ renderer: "structured" })}>Switch to the structured view</Button>
            ) : (
              <p className="experiment__note" ref={structured} tabIndex={-1}>
                You are using the structured view.
              </p>
            )}
            <Button icon="settings" onClick={() => open("settings")}>
              Open the settings
            </Button>
          </div>
          <Say label="Compared with before, entering amounts as plain number fields is:" options={signal.outcomes.map((id) => ({ id, label: SAID[id] ?? id }))} said={said} onSay={(id) => selfReport(i.id, signal.id, id)} />
        </Panel>
      )}
      {back}
    </div>
  );
}
