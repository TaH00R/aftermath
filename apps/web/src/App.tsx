// The shell: the bar that is the same on every screen, one screen per phase, the overlays and one live region.
import "./styles/index.js";
import "./screens/frame.css";
import "./screens/screens.css";
import { useEffect, useRef, type ComponentType, type CSSProperties } from "react";
import { currentPlay, districtPlans, milestones, planFor, recoveryOf, type Phase, type Session } from "./game/session.js";
import { useGame } from "./game/store.js";
import { Access } from "./screens/Access.js";
import { Awakening } from "./screens/Awakening.js";
import { Crisis } from "./screens/Crisis.js";
import { Echo } from "./screens/Echo.js";
import { Intervention } from "./screens/Intervention.js";
import { Landing } from "./screens/Landing.js";
import { Overlays } from "./screens/Overlays.js";
import { Restored } from "./screens/Restored.js";
import { Review } from "./screens/Review.js";
import { Transfer } from "./screens/Transfer.js";
import { World } from "./screens/World.js";
import { Announcer, applyPrefs, Button, Callout, SkipLink, Steps } from "./ui/kit/index.js";

const SCREENS: Record<Phase, ComponentType> = {
  landing: Landing, access: Access, awakening: Awakening, world: World, crisis: Crisis, review: Review,
  intervention: Intervention, echo: Echo, transfer: Transfer, restored: Restored,
};

/** The game's mark: two blocks and, following from them, a leaf. Decoration beside the name. */
function Mark() {
  return (
    <svg className="frame__mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M18 28v-8A20 20 0 0 1 38 0h8v8a20 20 0 0 1-20 20zM0 36h28v28H0zM36 36h28v28H36z" />
    </svg>
  );
}

const IN_DISTRICT: readonly Phase[] = ["crisis", "review", "intervention", "echo", "transfer", "restored"];

/** Where the learner is in the district they are working on. Position only: it is not navigation. */
function Loop({ session, phase }: { session: Session; phase: Phase }) {
  const plan = session.district ? planFor(session.district) : null;
  if (!plan || !IN_DISTRICT.includes(phase)) return null;
  const steps = ["Crisis", "Archive's review", ...(plan.retry ? ["Second attempt"] : []), "Transfer", "Restored"];
  const second = currentPlay(session)?.scenario.independent === true;
  const current = phase === "restored" ? steps.length - 1 : phase === "transfer" ? steps.length - 2 : second ? 2 : phase === "crisis" ? 0 : 1;
  return (
    <div className="frame__loop">
      <Steps label="Where you are in this district" steps={steps} current={current} />
    </div>
  );
}

/** How much of the city is back, from 0 to 1: the share of all milestones that are done. */
function recovery(session: Session): { share: number; restored: number } {
  const all = districtPlans().map((p) => milestones(session, p.district));
  const marks = all.flat();
  return { share: marks.length ? marks.filter((m) => m.done).length / marks.length : 0, restored: all.filter((m) => m.length > 0 && m.every((x) => x.done)).length };
}

export function App() {
  const session = useGame((g) => g.session);
  const hasSave = useGame((g) => g.hasSave);
  const unsaved = useGame((g) => g.unsaved);
  const open = useGame((g) => g.open);
  const goTo = useGame((g) => g.goTo);
  const { phase, prefs } = session;
  // A saved session is offered from the landing screen and never resumed silently.
  const shown: Phase = hasSave ? "landing" : phase;
  const Screen = SCREENS[shown];
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const city = recovery(session);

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
    <div
      className="frame"
      data-phase={shown}
      data-recovery={session.district ? recoveryOf(session, session.district) : "damaged"}
      data-restored={city.restored}
      style={{ "--recovery": city.share.toFixed(3) } as CSSProperties}
    >
      <SkipLink target="main">Skip to the main content</SkipLink>
      {shown !== "landing" && (
        <header className="frame__bar">
          <p className="frame__brand">
            <Mark />
            Aftermath
          </p>
          <Loop session={session} phase={shown} />
          <nav className="frame__nav" aria-label="Game">
            {shown !== "world" && shown !== "access" && shown !== "awakening" && <Button onClick={() => goTo("world")}>City</Button>}
            <Button onClick={() => open("mirror")}>Mirror</Button>
            <Button onClick={() => open("settings")}>Settings</Button>
            <Button onClick={() => open("about")}>About</Button>
          </nav>
        </header>
      )}
      {unsaved && (
        <Callout tone="caution" className="frame__notice">
          <p>This browser is not letting the game save. You can keep playing, but your progress will be gone when the tab closes.</p>
        </Callout>
      )}
      {/* .old fences the first stylesheet; a screen rebuilt on the kit wraps itself in .screen and is outside it. */}
      <main id="main" ref={main} tabIndex={-1} className="frame__main old">
        <Screen />
      </main>
      <div className="old">
        <Overlays />
      </div>
      <Announcer />
    </div>
  );
}
