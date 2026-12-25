// Settings, Mirror and About. They open over any screen and never change where you are in the game.
import { DEFAULT_PREFS } from "@aftermath/contracts";
import { masteryOf } from "@aftermath/simulation";
import { useState } from "react";
import { content } from "../content.js";
import { directorFor, learnerOf, milestones } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, Callout, ChoiceList, Dialog, Disclosure, Heading, Section, StatusTag, Toolbar } from "../ui/kit/index.js";
import { EvidenceList, EvidencePips, Explanations, Verdict } from "./mirror-parts.js";
import { MILESTONE_WORDS } from "./places.js";
import { PrefsForm } from "./Prefs.js";
import { useFocusWhen } from "./ui.js";
import { evidenceCounts, masteryBand } from "./words.js";
import "./mirror.css";

function Settings() {
  const consent = useGame((g) => g.session.consent);
  const setConsent = useGame((g) => g.setConsent);
  const setPrefs = useGame((g) => g.setPrefs);
  const erase = useGame((g) => g.erase);
  const [confirming, setConfirming] = useState(false);
  // "Keep it" removes the question, so focus goes back to the button that asked it.
  const eraseButton = useFocusWhen<HTMLButtonElement>(!confirming);
  return (
    <div className="screen overlay settings">
      <p className="overlay__lede">Changes apply at once and never lose your place.</p>
      {/* The form brings its own groups (view, seeing, pace and motion, listening). */}
      <div className="settings__prefs">
        <PrefsForm />
        <Button onClick={() => setPrefs(DEFAULT_PREFS)}>Put every setting back to its default</Button>
      </div>
      <Section title="Research use">
        <ChoiceList
          legend="May an anonymous record of this session be used for research?"
          options={[
            { value: "no", label: "No" },
            { value: "yes", label: "Yes" },
          ]}
          value={consent === true ? "yes" : "no"}
          onChange={(v) => setConsent(v === "yes")}
        />
      </Section>
      <Section title="What is stored" className="settings__stored">
        <p>Your progress and settings are kept in this browser, on this device.</p>
        {confirming ? (
          <Callout tone="caution" className="settings__confirm">
            <p role="status">
              This removes every season, answer and piece of evidence from this device and returns to the first screen. Your settings are kept. It cannot be undone.
            </p>
            <Toolbar label="Erase my progress?">
              <Button autoFocus onClick={() => setConfirming(false)}>
                Keep it
              </Button>
              <Button variant="danger" onClick={() => erase(true)}>
                Yes, erase my progress
              </Button>
            </Toolbar>
          </Callout>
        ) : (
          <Button ref={eraseButton} onClick={() => setConfirming(true)}>
            Erase my progress
          </Button>
        )}
      </Section>
    </div>
  );
}

function Mirror() {
  const session = useGame((g) => g.session);
  const learner = learnerOf(session);
  const open = session.district ? milestones(session, session.district).filter((m) => !m.done) : [];
  // Only seasons the model has evidence about: before that it holds its starting guesses, which say nothing about you.
  const seasons = content.scenarios.filter((s) => !s.variantOf && (learner.hypotheses[s.id]?.evidence.length ?? 0) > 0);
  return (
    <div className="screen overlay mirror">
      <p className="overlay__lede">
        This is private and stays on this device. It is not a score and nobody is ranked. It shows what the evidence says so far about each idea, and how much evidence there is.
      </p>
      <Section title="The ideas" className="mirror__ideas">
        <ul className="ideas">
          {content.concepts.map((c) => {
            const m = masteryOf(content, learner, c.id);
            const evidence = m.history.flatMap((h) => session.observations.filter((o) => o.id === h.obsId));
            return (
              <li key={c.id} className="idea" data-evidence={m.n === 0 ? "none" : m.n < 3 ? "little" : "some"}>
                <Heading className="idea__title">{c.title}</Heading>
                <p className="idea__summary">{c.summary}</p>
                <div className="idea__reading">
                  <p className="idea__band">{masteryBand(m)}</p>
                  {m.n > 0 && <EvidencePips m={m} />}
                  <p className="idea__count">{m.n === 0 ? "Nothing you have done bears on this yet. That is not a mark against anything." : evidenceCounts(m)}</p>
                </div>
                {evidence.length > 0 && (
                  <Disclosure summary={`The evidence for ${c.title}`} className="idea__evidence">
                    <EvidenceList items={evidence} />
                  </Disclosure>
                )}
              </li>
            );
          })}
        </ul>
        <p className="pips-key" aria-hidden="true">
          <span className="pips__pip" data-kind="own" /> on your own <span className="pips__pip" data-kind="guided" /> first season and experiments{" "}
          <span className="pips__pip" data-kind="assisted" /> after help
        </p>
      </Section>
      <Section title="Explanations Archive is weighing" className="mirror__explanations">
        {seasons.length === 0 ? (
          <p>Archive weighs explanations once a season has run. None has run yet.</p>
        ) : (
          seasons.map((s) => {
            const { diagnosis } = directorFor(session, s);
            return (
              <div key={s.id} className="season">
                <Heading className="season__title">{s.title}</Heading>
                <Verdict scenario={s} diagnosis={diagnosis} />
                <Explanations scenario={s} diagnosis={diagnosis} />
              </div>
            );
          })
        )}
      </Section>
      <Section title="How sure is this?">
        <Callout tone="model">
          <p>
            Not very. The estimates come from a small model whose settings were chosen by the authors, not fitted to data from learners. A few answers cannot say much, and a wrong answer can come from unclear
            instructions or awkward controls as easily as from a missing idea.
          </p>
        </Callout>
      </Section>
      {open.length > 0 && (
        <Section title="Still open" className="mirror__open">
          <ul className="milestones">
            {open.map((m) => (
              <li key={m.id}>
                <StatusTag status="inactive">Not yet</StatusTag> {MILESTONE_WORDS[m.id]}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function About() {
  return (
    <div className="screen overlay about">
      <p className="overlay__lede">Aftermath is a learning game about a city that stopped working. It was built for ConstructEd 2026.</p>
      <Section title="What the models are">
        <p>The simulation is a small set of rules with whole numbers, so the same decisions always give the same result. Each crisis lists what its model leaves out. The models are for teaching and are not forecasts of real farms, grids or markets.</p>
        <p>
          Archive keeps two estimates. One is how much evidence there is that an idea can be used (Bayesian knowledge tracing). The other weighs several explanations for a result: a missing idea, unclear instructions,
          awkward controls, or something it cannot name. It suggests the next step that should tell those apart or help most, and it says so when it cannot tell.
        </p>
      </Section>
      <Section title="What it does not do">
        <ul className="about__limits">
          <li>It does not infer anything about disability or intelligence, and it never uses speed, clicks or settings as evidence.</li>
          <li>Its settings were chosen by the authors and have not been fitted to data from learners.</li>
          <li>No study with learners has been run. Nothing here is a claim that the game improves learning.</li>
          <li>Accessibility has been built in and tested by the authors. No conformance to a standard is claimed.</li>
        </ul>
      </Section>
      <Section title="How it was made">
        <Callout tone="note" className="about__ai">
          <p>AI tools were used to help write the code, the content and the artwork. The game itself does not call an AI service: everything Archive says is composed by ordinary code from the models above.</p>
        </Callout>
      </Section>
      <Section title="Licences">
        <dl className="about__licences">
          <div>
            <dt>Aftermath</dt>
            <dd>The game's own code and content are under the MIT licence. Copyright 2026 TaH00R.</dd>
          </div>
          <div>
            <dt>Typefaces</dt>
            <dd>Inter, Space Grotesk, IBM Plex Mono and Atkinson Hyperlegible. The design lab adds Archivo, B612, Bricolage Grotesque, Figtree, Fraunces, Geist, Geist Mono, JetBrains Mono, Public Sans and Source Serif 4. Each is under the SIL Open Font License.</dd>
          </div>
          <div>
            <dt>Libraries</dt>
            <dd>React, three.js, React Three Fiber and Zustand, each under the MIT licence.</dd>
          </div>
          <div>
            <dt>3D scenes</dt>
            <dd>Procedural: no downloaded models or textures.</dd>
          </div>
        </dl>
        <p>
          Full texts: <a href="licences/libraries.md">libraries</a> and <a href="licences/typefaces.txt">typefaces</a>.
        </p>
      </Section>
    </div>
  );
}

const TITLES = { settings: "Settings", mirror: "Mirror", about: "About Aftermath" } as const;

export function Overlays() {
  const overlay = useGame((g) => g.overlay);
  const open = useGame((g) => g.open);
  return (
    <div className="screen overlays">
      <Dialog open={overlay !== null} title={overlay ? TITLES[overlay] : ""} onClose={() => open(null)}>
        {overlay === "settings" && <Settings />}
        {overlay === "mirror" && <Mirror />}
        {overlay === "about" && <About />}
      </Dialog>
    </div>
  );
}
