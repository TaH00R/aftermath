import { initialWorldState, type World } from "../contracts.js";

/**
 * Contract-conformant stand-in for the 3D world, for harness pages that need a World
 * before the real one exists. Draws the state as labelled bars on a 2D canvas.
 */
export function createStubWorld(canvas: HTMLCanvasElement): World {
  const state = initialWorldState();
  const ctx = canvas.getContext("2d");
  let queued = false;
  let running = false;
  const draw = () => {
    queued = false;
    if (!ctx || !running) return;
    const w = (canvas.width = canvas.clientWidth);
    const h = (canvas.height = canvas.clientHeight);
    ctx.fillStyle = "#101719";
    ctx.fillRect(0, 0, w, h);
    const rows: [string, number, number][] = [
      ["chapter", state.chapter, 6],
      ["recovery", state.recovery, 1],
      ...Object.entries(state.focus).map(([k, v]) => [`focus.${k}`, v, 1] as [string, number, number]),
      ["pointer.x", (state.pointer.x + 1) / 2, 1],
      ["pointer.y", (state.pointer.y + 1) / 2, 1],
    ];
    ctx.font = "14px monospace";
    rows.forEach(([label, value, max], i) => {
      const y = 40 + i * 34;
      ctx.fillStyle = "#25322F";
      ctx.fillRect(w - 360, y, 320, 18);
      ctx.fillStyle = "#A8D5BA";
      ctx.fillRect(w - 360, y, 320 * Math.min(1, Math.max(0, value / max)), 18);
      ctx.fillStyle = "#E0ECE7";
      ctx.fillText(`${label} ${value.toFixed(3)}`, w - 360, y - 5);
    });
  };
  return {
    state,
    invalidate() {
      if (!queued) {
        queued = true;
        requestAnimationFrame(draw);
      }
    },
    start() {
      running = true;
      this.invalidate();
    },
    stop() {
      running = false;
    },
    resize() {
      this.invalidate();
    },
    dispose() {
      running = false;
    },
  };
}
