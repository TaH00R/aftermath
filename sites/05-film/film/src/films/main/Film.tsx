// The Aftermath concept film. One rule, used three ways: a fixed amount is divided into shares, each
// container shows what it can use, and the rest spills. Water between terraces (equal shares), belief
// between seven explanations, water again (by need). Timing: timeline.json. Numbers: ../../story.ts.
import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame } from 'remotion';
import { GLView } from '../../../vendor/cinetic/kit/gl';
import { FACES, H, W } from '../../theme';
import { Beliefs, Lockup, Readouts, Seen, Tag, TopLine, WindowFrame, windowClip } from './overlay';
import { buildValley, drawValley } from './valley';

/** Hold the first frame until every face is loaded: a frame drawn in a fallback face would not match the next. */
const useFonts = (): void => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all(FACES.map((face) => document.fonts.load(face))).finally(() => continueRender(handle));
  }, [handle]);
};

const ground = 'radial-gradient(115% 90% at 50% 46%, #1B2726 0%, #121B1C 52%, #0C1213 100%)';

export const Film: React.FC = () => {
  const f = useCurrentFrame();
  useFonts();
  return (
    <AbsoluteFill style={{ background: ground }}>
      <WindowFrame f={f} fill />
      <AbsoluteFill style={windowClip(f)}>
        <GLView id="valley" build={buildValley} draw={drawValley} state={{ f }} width={W} height={H} ss={1.25} />
        <Readouts f={f} />
      </AbsoluteFill>
      <WindowFrame f={f} />
      <Seen f={f} />
      <Beliefs f={f} />
      <TopLine f={f} />
      <Lockup f={f} />
      <Tag />
    </AbsoluteFill>
  );
};
