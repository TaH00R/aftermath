// Settings, Mirror and About. They open over any screen and never change where you are in the game.
import { DEFAULT_PREFS } from "@aftermath/contracts";
import { masteryOf } from "@aftermath/simulation";
import { useState } from "react";
import { content } from "../content.js";
import { learnerOf, milestones } from "../game/session.js";
import { useGame } from "../game/store.js";
import { MILESTONE_WORDS } from "./places.js";
import { PrefsForm } from "./Prefs.js";
import { Choices, Done, Modal } from "./ui.js";
import { evidenceCounts, evidenceWords, masteryBand } from "./words.js";

function Settings() {
  const consent = useGame((g) => g.session.consent);
  const setConsent = useGame((g) => g.setConsent);
  const setPrefs = useGame((g) => g.setPrefs);
  const erase = useGame((g) => g.erase);
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <p>Changes apply at once and never lose your place.</p>
      <PrefsForm />
      <button type="button" className="quiet" onClick={() => setPrefs(DEFAULT_PREFS)}>
        Put every setting back to its default
      </button>
      <h3>Research use</h3>
      <Choices
        legend="May an anonymous record of this session be used for research?"
        options={[
          { id: "no", label: "No" },
          { id: "yes", label: "Yes" },
        ]}
        value={consent === true ? "yes" : "no"}
        onChange={(id) => setConsent(id === "yes")}
      />
      <h3>What is stored</h3>
      <p>Your progress and settings are kept in this browser, on this device.</p>
      {confirming ? (
        <div className="actions">
          <button type="button" onClick={() => erase(true)}>
            Yes, erase my progress
          </button>
          <button type="button" autoFocus onClick={() => setConfirming(false)}>
            Keep it
          </button>
          <p className="note" role="status">
            This removes every season, answer and piece of evidence from this device and returns to the first screen. Your settings are kept. It cannot be undone.
          </p>
        </div>
      ) : (
        <button type="button" className="quiet" onClick={() => setConfirming(true)}>
          Erase my progress
        </button>
      )}
    </>
  );
}

function Mirror() {
  const session = useGame((g) => g.session);
  const learner = learnerOf(session);
  const open = session.district ? milestones(session, session.district).filter((m) => !m.done) : [];
  return (
    <>
      <p>This is private and stays on this device. It is not a score and nobody is ranked. It shows what the evidence says so far about each idea, and how much evidence there is.</p>
      <ul className="plain">
        {content.concepts.map((c) => {
          const m = masteryOf(content, learner, c.id);
          const evidence = m.history.flatMap((h) => session.observations.filter((o) => o.id === h.obsId));
          return (
            <li key={c.id}>
              <h3>{c.title}</h3>
              <p>{c.summary}</p>
              <p>
                <strong>{masteryBand(m)}.</strong>{" "}
                {m.n === 0
                  ? "Nothing you have done bears on this yet. That is not a mark against anything."
                  : evidenceCounts(m)}
              </p>
              {evidence.length > 0 && (
                <details>
                  <summary>The evidence for {c.title}</summary>
                  <ul>
                    {evidence.map((o) => (
                      <li key={o.id}>{evidenceWords(o)}</li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      <h3>How sure is this?</h3>
      <p>Not very. The estimates come from a small model whose settings were chosen by the authors, not fitted to data from learners. A few answers cannot say much, and a wrong answer can come from unclear instructions or awkward controls as easily as from a missing idea.</p>
      {open.length > 0 && (
        <>
          <h3>Still open</h3>
          <ul className="objectives">
            {open.map((m) => (
              <li key={m.id}>
                <Done done={false} /> {MILESTONE_WORDS[m.id]}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function About() {
  return (
    <>
      <p>Aftermath is a learning game about a city that stopped working. It was built for ConstructEd 2026.</p>
      <h3>What the models are</h3>
      <p>The simulation is a small set of rules with whole numbers, so the same decisions always give the same result. Each crisis lists what its model leaves out. The models are for teaching and are not forecasts of real farms, grids or markets.</p>
      <p>Archive keeps two estimates. One is how much evidence there is that an idea can be used (Bayesian knowledge tracing). The other weighs several explanations for a result: a missing idea, unclear instructions, awkward controls, or something it cannot name. It suggests the next step that should tell those apart or help most, and it says so when it cannot tell.</p>
      <h3>What it does not do</h3>
      <ul>
        <li>It does not infer anything about disability or intelligence, and it never uses speed, clicks or settings as evidence.</li>
        <li>Its settings were chosen by the authors and have not been fitted to data from learners.</li>
        <li>No study with learners has been run. Nothing here is a claim that the game improves learning.</li>
        <li>Accessibility has been built in and tested by the authors. No conformance to a standard is claimed.</li>
      </ul>
      <h3>How it was made</h3>
      <p>AI tools were used to help write the code, the content and the artwork. The game itself does not call an AI service: everything Archive says is composed by ordinary code from the models above.</p>
      <h3>Licences</h3>
      <p>Typefaces: Inter, Space Grotesk, IBM Plex Mono and Atkinson Hyperlegible, each under the SIL Open Font License. Libraries: React, three.js, React Three Fiber and Zustand, each under the MIT licence. The 3D scenes are procedural: no downloaded models or textures.</p>
    </>
  );
}

const TITLES = { settings: "Settings", mirror: "Mirror", about: "About Aftermath" } as const;

export function Overlays() {
  const overlay = useGame((g) => g.overlay);
  const open = useGame((g) => g.open);
  return (
    <Modal open={overlay !== null} title={overlay ? TITLES[overlay] : ""} onClose={() => open(null)}>
      {overlay === "settings" && <Settings />}
      {overlay === "mirror" && <Mirror />}
      {overlay === "about" && <About />}
    </Modal>
  );
}
