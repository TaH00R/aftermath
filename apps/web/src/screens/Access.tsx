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
        <h1 className="screen__title" tabIndex={-1}>
          How do you want to play?
        </h1>
        <p className="screen__lede">Pick a view and how much help you want. You can change both at any time.</p>
        <ul className="access__promises">
          <li>None of this counts for or against you.</li>
          <li>Each change takes effect at once, here on this page.</li>
        </ul>
      </header>
      <div className="access__form">
        <PrefsForm first />
        <div className="access__go">
          <Button variant="primary" onClick={() => goTo("awakening")}>
            Continue
          </Button>
          <p className="access__later">Settings is always in the bar at the top.</p>
        </div>
      </div>
    </div>
  );
}
