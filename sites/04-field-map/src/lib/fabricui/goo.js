// From Fabric Kit (https://fabrickit.org), MIT License, Copyright (c) 2026 Aditya Sur. See ./LICENSE.
// Changed for Aftermath: reduced() reads ./reduce (system setting or the page's switch).
import { reduce } from "./reduce";

export const GooKit = {
  spring(s, target, w, z, dt) {
    const n = Math.ceil(dt / 0.004), h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v += (-w * w * (s.x - target) - 2 * z * w * s.v) * h;
      s.x += s.v * h;
    }
  },
  still(s, target) { return Math.abs(s.x - target) < 0.01 && Math.abs(s.v) < 0.01; },
  reduced() { return typeof window !== "undefined" && reduce.matches; },

  // a requestAnimationFrame loop that runs while step(dt) returns true
  loop(owner, step) {
    owner.kick = () => {
      if (owner.raf) return;
      owner.last = performance.now();
      const tick = now => {
        const dt = Math.min(1 / 30, Math.max(0, (now - owner.last) / 1000));
        owner.last = now;
        owner.raf = step(dt) ? requestAnimationFrame(tick) : 0;
      };
      owner.raf = requestAnimationFrame(tick);
    };
    owner.stop = () => { cancelAnimationFrame(owner.raf); owner.raf = 0; };
  },

  // arrows, Page Up/Down, Home/End → a new value (or undefined)
  key(e, value, min, max, step) {
    const big = Math.max(step, (max - min) / 10);
    const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big }[e.key];
    if (d !== undefined) return value + (e.shiftKey && Math.abs(d) === step ? d * 10 : d);
    if (e.key === "Home") return min;
    if (e.key === "End") return max;
  },
};

const FILTERS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" data-fabric-goo>
  <filter id="fabric-goo" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" result="blur" />
    <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
  </filter>
  <filter id="fabric-goo-sm" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="blur" />
    <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" />
  </filter>
</svg>`;

export function ensureGooFilters() {
  if (typeof document === "undefined" || document.getElementById("fabric-goo")) return;
  document.body.insertAdjacentHTML("afterbegin", FILTERS);
}
