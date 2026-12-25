// Makes the files the page ships: public/film/aftermath-1080.mp4 and public/film/poster.jpg.
// (public/film/captions.vtt is written by the page's test, from the same story.ts.)
//
//   node scripts/master.mjs          render the picture, compute the sound, encode, check
//   node scripts/master.mjs --keep   reuse out/master/picture.mp4 when only the sound or the encode changed
//
// The render needs the same environment as every other frames.mjs call (CINETIC_BROWSER, CINETIC_GL,
// CINETIC_CONCURRENCY): see ../README.md.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { flashes } from './flashes.mjs';

const T = JSON.parse(readFileSync(new URL('../src/films/main/timeline.json', import.meta.url), 'utf8'));
const OUT = 'out/master';
const SHIP = '../public/film';
const FRAMES = 'vendor/cinetic/scripts/frames.mjs';
const POSTER_FRAME = T.needC + 36; // the whole valley, the reservoir full, every need written under its terrace
const TARGET_LUFS = -18;
const CEILING_DBTP = -1.5;
const LIMIT_BYTES = 12_000_000;

const run = (cmd, args) => {
  if (spawnSync(cmd, args, { stdio: 'inherit' }).status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed`);
};
const read = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26 });
  return `${r.stdout}${r.stderr}`;
};
/** Integrated loudness and true peak of a file's sound, as ffmpeg's EBU R128 meter reads them. */
const loudness = (file) => {
  const text = read('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const summary = text.slice(text.lastIndexOf('Summary:'));
  return { lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]), truePeak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]) };
};
/** The order of the file's top-level boxes: `moov` before `mdat` means a browser can start playing before the download ends. */
const boxes = (file) => {
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(16);
  const order = [];
  for (let at = 0, size = statSync(file).size; at < size && order.length < 8; ) {
    readSync(fd, head, 0, 16, at);
    const length = head.readUInt32BE(0) === 1 ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0);
    order.push(head.toString('latin1', 4, 8));
    if (length < 8) break;
    at += length;
  }
  return order;
};

mkdirSync(OUT, { recursive: true });
mkdirSync(SHIP, { recursive: true });

if (!(process.argv.includes('--keep') && existsSync(`${OUT}/picture.mp4`))) run('node', [FRAMES, 'render', '--final', '--muted', '--out', `${OUT}/picture.mp4`]);
run('node', ['scripts/score.mjs', `${OUT}/score.wav`]);

// One fixed gain: up to the target loudness, or less if that would push the true peak over the ceiling.
const source = loudness(`${OUT}/score.wav`);
const gain = Math.min(TARGET_LUFS - source.lufs, CEILING_DBTP - source.truePeak);
if (!Number.isFinite(gain)) throw new Error('could not measure the score');

const film = `${OUT}/aftermath-1080.mp4`;
let crf = 17;
do {
  crf += 1;
  run('ffmpeg', [
    '-v', 'error', '-y', '-i', `${OUT}/picture.mp4`, '-i', `${OUT}/score.wav`, '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-x264-params', 'aq-mode=3:keyint=60',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-af', `volume=${gain.toFixed(2)}dB`,
    '-movflags', '+faststart', film,
  ]);
} while (statSync(film).size > LIMIT_BYTES && crf < 28);

run('node', [FRAMES, 'still', '--frame', String(POSTER_FRAME), '--full', '--out', `${OUT}/poster.png`]);
run('ffmpeg', ['-v', 'error', '-y', '-i', `${OUT}/poster.png`, '-q:v', '3', '-pix_fmt', 'yuvj420p', `${OUT}/poster.jpg`]);

// ---------------------------------------------------------------- what was made, measured from the file itself
const probe = JSON.parse(read('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', film]));
const video = probe.streams.find((s) => s.codec_type === 'video');
const audio = probe.streams.find((s) => s.codec_type === 'audio');
const facts = {
  file: 'public/film/aftermath-1080.mp4',
  bytes: statSync(film).size,
  durationSeconds: Number(probe.format.duration),
  frames: Number(video.nb_frames),
  video: { codec: video.codec_name, profile: video.profile, width: video.width, height: video.height, pixelFormat: video.pix_fmt, frameRate: video.avg_frame_rate, colour: `${video.color_primaries}/${video.color_transfer}/${video.color_space}`, crf, bitsPerSecond: Number(video.bit_rate) },
  audio: { codec: audio.codec_name, profile: audio.profile, sampleRate: Number(audio.sample_rate), channels: audio.channels, bitsPerSecond: Number(audio.bit_rate), gainAppliedDb: Number(gain.toFixed(2)), ...loudness(film) },
  boxes: boxes(film),
  flashes: flashes(film),
  poster: { file: 'public/film/poster.jpg', frame: POSTER_FRAME, bytes: statSync(`${OUT}/poster.jpg`).size },
};
writeFileSync(`${OUT}/facts.json`, `${JSON.stringify(facts, null, 2)}\n`);
console.log(JSON.stringify(facts, null, 2));

const problems = [
  facts.bytes > LIMIT_BYTES && `the file is ${facts.bytes} bytes, over ${LIMIT_BYTES}`,
  (facts.video.codec !== 'h264' || facts.video.pixelFormat !== 'yuv420p') && 'the picture is not H.264 in yuv420p',
  facts.audio.codec !== 'aac' && 'the sound is not AAC',
  Math.abs(facts.durationSeconds - T.duration / T.fps) > 0.1 && `the file runs ${facts.durationSeconds} s, the timeline ${T.duration / T.fps} s`,
  facts.boxes.indexOf('moov') > facts.boxes.indexOf('mdat') && 'moov comes after mdat: not a fast-start file',
  facts.audio.truePeak > CEILING_DBTP + 0.5 && `true peak ${facts.audio.truePeak} dBTP is over the ceiling`,
  facts.flashes.worstFlashesInOneSecond > 3 && 'a part of the picture flashes more than three times in one second',
].filter(Boolean);
if (problems.length) throw new Error(problems.join('; '));

copyFileSync(film, `${SHIP}/aftermath-1080.mp4`);
copyFileSync(`${OUT}/poster.jpg`, `${SHIP}/poster.jpg`);
console.log(`master: wrote ${SHIP}/aftermath-1080.mp4 and ${SHIP}/poster.jpg`);
