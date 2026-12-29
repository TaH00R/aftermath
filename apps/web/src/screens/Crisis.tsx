// The crisis: read the briefing, make a plan, predict, run the season, see what happened. It has two views of one
// session: the 3D shell, and this page, the Notebook, which is ordinary DOM from top to bottom. Every command and
// every reading is in both, and changing view changes nothing else.
import { moduleFor } from "@aftermath/simulation";
import { useEffect, useRef } from "react";
import { currentPlay, type Play } from "../game/session.js";
import { useGame } from "../game/store.js";
import { webglAvailable } from "../three/support.js";
import { Button, Callout, Icon, Meter, Toolbar } from "../ui/kit/index.js";
import { BOARDS } from "./boards/index.js";
import "./crisis.css";
import { CrisisShell } from "./CrisisShell.js";
import { Goals, Help, Outcome, Predicted, Predictions, useOutcomeFocus, useSeason } from "./crisis-parts.js";
import { hasJournal, JournalSection } from "./journal.js";
import { Thing } from "./Thing.js";
import { inTerms } from "./words.js";

export function Crisis() {
  const session = useGame((g) => g.session);
  const goTo = useGame((g) => g.goTo);
  const setPrefs = useGame((g) => g.setPrefs);
  const play = currentPlay(session);
  // A crisis without a scene of its own is played in the Notebook, with its drawing.
  const canShow = play !== null && BOARDS[play.scenario.kind]?.Detail !== undefined && webglAvailable();
  const in3d = canShow && session.prefs.renderer === "3d";
  // The button that changed the view went with the old one, so the new view starts at its heading.
  const was = useRef(in3d);
  useEffect(() => {
    if (was.current !== in3d) document.querySelector<HTMLElement>("#main h1")?.focus();
    was.current = in3d;
  }, [in3d]);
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
  // The key starts a new attempt or branch with fresh panels and no leftover drafts.
  const key = `${play.attempt.id}/${play.branch.id}`;
  return in3d ? <CrisisShell key={key} play={play} /> : <Notebook key={key} play={play} onOpenScene={canShow ? () => setPrefs({ renderer: "3d" }) : undefined} />;
}

function Notebook({ play, onOpenScene }: { play: Play; onOpenScene?: () => void }) {
  const goTo = useGame((g) => g.goTo);
  const { scenario, state, attempt, whatIf } = play;
  const { act, onInvalid, blocked, season, startOver } = useSeason();
  const outcome = useOutcomeFocus(state.status);
  const mod = moduleFor(scenario);
  const Board = BOARDS[scenario.kind];
  const planning = state.status === "planning";
  const complete = state.status === "complete";

  const bench = (
    <section className="crisis__bench" aria-labelledby="plan-h">
      <h2 id="plan-h" className="crisis__label">
        {planning ? "Your plan" : complete ? inTerms(scenario, "How the season went") : inTerms(scenario, `The season, step ${state.tick} of ${state.maxTicks}`)}
      </h2>
      {planning && <p className="crisis__how">{scenario.accessibleDescriptions.controls}</p>}
      <div className="crisis__workbench">
        {Board?.Scene && (
          <figure className="crisis__schematic">
            <Board.Scene scenario={scenario} state={state} />
            <figcaption className="crisis__caption">{planning ? "The district as you have planned it. Every number in the drawing is also written in the plan." : inTerms(scenario, "The district as the season stands. Every number in the drawing is also written beside it.")}</figcaption>
          </figure>
        )}
        <div className="crisis__plan">
          {Board ? (
            <Board.Plan
              scenario={scenario}
              state={state}
              act={act}
              onInvalid={onInvalid}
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
          {onOpenScene && (
            <div>
              <Button onClick={onOpenScene}>Open the 3D scene</Button>
            </div>
          )}
          {whatIf && (
            <Callout className="crisis__what-if">
              <p>
                <strong>This is a what-if.</strong> It is a copy of your {inTerms(scenario, "season")} from an earlier point. Change anything and run it. It is never counted as evidence about you.
              </p>
              <Button onClick={() => goTo("echo")}>Back to Rewind</Button>
            </Callout>
          )}
        </header>
        {!complete && <Goals play={play} />}
      </div>

      {complete && <Outcome play={play} headingRef={outcome} />}

      {bench}

      {!whatIf && hasJournal(scenario) && <JournalSection play={play} />}

      {planning && scenario.predictionTargets.length > 0 && (
        <section className="crisis__predict" aria-labelledby="predict-h">
          <div className="crisis__step-head">
            <h2 id="predict-h" className="crisis__label">
              Your prediction
            </h2>
            <p className="crisis__note">Before the {inTerms(scenario, "season")} runs, say what you expect. This is optional, and it is how you check your own reasoning. Any of the three is enough.</p>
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
            {inTerms(scenario, "Run the season")}
          </h2>
          <div className="crisis__run-body">
            <Toolbar label={inTerms(scenario, "Season controls")} className="crisis__controls">
              {Board?.weekly && (
                <Button variant="primary" icon="step" onClick={() => season("step")}>
                  Run one week
                </Button>
              )}
              <Button variant={Board?.weekly ? "quiet" : "primary"} icon="run" onClick={() => season("run")}>
                {planning ? inTerms(scenario, "Run the season") : "Run to the end"}
              </Button>
              {!Board?.weekly && (
                <Button icon="step" onClick={() => season("step")}>
                  {Board?.stepLabel?.(state) ?? "Step one tenth of the season"}
                </Button>
              )}
              <Button
                icon="reset"
                onClick={startOver}
              >
                Start over
              </Button>
            </Toolbar>
            {!planning && (
              <div className="crisis__season">
                <Meter label={inTerms(scenario, "Season")} value={state.tick} max={state.maxTicks} unit="steps" />
              </div>
            )}
          </div>
          {blocked && (
            <p className="crisis__problem" role="alert">
              <Icon name="critical" /> <span>{blocked}</span>
            </p>
          )}
          {!whatIf && !attempt.recorded && <Help play={play} />}
        </section>
      )}
    </div>
  );
}
