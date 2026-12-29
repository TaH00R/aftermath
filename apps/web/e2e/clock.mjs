// The virtual clock. Timers, animation frames, performance.now and Date.now all follow it.
export const CLOCK = () => {
  let now = 0;
  let seq = 0;
  const start = Date.now();
  const timers = new Map();
  let frames = [];
  performance.now = () => now;
  Date.now = () => start + now;
  window.requestAnimationFrame = (cb) => (frames.push([++seq, cb]), seq);
  window.cancelAnimationFrame = (id) => void (frames = frames.filter(([i]) => i !== id));
  window.setTimeout = (fn, ms = 0, ...args) => (typeof fn === "function" && timers.set(++seq, { at: now + Math.max(0, ms), fn, args }), seq);
  window.setInterval = (fn, ms = 0, ...args) => (timers.set(++seq, { at: now + Math.max(1, ms), fn, args, every: Math.max(1, ms) }), seq);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.__advance = (ms) => {
    const end = now + ms;
    for (;;) {
      let next = null;
      for (const entry of timers) if (entry[1].at <= end && (!next || entry[1].at < next[1].at)) next = entry;
      if (!next) break;
      const [id, t] = next;
      now = Math.max(now, t.at);
      if (t.every) t.at += t.every;
      else timers.delete(id);
      try {
        t.fn(...t.args);
      } catch (e) {
        console.error(e);
      }
    }
    now = end;
    const run = frames;
    frames = [];
    for (const [, cb] of run) cb(now);
  };
};
