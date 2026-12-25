// The first choice: how you want to work, before anything moves or makes a sound.
import { useGame } from "../game/store.js";
import { Button } from "../ui/kit/index.js";
import { PrefsForm } from "./Prefs.js";
import "./entry.css";

export function Access() {
  const goTo = useGame((g) => g.goTo);
  return (
    <div className="screen access">
      <header className="screen__head access__head">
        <p className="entry__kicker">Your setup</p>
        <h1 className="screen__title" tabIndex={-1}>
          How do you want to work?
        </h1>
        <p className="screen__lede">Set this up before anything moves or makes a sound. Nobody asks why, and you can change any of it at any time from Settings.</p>
        <ul className="access__promises">
          <li>Every option works with every other.</li>
          <li>None of it is ever treated as evidence about you.</li>
          <li>Each change takes effect at once, here on this page.</li>
        </ul>
      </header>
      <div className="access__form">
        <PrefsForm />
        <div className="access__go">
          <Button variant="primary" onClick={() => goTo("awakening")}>
            Continue
          </Button>
          <p className="access__later">Settings stays in the bar at the top of every screen.</p>
        </div>
      </div>
    </div>
  );
}
