// The opening: how the city fell (Fall.tsx), a short captioned sequence that never advances by itself, then the
// research terminal with the consent choice and two optional starting questions.
import { useState } from "react";
import { assessmentById, districtPlans } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, ChoiceList, Panel } from "../ui/kit/index.js";
import { CityScene, useCity3d } from "./CityScene.js";
import { Fall } from "./Fall.js";
import { Item } from "./Item.js";
import { useFocusWhen } from "./ui.js";
import "./entry.css";

const LINES = [
  "Power comes back to one room of the research station. Dust on every bench. One terminal is still lit.",
  "Outside, the city is quiet. The reservoir is low, the terraces are dry, and nobody has run the systems in years.",
  "The station kept its records. They answer to the name Archive.",
  "Archive: I hold what the researchers learned. I can tell you what I see and how sure I am. The decisions are yours.",
];

/** Where the camera stands for each line: the lit room, the whole city, the dark Nexus beside the station, and back. */
const SHOTS = [["station"], [], ["station", "nexus"], ["station"]] as const;

export function Awakening() {
  const consent = useGame((g) => g.session.consent);
  const setConsent = useGame((g) => g.setConsent);
  const goTo = useGame((g) => g.goTo);
  const in3d = useCity3d();
  const [fell, setFell] = useState(false);
  const [line, setLine] = useState(0);
  // The starting questions of the first district. Other districts ask theirs when they open.
  const baseline = (districtPlans()[0]?.main.assessmentIds ?? []).filter((id) => assessmentById(id)?.role === "baseline");
  const atTerminal = line >= LINES.length;
  const terminal = useFocusWhen<HTMLHeadingElement>(atTerminal);

  const awake = useFocusWhen<HTMLHeadingElement>(fell);

  if (!fell) return <Fall onDone={() => setFell(true)} />;
  if (!atTerminal) {
    const last = line + 1 === LINES.length;
    return (
      <div className="screen awakening" data-view={in3d ? "3d" : undefined}>
        {in3d && (
          <div className="awakening__scene">
            <CityScene calm near={SHOTS[line]} fallback={null} />
          </div>
        )}
        <div className="awakening__console">
          <div className="awakening__bar">
            <h1 className="screen__title awakening__title" tabIndex={-1} ref={awake}>
              Awakening
            </h1>
            <p className="awakening__count">
              {line + 1} of {LINES.length}
            </p>
          </div>
          <div className="awakening__ticks" aria-hidden="true">
            {LINES.map((_, i) => (
              <i key={i} data-on={i <= line || undefined} />
            ))}
          </div>
          <ol className="awakening__log">
            {LINES.slice(0, line).map((l) => (
              <li key={l} className="awakening__line" data-past="">
                {l}
              </li>
            ))}
            <li className="awakening__line" data-now="" data-voice={LINES[line]!.startsWith("Archive:") ? "archive" : undefined}>
              <p key={line} className="awakening__now" role="status">
                {LINES[line]}
              </p>
            </li>
          </ol>
          <div className="awakening__actions">
            <Button variant="primary" onClick={() => setLine(line + 1)}>
              {last ? "Go to the terminal" : "Next"}
            </Button>
            <Button onClick={() => setLine(LINES.length)}>Skip the opening</Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="screen terminal">
      <header className="screen__head terminal__head">
        <p className="entry__kicker">Archive · records kept on this device</p>
        <h1 className="screen__title" tabIndex={-1} ref={terminal}>
          Research terminal
        </h1>
        <p className="screen__lede">Two things before you go out into the city. Neither one is required.</p>
      </header>
      <div className="terminal__panels">
        <Panel title="Research use" className="terminal__consent">
          <p className="terminal__text">
            Everything you do here is kept on this device. Saying yes allows an anonymous record of this session to be included in research on how people learn. It changes nothing in the game, and you can change it later in Settings.
          </p>
          <ChoiceList
            legend="May an anonymous record of this session be used for research?"
            options={[
              { value: "no", label: "No" },
              { value: "yes", label: "Yes" },
            ]}
            value={consent === null ? null : consent ? "yes" : "no"}
            onChange={(id) => setConsent(id === "yes")}
            hint="If you choose nothing, the answer is no."
          />
        </Panel>
        {baseline.length > 0 && (
          <Panel title="Before you start" className="terminal__baseline">
            <p className="terminal__text">
              {baseline.length === 2 ? "Two questions" : "A few questions"}, all optional. They tell Archive where you are starting from. Leaving them out is not counted against anything.
            </p>
            <div className="terminal__items">
              {baseline.map((id) => (
                <Item key={id} id={id} />
              ))}
            </div>
          </Panel>
        )}
      </div>
      <div className="terminal__go">
        <Button
          variant="primary"
          onClick={() => {
            if (consent === null) setConsent(false);
            goTo("world");
          }}
        >
          Go to the city
        </Button>
      </div>
    </div>
  );
}
