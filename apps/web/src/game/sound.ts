// Short sounds and a quiet wind, made here with the Web Audio API: no recordings, so nothing to license or download.
// Off until the player turns it on. Every sound only repeats what the screen already shows in words.
import { useControls } from "./controls.js";

type Cue = "press" | "accept" | "refuse" | "run" | "tick" | "met" | "missed" | "fall";
/** Notes of each cue: [pitch in Hz, start in seconds, length in seconds]. */
const CUES: Record<Cue, { wave: OscillatorType; level: number; notes: readonly (readonly [number, number, number])[] }> = {
  press: { wave: "triangle", level: 0.16, notes: [[520, 0, 0.05]] },
  accept: { wave: "triangle", level: 0.22, notes: [[523, 0, 0.09], [784, 0.07, 0.14]] },
  refuse: { wave: "sine", level: 0.26, notes: [[247, 0, 0.12], [196, 0.1, 0.18]] },
  run: { wave: "triangle", level: 0.22, notes: [[392, 0, 0.1], [523, 0.09, 0.1], [659, 0.18, 0.2]] },
  tick: { wave: "sine", level: 0.1, notes: [[660, 0, 0.05]] },
  met: { wave: "triangle", level: 0.26, notes: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.42]] },
  missed: { wave: "sine", level: 0.24, notes: [[440, 0, 0.18], [392, 0.16, 0.3]] },
  fall: { wave: "triangle", level: 0.5, notes: [[82, 0, 1.4], [61, 0.12, 2], [46, 0.3, 2.6]] },
};

let audio: AudioContext | null = null;
let wind: GainNode | null = null;
const context = (): AudioContext | null => {
  if (typeof AudioContext === "undefined") return null;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  return audio;
};

export function play(cue: Cue): void {
  const { sound, effects } = useControls.getState();
  if (!sound || effects === 0) return;
  const ctx = context();
  if (!ctx) return;
  const { wave, level, notes } = CUES[cue];
  for (const [pitch, start, length] of notes) {
    const [o, g] = [ctx.createOscillator(), ctx.createGain()];
    const t = ctx.currentTime + start;
    o.type = wave;
    o.frequency.value = pitch;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime((level * effects) / 100, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + length + 0.02);
  }
}

/** The wind over the valley: filtered noise at the ambience volume, and silence when sound is off. */
function breathe(): void {
  const { sound, ambience } = useControls.getState();
  if (!sound) return void audio?.suspend(); // the audio clock stops too, so a phone can let its sound hardware sleep
  const level = (ambience / 100) * 0.09;
  if (!wind) {
    if (level === 0) return;
    const ctx = context();
    if (!ctx) return;
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) data[i] = last = last * 0.98 + (Math.random() * 2 - 1) * 0.2;
    const [source, low, swell, depth] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createOscillator(), ctx.createGain()];
    source.buffer = noise;
    source.loop = true;
    low.type = "lowpass";
    low.frequency.value = 420;
    swell.frequency.value = 0.07;
    depth.gain.value = 160;
    swell.connect(depth).connect(low.frequency);
    wind = ctx.createGain();
    wind.gain.value = 0;
    source.connect(low).connect(wind).connect(ctx.destination);
    source.start();
    swell.start();
  }
  context(); // wakes the clock if sound was off
  wind.gain.setTargetAtTime(level, wind.context.currentTime, 0.4);
}

/** Start listening to the settings. A browser gives sound only after a press, so a kept "on" begins with the first one. */
export function startSound(): () => void {
  const stop = useControls.subscribe(breathe);
  const first = (e: Event): void => {
    breathe();
    if (e.target instanceof Element && e.target.closest("button")) play("press");
  };
  document.addEventListener("click", first);
  return () => {
    stop();
    document.removeEventListener("click", first);
  };
}
