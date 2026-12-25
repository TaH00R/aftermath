// The first screen: the name, what this is, and a way in. With a save on this device it offers to go on,
// says where you left the city, and asks before anything is erased.
import { useId, useState } from "react";
import { cityRecovery, planFor } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, StatusTag } from "../ui/kit/index.js";
import { CityMap, districtStatus } from "./cityMap.js";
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
  const begin = useGame((g) => g.begin);
  const resume = useGame((g) => g.resume);
  const open = useGame((g) => g.open);
  const [confirming, setConfirming] = useState(false);
  // After "Keep my progress", focus goes back to the button that asked.
  const again = useFocusWhen<HTMLButtonElement>(!confirming);
  const uid = useId();
  const { restored } = cityRecovery(session);
  return (
    <div className="screen landing">
      <div className="landing__intro">
        <p className="landing__kicker">Three districts. One season at a time.</p>
        <h1 className="screen__title landing__title" tabIndex={-1}>
          <Mark />
          <span>Aftermath</span>
        </h1>
        <p className="landing__line">The city stopped working. Bring it back by understanding it.</p>
        <p className="landing__about">
          You plan with what little is left, say what you expect, run a season and see what happened. When something goes wrong, the station's records help you work out why, and they say when they are not sure.
        </p>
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
        <div className="landing__actions">
          {hasSave ? (
            <>
              <Button variant="primary" onClick={resume}>
                Continue
              </Button>
              {!confirming && (
                <Button ref={again} onClick={() => setConfirming(true)}>
                  Begin again
                </Button>
              )}
            </>
          ) : (
            <Button variant="primary" onClick={begin}>
              Begin
            </Button>
          )}
        </div>
        {confirming && (
          <div className="landing__confirm" role="group" aria-labelledby={`${uid}-confirm`}>
            <p className="landing__confirm-text" id={`${uid}-confirm`} role="status">
              Beginning again replaces the progress saved on this device. Your settings are kept.
            </p>
            <div className="landing__confirm-actions">
              <Button variant="danger" onClick={begin}>
                Erase saved progress and begin again
              </Button>
              <Button autoFocus onClick={() => setConfirming(false)}>
                Keep my progress
              </Button>
            </div>
          </div>
        )}
        <div className="landing__more">
          <Button onClick={() => open("settings")}>Accessibility</Button>
          <Button onClick={() => open("about")}>About</Button>
        </div>
      </div>
      <figure className="landing__plate">
        <CityMap session={session} />
        <figcaption className="landing__plate-caption">
          <span>Plan of the city</span>
          <span>
            {restored} of {DISTRICTS.length} districts restored
          </span>
        </figcaption>
      </figure>
      <ul className="landing__facts" aria-label="How it plays">
        <li>Plays fully by keyboard</li>
        <li>3D or structured text, same game</li>
        <li>Kept on this device, no account</li>
      </ul>
    </div>
  );
}
