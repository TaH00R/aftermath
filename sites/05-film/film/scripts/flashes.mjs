// Counts flashes in a rendered file, so "no flashing" is a measurement and not a claim.
//
//   node scripts/flashes.mjs public/film/aftermath-1080.mp4
//
// A flash here is WCAG's general flash: a pair of opposing changes in relative luminance of 10% or more.
// The picture is cut into a 64 x 36 grid. For each cell the script counts those pairs in every one-second
// window, and reports the worst cell and the largest share of the picture that flashed more than three
// times in one second. It exits with an error if any cell did.
import { spawnSync } from 'node:child_process';

const W = 64;
const H = 36;

export function flashes(file) {
  const fps = (() => {
    const text = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim();
    const [a, b = 1] = text.split('/').map(Number);
    return Math.round(a / b);
  })();
  const { stdout: buf } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 30 });
  const cells = W * H;
  const frames = Math.floor(buf.length / cells);
  if (!(fps > 0) || frames < 2) throw new Error(`cannot read ${file}`);

  const luminance = (v) => (v / 255) ** 2.2;
  // per cell: the frames on which its luminance turned by 10% or more against the direction it last moved in
  let worst = 0;
  let largestStep = 0;
  const over = new Uint16Array(frames);
  for (let c = 0; c < cells; c++) {
    let ref = luminance(buf[c]);
    let last = 0;
    const turns = [];
    for (let f = 1; f < frames; f++) {
      const l = luminance(buf[f * cells + c]);
      largestStep = Math.max(largestStep, Math.abs(l - luminance(buf[(f - 1) * cells + c])));
      const move = l - ref;
      if (Math.abs(move) >= 0.1 && Math.min(l, ref) < 0.8) {
        const direction = Math.sign(move);
        if (direction !== last) turns.push(f);
        last = direction;
        ref = l;
      } else if (last !== 0 && Math.sign(move) === last) ref = l; // still moving the same way: follow it
    }
    // two opposing changes make one flash
    for (let i = 0; i < turns.length; i++) {
      let n = 1;
      while (i + n < turns.length && turns[i + n] - turns[i] < fps) n++;
      const count = Math.floor(n / 2);
      worst = Math.max(worst, count);
      if (count > 3) over[turns[i]]++;
    }
  }
  return { fps, frames, worstFlashesInOneSecond: worst, largestShareOver3: Math.max(...over) / cells, largestFrameToFrameStep: Number(largestStep.toFixed(3)) };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const result = flashes(process.argv[2]);
  console.log(`flashes: ${JSON.stringify(result)}`);
  if (result.worstFlashesInOneSecond > 3) {
    console.error('flashes: a part of the picture flashes more than three times in one second');
    process.exit(1);
  }
}
