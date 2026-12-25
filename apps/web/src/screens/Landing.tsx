import { useState } from "react";
import { useGame } from "../game/store.js";

export function Landing() {
  const hasSave = useGame((g) => g.hasSave);
  const begin = useGame((g) => g.begin);
  const resume = useGame((g) => g.resume);
  const open = useGame((g) => g.open);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="landing">
      <h1 tabIndex={-1}>Aftermath</h1>
      <p className="lede">The city stopped working. Bring it back by understanding it.</p>
      <p>
        You plan with what little is left, say what you expect, run a season and see what happened. When something goes wrong, the station's records help you work out why, and they say when they are not sure.
      </p>
      <div className="actions">
        {hasSave && (
          <button type="button" className="primary" onClick={resume}>
            Continue
          </button>
        )}
        {!hasSave ? (
          <button type="button" className="primary" onClick={begin}>
            Begin
          </button>
        ) : confirming ? (
          <>
            <button type="button" onClick={begin}>
              Erase saved progress and begin again
            </button>
            <button type="button" autoFocus onClick={() => setConfirming(false)}>
              Keep my progress
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)}>
            Begin again
          </button>
        )}
        <button type="button" onClick={() => open("settings")}>
          Accessibility
        </button>
        <button type="button" onClick={() => open("about")}>
          About
        </button>
      </div>
      {confirming && (
        <p className="note" role="status">
          Beginning again replaces the progress saved on this device. Your settings are kept.
        </p>
      )}
    </div>
  );
}
