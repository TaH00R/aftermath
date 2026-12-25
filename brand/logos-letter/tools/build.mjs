// Builds the finished logo sets: the hand-drawn mark plus the name as outlines of Space Grotesk.
// Run on the build machine:
//   cd brand/logos-letter/tools && pnpm install && node build.mjs
//   node build.mjs trials     writes out/trials.html, a sheet of wordmark options to compare by eye
// The marks come from the files that marks.json calls finalists. favicon.svg and NOTES.md are written by hand.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as ot from "opentype.js";

const opentype = ot.default ?? ot;
const dir = new URL("../", import.meta.url); // brand/logos-letter/
const read = (file) => readFileSync(new URL(file, dir), "utf8");
const write = (file, text) => {
  mkdirSync(new URL(file.replace(/[^/]+$/, ""), dir), { recursive: true });
  writeFileSync(new URL(file, dir), text);
};

// The wordmark, chosen from the trial sheet: lower case, so that the mark is the only capital A.
// cap is the cap height in the units of the mark (a mark is 51 to 56 high). tracking is in ems.
const WORD = { text: "aftermath", weight: 600, tracking: 0, cap: 26 };
const STACKED = { ...WORD, cap: 15 };
// Space between mark and name, side by side, set by eye for each mark: the sloped side of an A leaves more air than the wall of a block.
const GAP = { level: 9, counter: 14, fork: 14 };
const GAP_STACKED = 12; // between mark and name, one above the other
const PAD = 4; // empty edge inside every file
// The file name says where the file goes, not what colour it is. No suffix: the dark ground of the product.
const TONES = {
  "": { mark: "#A8D5BA", word: "#E0ECE7" }, // on a dark ground: recovery and text
  "-on-light": { mark: "#607C6B", word: "#101719" }, // on a light ground: moss and obsidian
  "-mono": { mark: "currentColor", word: "currentColor" }, // one colour: takes the colour of the text around it, black in an image
};

const fonts = {};
function font(weight) {
  if (!fonts[weight]) {
    const bytes = readFileSync(new URL(`tools/node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-${weight}-normal.woff`, dir));
    fonts[weight] = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  }
  return fonts[weight];
}

// The name as outlines, with the left edge of the ink at x and the baseline at y.
function word({ text, weight, tracking, cap }, x = 0, y = 0) {
  const f = font(weight);
  const size = (cap / f.charToGlyph("H").getMetrics().yMax) * f.unitsPerEm;
  const glyphs = f.stringToGlyphs(text);
  const lay = (start) => {
    const path = new opentype.Path();
    let pen = start;
    glyphs.forEach((glyph, i) => {
      path.extend(glyph.getPath(pen, y, size));
      const kern = glyphs[i + 1] ? f.getKerningValue(glyph, glyphs[i + 1]) : 0;
      pen += ((glyph.advanceWidth + kern) / f.unitsPerEm + tracking) * size;
    });
    return path;
  };
  const box = lay(0).getBoundingBox();
  return { d: lay(x - box.x1).toPathData(2), width: box.x2 - box.x1, up: y - box.y1 };
}

// The shapes of a hand-drawn mark, without the <svg> wrapper, the title and the description.
const shapes = (file) => read(file).replace(/<\/?svg[^>]*>|<title>.*?<\/title>|<desc>.*?<\/desc>/gs, "").replace(/\s*\n\s*/g, "");
const r = (n) => Math.round(n * 100) / 100;
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${r(w)}" height="${r(h)}" viewBox="0 0 ${r(w)} ${r(h)}">\n  <title>Aftermath</title>\n  ${body}\n</svg>\n`;

// One finalist in one tone: the mark alone, the name beside it, the name below it.
function set(mark, tone, wordStyle = WORD, stackedStyle = STACKED) {
  const [x1, y1, x2, y2] = mark.ink;
  const mw = x2 - x1;
  const mh = y2 - y1;
  const art = shapes(mark.file).replaceAll("currentColor", tone.mark);
  const placed = (x, y) => `<g fill="${tone.mark}" transform="translate(${r(x - x1)} ${r(y - y1)})">${art}</g>`;
  const name = (w) => `<path fill="${tone.word}" d="${w.d}"/>`;

  const gap = GAP[mark.id];
  assert(gap, `no GAP for ${mark.id}`);
  const beside = word(wordStyle, PAD + mw + gap, PAD + mh / 2 + wordStyle.cap / 2);
  const measure = word(stackedStyle);
  const width = Math.max(mw, measure.width);
  const below = word(stackedStyle, PAD + (width - measure.width) / 2, PAD + mh + GAP_STACKED + measure.up);
  return {
    mark: svg(64, 64, `<g fill="${tone.mark}">${art}</g>`),
    "lockup-horizontal": svg(PAD + mw + gap + beside.width + PAD, mh + 2 * PAD, `${placed(PAD, PAD)}\n  ${name(beside)}`),
    "lockup-stacked": svg(width + 2 * PAD, mh + GAP_STACKED + measure.up + 2 * PAD, `${placed(PAD + (width - mw) / 2, PAD)}\n  ${name(below)}`),
  };
}

const finalists = JSON.parse(read("marks.json")).filter((m) => m.finalist);
assert(finalists.length === 3, "marks.json must name three finalists");
// Self-check: the outline has the cap height that was asked for, so the font file and the scale are right.
assert(Math.abs(word({ ...WORD, text: "H" }).up - WORD.cap) < 0.01, "cap height of the outline is wrong");

if (process.argv[2] === "trials") {
  const options = [];
  for (const text of ["Aftermath", "aftermath", "AFTERMATH"])
    for (const weight of [500, 600, 700]) options.push({ text, weight, tracking: text === "AFTERMATH" ? 0.05 : 0, cap: text === "AFTERMATH" ? 21 : 25 });
  const cell = (style, tone, cls) => `<div class="${cls}">${set(finalists[0], TONES[tone], style, style)["lockup-horizontal"]}</div>`;
  // First the lockups as they are built now, large, to judge the spacing. Then the options for the name.
  const now = finalists.map((m) => Object.entries(set(m, TONES[""])).slice(1).map(([, text]) => `<div class="d big">${text}</div>`).join("")).join("\n");
  write(
    "tools/out/trials.html",
    `<!doctype html><meta charset="utf-8"><title>Wordmark trials</title><link rel="icon" href="data:,">
<style>body{margin:24px;background:#101719;color:#E0ECE7;font:13px sans-serif}figure{margin:0 0 10px;display:grid;grid-template-columns:1fr 1fr 220px;gap:8px;align-items:center}
div{padding:14px 20px}.d{background:#101719;border:1px solid #25322F}.l{background:#E0ECE7}svg{display:block;height:60px;width:auto}
section{display:grid;grid-template-columns:auto auto;gap:8px;justify-content:start;align-items:center;margin:0 0 24px}.big svg{height:180px}</style>
<section>${now}</section>
${options.map((o) => `<figure>${cell(o, "", "d")}${cell(o, "-on-light", "l")}<figcaption>${o.text} · ${o.weight} · tracking ${o.tracking} · cap ${o.cap}</figcaption></figure>`).join("\n")}`,
  );
  console.log(`Wrote tools/out/trials.html with ${options.length} options.`);
} else {
  let files = 0;
  for (const mark of finalists)
    for (const [suffix, tone] of Object.entries(TONES))
      for (const [name, text] of Object.entries(set(mark, tone))) {
        write(`${mark.id}/${name}${suffix}.svg`, text);
        files += 1;
      }
  console.log(`Wrote ${files} files for ${finalists.map((m) => m.id).join(", ")}.`);
}
