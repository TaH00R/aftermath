// Prints the kit's pace measure for every half second of a rendered file, so a slow stretch can be found and fixed.
// Same measure as vendor/cinetic/scripts/frames.mjs check: mean absolute difference between 192 px samples 0.5 s apart.
import { spawnSync } from 'node:child_process';

const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/pace.mjs out/preview.mp4');
const W = 192, H = 108, FPS = 4;
const { stdout: buf } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${FPS},scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 });
const size = W * H * 3, n = Math.floor(buf.length / size), step = FPS / 2;
const rows = [];
for (let f = 0; f + step < n; f += step) {
  let d = 0;
  for (let i = 0; i < size; i++) d += Math.abs(buf[f * size + i] - buf[(f + step) * size + i]);
  rows.push(`${(f / FPS).toFixed(1).padStart(5)} s  ${(d / (size * 255)).toFixed(4)} ${d / (size * 255) < 0.012 ? 'slow' : ''}`);
}
console.log(rows.join('\n'));
