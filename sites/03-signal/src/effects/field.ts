// A band of ground and skyline set in signs, drawn once on a 2D canvas. It never moves.
// Own work, written for this site with the usual method for pictures in characters:
// a brightness for every cell, a ramp of signs from faint to dense, and a 4 x 4 ordered dither
// to step between neighbouring signs. The picture itself is value noise from a fixed seed.
import { SIGN_FACE, SIGNS } from "../signs.js";

const SEED = 1729;
const CELL = 11; // CSS pixels per sign
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// Faint to dense: ruins up to moss. The band stays quieter than any figure on the page.
const INK = ["#33443F", "#3D5049", "#485E54", "#546D60", "#607C6B"];

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + SEED) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth value noise in one dimension, 0 to 1. */
function noise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  return hash(i) + (hash(i + 1) - hash(i)) * f * f * (3 - 2 * f);
}

/** Rows of ground under column x. */
const surface = (x: number, rows: number): number => rows * (0.3 + 0.2 * noise(x * 0.05) + 0.08 * noise(x * 0.21 + 50));

/** Brightness of the cell at column x, row y (row 0 at the top), or -1 where there is only sky. */
function light(x: number, y: number, rows: number): number {
  const ground = surface(x, rows);
  const depth = y - (rows - ground); // rows below the surface
  if (depth >= 0) return Math.min(1, 0.18 + (depth / ground) * 0.9 + 0.2 * (noise(x * 0.4 + y * 1.7) - 0.5));
  // Above the ground: the blocks of a skyline, six columns apart, some of them missing.
  const block = Math.floor(x / 6);
  const wide = 2 + Math.floor(hash(block + 300) * 4);
  const tall = hash(block + 900) < 0.35 ? 0 : 1 + Math.floor(hash(block + 600) * rows * 0.34);
  const roof = rows - surface(block * 6 + wide / 2, rows) - tall;
  return x % 6 < wide && y >= roof ? 0.3 + 0.25 * hash(block * 7 + y) : -1;
}

export function signField(canvas: HTMLCanvasElement): void {
  function draw(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const c = canvas.getContext("2d");
    if (!c || width === 0 || height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    c.scale(dpr, dpr);
    c.font = `500 ${CELL}px ${SIGN_FACE}, ui-monospace, monospace`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const cols = Math.ceil(width / CELL);
    const rows = Math.ceil(height / CELL);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const l = light(x, y, rows);
        if (l < 0) continue;
        const level = l * (SIGNS.length - 1);
        const threshold = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
        const i = Math.min(SIGNS.length - 1, Math.floor(level) + (level - Math.floor(level) > threshold ? 1 : 0));
        c.fillStyle = INK[i] ?? "#607C6B";
        c.fillText(SIGNS[i] ?? "·", (x + 0.5) * CELL, (y + 0.5) * CELL);
      }
    }
  }
  // The width is the only thing that changes the picture, so that is all that is watched.
  let drawn = 0;
  const redraw = (): void => {
    drawn = canvas.clientWidth;
    draw();
  };
  new ResizeObserver(() => {
    if (canvas.clientWidth !== drawn) redraw();
  }).observe(canvas);
  // The first pass can run before the instrument face is ready, so the band is set again when it is.
  document.fonts.load(`500 ${CELL}px ${SIGN_FACE}`, SIGNS.join("")).then(redraw, () => undefined);
}
