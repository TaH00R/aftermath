// The first screen: the name, what this is, and a way in. With a save on this device it offers to go on,
// says where you left the city, and asks before anything is erased.
import { useId, useState } from "react";
import { cityRecovery, finaleSolved, planFor } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, StatusTag } from "../ui/kit/index.js";
import { CityMap, districtStatus } from "./cityMap.js";
import { CityScene, useCity3d } from "./CityScene.js";
import { DISTRICTS, RECOVERY_WORDS } from "./places.js";
import { useFocusWhen } from "./ui.js";
import "./entry.css";

/** The game's mark (the same path as the bar's in App.tsx): two blocks and, following from them, a leaf. */
function Mark() {
  return (
    <svg className="landing__mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M18 28v-8A20 20 0 0 1 38 0h8v8a20 20 0 0 1-20 20zM0 36h28v28H0zM36 36h28v28H36z" />
    </svg>
  );
}

const TONE = { ok: "ok", warning: "warning", critical: "critical" } as const;

export function Landing() {
  const session = useGame((g) => g.session);
  const hasSave = useGame((g) => g.hasSave);
  const oldSave = useGame((g) => g.oldSave);
  const begin = useGame((g) => g.begin);
  const resume = useGame((g) => g.resume);
  const open = useGame((g) => g.open);
  const [confirming, setConfirming] = useState(false);
  // After "Keep my progress", focus goes back to the button that asked.
  const again = useFocusWhen<HTMLButtonElement>(!confirming);
  const uid = useId();
  const { restored } = cityRecovery(session);
  const in3d = useCity3d();
  return (
    <div className="screen landing" data-view={in3d ? "3d" : undefined}>
      {in3d && (
        <div className="landing__scene" aria-hidden="true">
          <CityScene calm restored={!hasSave} fallback={null} />
        </div>
      )}
      <div className="landing__intro">
        <h1 className="screen__title landing__title" tabIndex={-1}>
          <Mark />
          <span>Aftermath</span>
        </h1>
        <p className="landing__line">The city stopped working. Bring it back to life.</p>
        <p className="landing__about">Share out water, power and goods. Run it, watch what happens, and find out why.</p>
        {hasSave && (
          <div className="landing__save">
            <p className="landing__save-title">Saved on this device</p>
            <ul className="landing__save-list">
              {DISTRICTS.filter((d) => planFor(d.id)).map((d) => {
                const state = districtStatus(session, d.id).state;
                const words = state === "closed" ? null : RECOVERY_WORDS[state];
                return (
                  <li key={d.id}>
                    <span className="landing__save-name">{d.name}</span> {words && <StatusTag status={TONE[words.tone]}>{words.text}</StatusTag>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {oldSave && !hasSave && <p className="landing__about">A save from an older version of the game could not be opened. A copy of it is kept in this browser.</p>}
        <div className="landing__actions">
          {hasSave ? (
            <>
              <Button variant="primary" icon="run" onClick={resume}>
                Continue
              </Button>
              {!confirming && (
                <Button ref={again} onClick={() => setConfirming(true)}>
                  New game
                </Button>
              )}
            </>
          ) : (
            <Button variant="primary" icon="run" onClick={begin}>
              Play
            </Button>
          )}
        </div>
        {confirming && (
          <div className="landing__confirm" role="group" aria-labelledby={`${uid}-confirm`}>
            <p className="landing__confirm-text" id={`${uid}-confirm`} role="status">
              A new game replaces the progress saved on this device. Your settings are kept.
            </p>
            <div className="landing__confirm-actions">
              <Button variant="danger" onClick={begin}>
                Erase saved progress and start a new game
              </Button>
              <Button autoFocus onClick={() => setConfirming(false)}>
                Keep my progress
              </Button>
            </div>
          </div>
        )}
        <div className="landing__more">
          <Button icon="settings" onClick={() => open("settings")}>Settings and accessibility</Button>
          <Button icon="note" onClick={() => open("about")}>About</Button>
        </div>
      </div>
      {!in3d && (
        <figure className="landing__plate">
          <CityMap session={session} />
          <figcaption className="landing__plate-caption">
            <span>Plan of the city</span>
            <span>
              {restored + Number(finaleSolved(session))} of {DISTRICTS.length} districts restored
            </span>
          </figcaption>
        </figure>
      )}
      <ul className="landing__facts" aria-label="How it plays">
        <li>Plays fully by keyboard</li>
        <li>In 3D or as text, the same game</li>
        <li>Kept on this device, no account</li>
      </ul>
    </div>
  );
}
