// The intro: how the city fell, before the player wakes up in it. In 3D it plays by itself, with captions, a pause and
// a way past it. With reduced motion it is a row of stills, moved on by hand; without 3D it is a short text.
import { lazy, useCallback, useEffect, useRef, useState } from "react";
import { play } from "../game/sound.js";
import { useGame } from "../game/store.js";
import { Button } from "../ui/kit/index.js";
import { useCity3d } from "./CityScene.js";
import { BEATS, beatAt, FALLS, LENGTH } from "./fallStory.js";
import { SceneSlot } from "./SceneSlot.js";
import "./fall.css";

const FallScene = lazy(() => import("../three/FallScene.js"));
/** The captions do not wait longer than this for the picture, in milliseconds. */
const PATIENCE = 8000;
const TITLE = "How the city fell";

export function Fall({ onDone }: { onDone: () => void }) {
  const in3d = useCity3d();
  if (in3d) return <Film onDone={onDone} />;
  return (
    <div className="screen fall-text">
      <header className="screen__head">
        <h1 className="screen__title" tabIndex={-1}>
          {TITLE}
        </h1>
      </header>
      <div className="fall-text__story">
        {BEATS.slice(0, -1).map((b) => (
          <p key={b.from}>{b.words}</p>
        ))}
        <p>That was years ago.</p>
      </div>
      <Button variant="primary" onClick={onDone}>
        Go on
      </Button>
    </div>
  );
}

function Film({ onDone }: { onDone: () => void }) {
  const stills = useGame((g) => g.session.prefs.reducedMotion);
  const clock = useRef(0);
  const [beat, setBeat] = useState(0);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const id = window.setTimeout(onReady, PATIENCE);
    return () => window.clearTimeout(id);
  }, [onReady]);
  const running = ready && !paused && !stills;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      // A tab that was hidden goes on from where it was.
      const next = clock.current + Math.min(0.25, Math.max(0, now - last) / 1000);
      last = now;
      if (Object.values(FALLS).some((at) => clock.current < at && next >= at)) play("fall");
      clock.current = next;
      setBeat(beatAt(next));
      if (next >= LENGTH) done.current();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);
  const now = BEATS[beat]!;
  if (stills) clock.current = now.still;
  const last = beat === BEATS.length - 1;
  return (
    <div className="screen fall">
      <h1 className="fall__title" tabIndex={-1}>
        {TITLE}
      </h1>
      <div className="fall__scene">
        <SceneSlot fallback={null}>
          <FallScene clock={clock} still={stills ? now.still : null} reducedMotion={stills} description="The city from above. It is whole and lit at first. Then the Fields, the Foundry, the Exchange and the Nexus fall into ruin, one after another." onReady={onReady} />
        </SceneSlot>
      </div>
      <div className="fall__words">
        <p key={beat} className="fall__caption" role="status">
          {ready || stills ? now.words : "Loading the city"}
        </p>
      </div>
      <div className="fall__actions">
        {stills ? (
          <Button variant="primary" onClick={() => (last ? onDone() : setBeat(beat + 1))}>
            {last ? "Go on" : "Next"}
          </Button>
        ) : (
          <Button icon={paused ? "run" : "pause"} onClick={() => setPaused(!paused)}>
            {paused ? "Play" : "Pause"}
          </Button>
        )}
        <Button onClick={onDone}>Skip the intro</Button>
      </div>
    </div>
  );
}
