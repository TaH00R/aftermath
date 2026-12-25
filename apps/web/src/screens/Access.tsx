import { useGame } from "../game/store.js";
import { PrefsForm } from "./Prefs.js";

export function Access() {
  const goTo = useGame((g) => g.goTo);
  return (
    <>
      <h1 tabIndex={-1}>How do you want to work?</h1>
      <p className="lede">Set this up before anything moves or makes a sound. Nobody asks why, and you can change any of it at any time from Settings.</p>
      <PrefsForm />
      <div className="actions">
        <button type="button" className="primary" onClick={() => goTo("awakening")}>
          Continue
        </button>
      </div>
    </>
  );
}
