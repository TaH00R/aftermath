// The film's type: one line at the top, readouts pinned to the model, the seven explanations, the name.
// Every string and number comes from story.ts.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import type * as THREE from 'three';
import { glPoint } from '../../../vendor/cinetic/kit/gl';
import { accel, at, ease, live, mix, settle } from '../../../vendor/cinetic/kit/motion';
import { diagnosis, equal, explanations, limits, lines, n, observations, pct, runoffLine, T, threshold } from '../../story';
import { color, font, H, W } from '../../theme';
import { allocation, sim } from './sim';
import { ANCHOR, camera, WINDOW, windowed } from './valley';

type Style = React.CSSProperties;

/** A line that rises out of its own mask and leaves the same way, faster. No fade, no blur. */
const Rise: React.FC<{ f: number; from: number; to?: number; dur?: number; style?: Style; children: React.ReactNode }> = ({ f, from, to, dur = 16, style, children }) => {
  if (f < from || (to !== undefined && f > to)) return null;
  const y = mix(at(f, from, dur, ease.out), 108, 0) - (to === undefined ? 0 : accel(f, to - 7, 7, 1.5) * 130);
  return (
    <div style={{ overflow: 'hidden', paddingBottom: '0.2em', marginBottom: '-0.2em', ...style }}>
      <div style={{ transform: `translateY(${y}%)` }}>{children}</div>
    </div>
  );
};

/** A held block of type keeps a slow drift and push, so a hold is never a frozen frame. */
const idle = (f: number, seed: number, start = 0): string => live(f, { drift: 3.5, push: 0.004, roll: 0.04, seed, start }).transform;

const display: Style = { fontFamily: font.display, fontWeight: 600, letterSpacing: '-0.02em', color: color.text };
const body: Style = { fontFamily: font.body, fontWeight: 500, color: color.text };
const mono: Style = { fontFamily: font.mono, fontWeight: 500, color: color.text, fontVariantNumeric: 'tabular-nums' };

// ---------------------------------------------------------------- the line at the top

// each line leaves on the frame before the next one starts, so the exit hands straight on to the entrance
const TOP: [from: number, to: number, text: string][] = [
  [T.line1 - 8, T.equal - 1, lines.setup],
  [T.equal, T.why - 1, lines.equal],
  [T.why, T.reason - 1, lines.why],
  [T.reason, T.byNeed - 1, lines.reason],
  [T.byNeed, T.lockup - 2, lines.byNeed],
];

export const TopLine: React.FC<{ f: number }> = ({ f }) => (
  <>
    {TOP.map(([from, to, text]) => (
      <div key={from} style={{ position: 'absolute', left: 0, width: W, top: 88, transform: idle(f, 3, from), transformOrigin: '50% 50%', willChange: 'transform' }}>
        <Rise f={f} from={from} to={to} style={{ textAlign: 'center', fontSize: 58, lineHeight: 1.12, ...display }}>
          {text}
        </Rise>
      </div>
    ))}
  </>
);

// ---------------------------------------------------------------- readouts pinned to the model

// Placed by a transform, not by left and top, so a label follows the camera at sub-pixel positions. The hundredth of a
// degree stops the browser snapping the block to whole pixels, which showed as the whole label jumping on single frames.
const Pin: React.FC<{ p: { x: number; y: number }; ax?: number; ay?: number; style?: Style; children: React.ReactNode }> = ({ p, ax = 0.5, ay = 0, style, children }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, transform: `translate3d(${p.x}px, ${p.y}px, 0) rotate(0.02deg) translate(${-ax * 100}%, ${-ay * 100}%)`, whiteSpace: 'nowrap', ...style }}>{children}</div>
);

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
const NEEDS = [T.needA, T.needB, T.needC];
const GATES = [T.gateA, T.gateB, T.gateC];
// The readouts leave while the seven explanations are weighed, and come back for the second plan. In between, the
// window shows only what the model saw: the litres at the gates, then the labels under the terraces.
const pinned = (f: number): number => (f < T.reset ? 1 - at(f, T.why - 6, 8, ease.linear) : at(f, T.reset, 10, ease.linear) * (1 - at(f, T.lockup - 6, 8, ease.linear)));
const shown = (f: number, from: number, to: number): number => Math.max(pinned(f), at(f, from, 8, ease.linear) * (1 - at(f, to, 6, ease.linear)));

export const Readouts: React.FC<{ f: number }> = ({ f }) => {
  const opacity = pinned(f);
  const atGates = shown(f, T.seen1 - 2, T.seen2 - 8);
  const atBeds = shown(f, T.seen2 - 2, T.next - 6);
  if (Math.max(opacity, atGates, atBeds) <= 0) return null;
  const cam: THREE.Camera = camera(f);
  const px = (p: [number, number, number]) => glPoint(cam, p, W, H);
  // the three terrace labels share one baseline, under the lowest corner of the plinth
  const under = Math.max(...ANCHOR.terraces.map((p) => px(p).y)) + 10;
  const now = sim(f);
  const second = f >= T.reset;
  return (
    <AbsoluteFill>
      <Pin p={px(ANCHOR.reservoir)} ax={0} ay={0.5} style={{ opacity }}>
        <Rise f={f} from={T.line1 + 6} style={{ fontSize: 26, ...body, color: color.soft }}>
          Reservoir
        </Rise>
        <Rise f={f} from={T.line1 + 10} style={{ fontSize: 42, lineHeight: 1.15, ...mono }}>
          {n(Math.round(now.level))} L
        </Rise>
      </Pin>

      {limits.fields.map((field, i) => (
        <React.Fragment key={field.id}>
          <Pin p={px(ANCHOR.gates[i]!)} ay={1} style={{ opacity: atGates }}>
            <Rise f={f} from={second ? T.reset : GATES[i]!} style={{ fontSize: 34, lineHeight: 1.15, ...mono }}>
              {n(allocation(f, i))} L
            </Rise>
          </Pin>
          <Pin p={{ x: px(ANCHOR.terraces[i]!).x, y: under }} style={{ textAlign: 'center', opacity: atBeds }}>
            <Rise f={f} from={second ? T.reset : NEEDS[i]!} style={{ fontSize: 30, lineHeight: 1.2, ...body, fontWeight: 600 }}>
              <span style={{ ...mono, fontSize: 24, color: color.soft, marginRight: 10 }}>{field.id}</span>
              {capital(field.crop)}
            </Rise>
            <Rise f={f} from={(second ? T.reset : NEEDS[i]!) + 4} style={{ fontSize: 26, lineHeight: 1.3, ...body, color: color.soft }}>
              needs <span style={{ ...mono }}>{n(field.waterDemand)} L</span>
            </Rise>
            {field.nutrientBase < field.nutrientNeed && (
              <Rise f={f} from={second ? T.reset + 8 : T.compost} style={{ fontSize: 26, lineHeight: 1.3, ...body, color: color.soft }}>
                compost: <span style={{ ...mono }}>{n(limits.compost)}</span> units
              </Rise>
            )}
            {equal.result.fields[i]?.limiting === 'water' && (
              <Rise f={f} from={T.shortLabel} to={T.why} style={{ fontSize: 30, lineHeight: 1.35, ...body, fontWeight: 600, color: color.critical }}>
                {lines.short}
              </Rise>
            )}
          </Pin>
        </React.Fragment>
      ))}

      <Pin p={px(ANCHOR.gutter)} ax={1} ay={0.5} style={{ fontSize: 30, ...body, fontWeight: 600, opacity }}>
        <Rise f={f} from={T.runoffLabel} to={T.why} style={{ color: color.warning }}>
          {runoffLine(Math.round(now.runoff))}
        </Rise>
        <Rise f={f} from={T.noRunoffLabel} style={{ color: color.recovery }}>
          {lines.noRunoff}
        </Rise>
      </Pin>

      {[
        { from: T.gauge1, to: T.why, show: !second },
        { from: T.gauge2, to: undefined, show: second },
      ].map(
        ({ from, to, show }) =>
          show && (
            <Pin key={from} p={px(ANCHOR.store)} ax={0} ay={0.5} style={{ opacity }}>
              <Rise f={f} from={from} to={to} style={{ fontSize: 42, lineHeight: 1.15, ...mono }}>
                {n(Math.round(now.harvest))} kg
              </Rise>
              <Rise f={f} from={from + 4} to={to} style={{ fontSize: 26, lineHeight: 1.3, ...body, color: color.soft }}>
                <span style={{ ...mono, color: color.soft }}>{n(limits.target)} kg</span> needed
              </Rise>
            </Pin>
          ),
      )}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- the seven explanations

const PANEL = { x: 930, y: 262, label: 350, track: 360, pitch: 66, bar: 24 };
const TRACK_X = PANEL.x + PANEL.label + 20;
const share = (f: number, p: number[]): number => (p[0] ?? 0) + ((p[1] ?? 0) - (p[0] ?? 0)) * settle(f, T.seen1 + 6, 7) + ((p[2] ?? 0) - (p[1] ?? 0)) * settle(f, T.seen2 + 6, 7);

export const Beliefs: React.FC<{ f: number }> = ({ f }) => {
  if (f < T.bars || f > T.byNeed + 12) return null;
  const leave = accel(f, T.byNeed - 2, 12, 1.35);
  const rowsBottom = PANEL.y + PANEL.pitch * explanations.length;
  let before = 0;
  return (
    <AbsoluteFill style={{ transform: `translateX(${leave * 1100}px) ${idle(f, 11, T.bars)}`, transformOrigin: '70% 50%', willChange: 'transform' }}>
      {explanations.map((e, i) => {
        // one bar of 100% first: its seven parts then drop into seven rows
        const start = before;
        before += e.p[0] ?? 0;
        const drawn = at(f, T.bars, 14, ease.out);
        const drop = at(f, T.bars + 10 + i * 2, 22, ease.inOut);
        const landed = T.bars + 24 + i * 2;
        const y = PANEL.y + PANEL.pitch * i * drop;
        const width = drop < 1 ? Math.max(0, Math.min((e.p[0] ?? 0) * PANEL.track - 3, drawn * PANEL.track - start * PANEL.track)) : share(f, e.p) * PANEL.track;
        return (
          <React.Fragment key={e.id}>
            <div style={{ position: 'absolute', left: TRACK_X, top: PANEL.y + PANEL.pitch * i + (PANEL.pitch - PANEL.bar) / 2, width: PANEL.track, height: PANEL.bar, background: color.ruins, opacity: at(f, landed, 10, ease.linear) }} />
            <div style={{ position: 'absolute', left: TRACK_X + start * PANEL.track * (1 - drop), top: y + (PANEL.pitch - PANEL.bar) / 2, width, height: PANEL.bar, background: color.scientific }} />
            <Rise f={f} from={landed} style={{ position: 'absolute', left: PANEL.x, top: PANEL.y + PANEL.pitch * i, width: PANEL.label, height: PANEL.pitch, fontSize: 30, lineHeight: `${PANEL.pitch}px`, ...body }}>
              {e.label}
            </Rise>
            <Rise f={f} from={landed + 3} style={{ position: 'absolute', left: TRACK_X + PANEL.track + 18, top: PANEL.y + PANEL.pitch * i, width: 90, height: PANEL.pitch, textAlign: 'right', fontSize: 30, lineHeight: `${PANEL.pitch}px`, ...mono }}>
              {pct(share(f, e.p))}
            </Rise>
          </React.Fragment>
        );
      })}

      {/* the line a single explanation has to reach before the model names it */}
      {f >= T.threshold && (
        <>
          <div style={{ position: 'absolute', left: TRACK_X + threshold * PANEL.track - 1.5, top: PANEL.y - 10, width: 3, height: (rowsBottom - PANEL.y + 20) * at(f, T.threshold, 18, ease.out), background: color.text }} />
          <Rise f={f} from={T.threshold + 4} style={{ position: 'absolute', left: TRACK_X + threshold * PANEL.track - 60, top: PANEL.y - 52, width: 120, textAlign: 'center', fontSize: 26, ...mono }}>
            {pct(threshold)}
          </Rise>
        </>
      )}

      {diagnosis.recommended && (
        <div style={{ position: 'absolute', left: PANEL.x, top: rowsBottom + 34 }}>
          <Rise f={f} from={T.next} style={{ fontSize: 26, lineHeight: 1.3, ...body, color: color.soft }}>
            Next step
          </Rise>
          <Rise f={f} from={T.next + 4} style={{ fontSize: 34, lineHeight: 1.25, ...body, fontWeight: 600 }}>
            {diagnosis.recommended.title}
          </Rise>
        </div>
      )}
    </AbsoluteFill>
  );
};

/** The window the valley is seen through while the explanations are weighed: its clip, and its frame. */
const INSET = [WINDOW.y, W - WINDOW.x - WINDOW.w, H - WINDOW.y - WINDOW.h, WINDOW.x];
export const windowClip = (f: number): Style => {
  const k = windowed(f);
  return k < 0.001 ? {} : { clipPath: `inset(${INSET.map((edge) => `${(edge * k).toFixed(2)}px`).join(' ')} round ${(18 * k).toFixed(2)}px)` };
};
export const WindowFrame: React.FC<{ f: number; fill?: boolean }> = ({ f, fill }) => {
  const k = windowed(f);
  if (k < 0.001) return null;
  const [top = 0, right = 0, bottom = 0, left = 0] = INSET.map((edge) => edge * k);
  const look: Style = fill ? { background: color.ruins, opacity: 0.34 * k } : { border: `2px solid ${color.moss}`, opacity: k };
  return <div style={{ position: 'absolute', left, top, width: W - left - right, height: H - top - bottom, borderRadius: 18 * k, boxSizing: 'border-box', ...look }} />;
};

/** What the model saw in the run, set under the window it is shown in. */
export const Seen: React.FC<{ f: number }> = ({ f }) => {
  if (f < T.seen1 || f > T.byNeed + 6) return null;
  return (
    <div style={{ position: 'absolute', left: WINDOW.x + 4, top: WINDOW.y + WINDOW.h + 26, transform: `translateX(${-accel(f, T.byNeed - 6, 12, 1.35) * 900}px) ${idle(f, 23, T.seen1)}`, willChange: 'transform' }}>
      {observations.map((seen, i) => (
        <Rise key={seen.answer} f={f} from={[T.seen1, T.seen2][i] ?? T.seen2} style={{ fontSize: 30, lineHeight: 1.5, ...body }}>
          <span style={{ ...mono, fontSize: 24, color: color.soft, marginRight: 16 }}>Seen</span>
          {seen.answer}
        </Rise>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------- the status line, then the name

const [working, ...rest] = lines.status.split(/(?<=today\.)\s/);

export const Lockup: React.FC<{ f: number }> = ({ f }) => {
  if (f < T.status) return null;
  const line: Style = { position: 'absolute', left: 0, width: W, textAlign: 'center' };
  // the status line is read first, in the middle; it steps down when the name arrives over it
  const down = settle(f, T.name - 4, 5);
  return (
    <AbsoluteFill style={{ transform: live(f, { drift: 2, push: 0.007, roll: 0.03, seed: 31, start: T.status }).transform, willChange: 'transform' }}>
      <Rise f={f} from={T.name} dur={24} style={{ ...line, top: 560, fontSize: 168, lineHeight: 1.04, ...display, letterSpacing: '-0.035em' }}>
        {lines.name}
      </Rise>
      {[working, rest.join(' ')].map((text, i) => (
        <Rise key={i} f={f} from={T.status + i * 6} dur={20} style={{ ...line, top: 610 + i * 54, transform: `translateY(${mix(down, 0, 162)}px)`, fontSize: 38, lineHeight: 1.3, ...body }}>
          {text}
        </Rise>
      ))}
    </AbsoluteFill>
  );
};

/** Said on every frame, so a still taken from the film cannot pass for the product. */
export const Tag: React.FC = () => <div style={{ position: 'absolute', left: 76, top: 40, fontSize: 22, ...mono, fontWeight: 400, color: color.soft }}>{lines.concept}</div>;
