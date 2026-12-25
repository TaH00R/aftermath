// The shell: one screen per phase, a top bar that is the same everywhere, the overlays and one live region.
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./screens/screens.css";
import { useEffect, useRef, type ComponentType } from "react";
import type { Phase } from "./game/session.js";
import { useGame } from "./game/store.js";
import { Access } from "./screens/Access.js";
import { Awakening } from "./screens/Awakening.js";
import { Crisis } from "./screens/Crisis.js";
import { Echo } from "./screens/Echo.js";
import { Intervention } from "./screens/Intervention.js";
import { Landing } from "./screens/Landing.js";
import { Overlays } from "./screens/Overlays.js";
import { applyPrefs } from "./screens/Prefs.js";
import { Restored } from "./screens/Restored.js";
import { Review } from "./screens/Review.js";
import { Transfer } from "./screens/Transfer.js";
import { LiveRegion } from "./screens/ui.js";
import { World } from "./screens/World.js";

const SCREENS: Record<Phase, ComponentType> = {
  landing: Landing, access: Access, awakening: Awakening, world: World, crisis: Crisis, review: Review,
  intervention: Intervention, echo: Echo, transfer: Transfer, restored: Restored,
};

export function App() {
  const phase = useGame((g) => g.session.phase);
  const hasSave = useGame((g) => g.hasSave);
  const unsaved = useGame((g) => g.unsaved);
  const prefs = useGame((g) => g.session.prefs);
  const open = useGame((g) => g.open);
  const goTo = useGame((g) => g.goTo);
  // A saved session is offered from the landing screen and never resumed silently.
  const shown: Phase = hasSave ? "landing" : phase;
  const Screen = SCREENS[shown];
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => applyPrefs(prefs), [prefs]);
  // A new screen starts at its heading, for the keyboard and for screen readers.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.querySelector<HTMLElement>("h1")?.focus();
    window.scrollTo(0, 0);
  }, [shown]);

  return (
    <>
      <a className="skip" href="#main">
        Skip to the main content
      </a>
      {shown !== "landing" && (
        <header className="top">
          <span className="brand">Aftermath</span>
          <nav aria-label="Game">
            {shown !== "world" && shown !== "access" && shown !== "awakening" && (
              <button type="button" className="quiet" onClick={() => goTo("world")}>
                City
              </button>
            )}
            <button type="button" className="quiet" onClick={() => open("mirror")}>
              Mirror
            </button>
            <button type="button" className="quiet" onClick={() => open("settings")}>
              Settings
            </button>
            <button type="button" className="quiet" onClick={() => open("about")}>
              About
            </button>
          </nav>
        </header>
      )}
      {unsaved && (
        <p className="callout" role="status">
          This browser is not letting the game save. You can keep playing, but your progress will be gone when the tab closes.
        </p>
      )}
      <main id="main" ref={main} tabIndex={-1}>
        <Screen />
      </main>
      <Overlays />
      <LiveRegion />
    </>
  );
}
