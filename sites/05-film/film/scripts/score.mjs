// The film's sound, computed from nothing: no recording and no sample is read. Every value written to the
// file is the output of the arithmetic below, timed from the same timeline.json as the picture.
//
//   node scripts/score.mjs [out/score.wav]
//
// What is in it:
//   - a held chord under each act. The bass falls when the water is wasted (D, B, G), waits on an
//     unresolved chord while the seven explanations are weighed, and comes home to D for the second plan.
//   - one struck note for each terrace's water. Its pitch is the amount: HZ_PER_LITRE times the litres.
//     The three needs, 200, 300 and 500 litres, are therefore the 2nd, 3rd and 5th harmonics of one low
//     note, a major chord. Three equal shares are one note struck three times. The shares by need are the
//     chord again.
//   - filtered noise while water runs, and small high notes while the crop comes up.
// The ending is the chord alone, fading to silence.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const T = JSON.parse(readFileSync(new URL('../src/films/main/timeline.json', import.meta.url), 'utf8'));
const out = process.argv[2] ?? 'out/score.wav';

const SR = 48000;
const N = Math.round((T.duration / T.fps) * SR);
const at = (frame) => frame / T.fps;
const TAU = 2 * Math.PI;

// 200 litres sounds as D4. The film's other pitches are pure intervals above the same D.
const HZ_PER_LITRE = 293.665 / 200;
const D = (100 * HZ_PER_LITRE) / 2; // D2
const note = (ratio, octave = 0) => D * ratio * 2 ** octave;
const [E, FS, G, A, B] = [9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3];

// one seeded generator, so the file is the same on every run
let seed = 20260101;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const dry = [new Float64Array(N), new Float64Array(N)];
const send = [new Float64Array(N), new Float64Array(N)];
/** Equal-power pan, -1 left to 1 right. */
const put = (i, sample, pan, wet) => {
  if (i < 0 || i >= N) return;
  const l = sample * Math.cos(((pan + 1) * Math.PI) / 4);
  const r = sample * Math.sin(((pan + 1) * Math.PI) / 4);
  dry[0][i] += l;
  dry[1][i] += r;
  send[0][i] += l * wet;
  send[1][i] += r * wet;
};

/** A held note: three slightly detuned voices that swell and fade slowly, each breathing at its own rate. */
function hold(from, to, freq, gain, { attack = 1.3, release = 2.0 } = {}) {
  const t0 = at(from);
  const t1 = at(to);
  for (const cents of [-5, 0, 5]) {
    const f = freq * 2 ** (cents / 1200);
    const phase = random() * TAU;
    const rate = 0.06 + 0.08 * random();
    const breath = random() * TAU;
    const pan = cents / 9 + (random() - 0.5) * 0.3;
    for (let i = Math.max(0, Math.floor(t0 * SR)); i < Math.min(N, Math.ceil((t1 + release) * SR)); i++) {
      const t = i / SR;
      const env = smooth((t - t0) / attack) * (1 - smooth((t - t1) / release)) * (1 + 0.2 * Math.sin(TAU * rate * t + breath));
      const p = TAU * f * t + phase;
      put(i, (gain / 3) * env * (Math.sin(p) + 0.26 * Math.sin(2 * p + 1.3) + 0.08 * Math.sin(3 * p + 0.4)), pan, 0.5);
    }
  }
}

/** A struck note, like a small mallet on metal: the overtones die sooner than the note. */
function strike(frame, freq, gain, pan = 0, decay = 0.6) {
  const start = Math.floor(at(frame) * SR);
  const partials = [
    [1, 1, 1],
    [2, 0.3, 0.55],
    [3, 0.11, 0.35],
    [4.2, 0.05, 0.14],
  ];
  for (let i = 0; i < decay * 8 * SR; i++) {
    const t = i / SR;
    let s = 0;
    for (const [ratio, amp, life] of partials) s += amp * Math.exp(-t / (decay * life)) * Math.sin(TAU * freq * ratio * t);
    put(start + i, gain * (1 - Math.exp(-t / 0.004)) * s, pan, 0.9);
  }
}

/** Running water: noise through a band-pass filter whose centre wanders, louder and softer in small gulps. */
function water(from, to, gain, centre, { rise = 0.35, fall = 0.7 } = {}) {
  const t0 = at(from);
  const t1 = at(to);
  for (const side of [0, 1]) {
    let low = 0;
    let band = 0;
    let gulp = 0;
    let drift = 0;
    for (let i = Math.max(0, Math.floor(t0 * SR)); i < Math.min(N, Math.ceil((t1 + fall) * SR)); i++) {
      const t = i / SR;
      const env = smooth((t - t0) / rise) * (1 - smooth((t - t1) / fall));
      gulp += 0.0012 * (random() * 2 - 1 - gulp);
      drift += 0.00004 * (random() * 2 - 1 - drift);
      const f = 2 * Math.sin((Math.PI * centre * (1 + 9 * drift)) / SR);
      const high = random() * 2 - 1 - low - 1.1 * band;
      band += f * high;
      low += f * band;
      const sample = gain * env * (0.75 + 14 * gulp) * band;
      dry[side][i] += sample;
      send[side][i] += sample * 0.12;
    }
  }
}

/** The crop coming up: a scatter of very short high notes, thickest in the middle of the growth. */
function grow(from, to, count, gain) {
  const scale = [1, E, FS, A, B].flatMap((ratio) => [note(ratio, 4), note(ratio, 5)]);
  for (let k = 0; k < count; k++) {
    // the mean of two draws leans the scatter toward the middle of the span
    const frame = from + (to - from) * ((random() + random()) / 2);
    const start = Math.floor(at(frame) * SR);
    const freq = scale[Math.floor(random() * scale.length)];
    const pan = random() * 1.4 - 0.7;
    const level = gain * (0.5 + 0.5 * random());
    for (let i = 0; i < 0.5 * SR; i++) {
      const t = i / SR;
      put(start + i, level * (1 - Math.exp(-t / 0.002)) * Math.exp(-t / 0.07) * Math.sin(TAU * freq * t), pan, 0.8);
    }
  }
}

// ---------------------------------------------------------------- the score

const litres = (amount) => amount * HZ_PER_LITRE;
const NEED = [200, 300, 500];
const EQUAL = [333, 333, 334];
const PAN = [-0.45, -0.1, 0.4];
const end = T.duration;

// the chord: two notes held from the first frame to the lockup, and a bass that moves under them
hold(0, T.lockup + 40, note(A, 1), 0.05);
hold(0, T.lockup, note(E, 2), 0.04);
hold(0, T.why, note(1, 1), 0.06);
hold(0, T.runoffLabel, note(1, 0), 0.07, { attack: 0.5 });
hold(T.runoffLabel, T.shortLabel, note(B, 0), 0.07);
hold(T.shortLabel, T.why, note(G, 0), 0.07);
// the question: a chord that leans toward D and is not allowed to arrive
hold(T.why, T.byNeed, note(A, 0), 0.07);
hold(T.why, T.byNeed, note(E, 1), 0.05);
hold(T.why, T.byNeed, note(G, 1), 0.042);
hold(T.why, T.name + 20, note(1, 2), 0.04);
// home, and the third of the chord only when every terrace has what it needs
hold(T.byNeed, T.name + 24, note(1, 0), 0.075);
hold(T.byNeed, T.name + 24, note(1, 1), 0.06);
hold(T.noRunoffLabel, T.name + 24, note(FS, 1), 0.045, { attack: 0.9 });
hold(T.noRunoffLabel, T.name + 10, note(A, 2), 0.028, { attack: 0.9 });

// what each terrace needs, then what each one is given
[T.needA, T.needB, T.needC].forEach((frame, i) => strike(frame, litres(NEED[i]), 0.2, PAN[i]));
[T.gateA, T.gateB, T.gateC].forEach((frame, i) => strike(frame, litres(EQUAL[i]), 0.19, PAN[i]));
[T.rollA, T.rollB, T.rollC].forEach((frame, i) => strike(frame, litres(NEED[i]), 0.21, PAN[i]));

// the first plan: three streams, a spill that outlasts them, and a harvest that stops short
water(T.run1, T.run1 + T.deliver1 + T.travel, 0.085, 1700);
water(T.run1 + T.travel + 14, T.runoffLabel + 36, 0.06, 620, { rise: 0.6, fall: 1.1 });
grow(T.run1 + T.travel + 10, T.gauge1 + T.grow1 + 12, 34, 0.035);
strike(T.shortLabel, note(G, 1), 0.17, 0.3, 0.9);

// the question, the seven bars landing one after another, the line, the two observations, the step offered
strike(T.why, note(E, 2), 0.15, 0, 0.8);
[A, FS, E, 1, B / 2, A / 2, FS / 2].forEach((ratio, i) => strike(T.bars + 24 + i * 2, note(ratio, 3), 0.055, 0.25 + i * 0.07, 0.3));
strike(T.threshold + 3, note(A, 3), 0.05, 0.55, 1.1);
strike(T.seen1, note(1, 2), 0.15, -0.5, 0.7);
strike(T.seen2, note(E, 2), 0.15, -0.5, 0.7);
strike(T.next, note(E, 2), 0.11, 0.35, 0.5);
strike(T.next + 6, note(A, 2), 0.13, 0.35, 0.8);

// the second plan: the water goes back, runs again, and nothing spills
water(T.reset, T.rollA - 4, 0.04, 2300, { rise: 0.4, fall: 0.25 });
strike(T.byNeed, note(1, 1), 0.16, 0, 1.0);
water(T.run2, T.run2 + T.deliver2 + T.travel, 0.085, 1700);
grow(T.run2 + T.travel + 8, T.run2 + T.travel + T.deliver2 + T.grow2 + 10, 44, 0.04);
strike(T.noRunoffLabel, note(1, 3), 0.13, -0.2, 1.0);
strike(T.noRunoffLabel, note(A, 3), 0.1, 0.2, 1.0);

// the name: the chord of the three needs once more, low and slow
strike(T.name, note(1, 1), 0.16, 0, 1.4);
[1, A, FS * 2].forEach((ratio, i) => strike(T.name + i * 3, note(ratio, 2), 0.14, PAN[i], 1.3));

// ---------------------------------------------------------------- the room, and the file

/** A small plate of delay lines (Schroeder's arrangement): eight damped combs and four all-pass stages a side. */
function room(input, spread) {
  const scale = SR / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((length) => ({ line: new Float64Array(Math.round((length + spread) * scale)), i: 0, damp: 0 }));
  const passes = [556, 441, 341, 225].map((length) => ({ line: new Float64Array(Math.round((length + spread) * scale)), i: 0 }));
  const output = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    let sum = 0;
    for (const comb of combs) {
      const y = comb.line[comb.i];
      comb.damp = y * 0.72 + comb.damp * 0.28;
      comb.line[comb.i] = input[n] * 0.03 + comb.damp * 0.86;
      comb.i = (comb.i + 1) % comb.line.length;
      sum += y;
    }
    for (const pass of passes) {
      const y = pass.line[pass.i];
      pass.line[pass.i] = sum + y * 0.5;
      pass.i = (pass.i + 1) % pass.line.length;
      sum = y - sum;
    }
    output[n] = sum;
  }
  return output;
}

const wet = [room(send[0], 0), room(send[1], 23)];
const mix = [0, 1].map((side) => {
  const channel = new Float64Array(N);
  let previous = 0;
  let passed = 0;
  // the last frames are silence: the chord has gone before the picture ends
  const fadeFrom = at(T.name + 20);
  const fadeTo = at(end - 6);
  for (let i = 0; i < N; i++) {
    const x = dry[side][i] + 1.6 * wet[side][i];
    // a one-pole high-pass at 28 Hz takes out anything a speaker cannot play
    passed = 0.99634 * (passed + x - previous);
    previous = x;
    const t = i / SR;
    channel[i] = passed * smooth(t / 0.03) * (1 - smooth((t - fadeFrom) / (fadeTo - fadeFrom)));
  }
  return channel;
});

let peak = 0;
for (const channel of mix) for (const x of channel) peak = Math.max(peak, Math.abs(x));
if (!(peak > 0) || !Number.isFinite(peak)) throw new Error('the score is empty or not finite');
// leave 6 dB over the loudest sample; scripts/master.mjs sets the loudness of the delivered file
const gain = 0.5 / peak;
const tail = mix[0].slice(N - Math.round(0.15 * SR));
const tailRms = Math.sqrt(tail.reduce((sum, x) => sum + x * x, 0) / tail.length) * gain;
if (tailRms > 1e-4) throw new Error(`the score does not end in silence (last 0.15 s at ${(20 * Math.log10(tailRms)).toFixed(1)} dBFS)`);

const header = Buffer.alloc(44);
const bytes = N * 2 * 3;
header.write('RIFF', 0);
header.writeUInt32LE(36 + bytes, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(2, 22); // stereo
header.writeUInt32LE(SR, 24);
header.writeUInt32LE(SR * 2 * 3, 28);
header.writeUInt16LE(6, 32);
header.writeUInt16LE(24, 34);
header.write('data', 36);
header.writeUInt32LE(bytes, 40);
const data = Buffer.alloc(bytes);
for (let i = 0; i < N; i++) for (const side of [0, 1]) data.writeIntLE(Math.round(Math.max(-1, Math.min(1, mix[side][i] * gain)) * 8388607), (i * 2 + side) * 3, 3);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([header, data]));
console.log(`score: ${out}  ${(N / SR).toFixed(3)} s, 48 kHz stereo 24-bit, peak ${(20 * Math.log10(0.5)).toFixed(1)} dBFS, ${HZ_PER_LITRE.toFixed(4)} Hz a litre`);
