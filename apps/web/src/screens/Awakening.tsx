// The opening: a short captioned sequence that never advances by itself and can be skipped, then the
// research terminal with the consent choice and two optional starting questions.
import { useState } from "react";
import { assessmentById, districtPlans } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Item } from "./Item.js";
import { Choices, useFocusWhen } from "./ui.js";

const LINES = [
  "Power comes back to one room of the research station. Dust on every bench. One terminal is still lit.",
  "Outside, the city is quiet. The reservoir is low, the terraces are dry, and nobody has run the systems in years.",
  "The station kept its records. They answer to the name Archive.",
  "Archive: I hold what the researchers learned. I can tell you what I see and how sure I am. The decisions are yours.",
];

export function Awakening() {
  const consent = useGame((g) => g.session.consent);
  const setConsent = useGame((g) => g.setConsent);
  const goTo = useGame((g) => g.goTo);
  const [line, setLine] = useState(0);
  // The starting questions of the first district. Other districts ask theirs when they open.
  const baseline = (districtPlans()[0]?.main.assessmentIds ?? []).filter((id) => assessmentById(id)?.role === "baseline");
  const atTerminal = line >= LINES.length;
  const terminal = useFocusWhen<HTMLHeadingElement>(atTerminal);

  if (!atTerminal) {
    return (
      <>
        <h1 tabIndex={-1}>Awakening</h1>
        <p className="lede" role="status">
          {LINES[line]}
        </p>
        <p className="note">
          {line + 1} of {LINES.length}
        </p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => setLine(line + 1)}>
            {line + 1 === LINES.length ? "Go to the terminal" : "Next"}
          </button>
          <button type="button" onClick={() => setLine(LINES.length)}>
            Skip the opening
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <h1 tabIndex={-1} ref={terminal}>
        Research terminal
      </h1>
      <section aria-labelledby="consent-h">
        <h2 id="consent-h">Research use</h2>
        <p>Everything you do here is kept on this device. Saying yes allows an anonymous record of this session to be included in research on how people learn. It changes nothing in the game, and you can change it later in Settings.</p>
        <Choices
          legend="May an anonymous record of this session be used for research?"
          options={[
            { id: "no", label: "No" },
            { id: "yes", label: "Yes" },
          ]}
          value={consent === true ? "yes" : "no"}
          onChange={(id) => setConsent(id === "yes")}
        />
      </section>
      {baseline.length > 0 && (
        <section aria-labelledby="start-h">
          <h2 id="start-h">Before you start</h2>
          <p>{baseline.length === 2 ? "Two questions" : "A few questions"}, all optional. They tell Archive where you are starting from. Leaving them out is not counted against anything.</p>
          {baseline.map((id) => (
            <Item key={id} id={id} />
          ))}
        </section>
      )}
      <div className="actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            if (consent === null) setConsent(false);
            goTo("world");
          }}
        >
          Go to the city
        </button>
      </div>
    </>
  );
}
