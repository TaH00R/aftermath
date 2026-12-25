// Outlines the Aftermath wordmark from Space Grotesk and assembles the finished logo sets.
// Runs on the build machine only:
//   cd brand/logo/tools && pnpm install && node build.mjs
// Inputs: the hand-written marks in ../explorations and the hand-tuned numbers in this file.
// Outputs: ../wordmark/*, ../finalists/<slug>/{mark,lockup-*}-*.svg, ../vendor/inter/*.
// favicon.svg and notes.md in each finalist folder are written by hand and never touched here.
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const fontsource = (family, file) => join(here, "node_modules/@fontsource", family, file);
const out = (path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const r2 = (n) => Math.round(n * 100) / 100;

const C = { obsidian: "#101719", ruins: "#25322F", moss: "#607C6B", recovery: "#A8D5BA", text: "#E0ECE7" };

// ---------------------------------------------------------------- wordmark
// Spacing is in font units (1000 per em). `tracking` is added after every letter, `pairs` after one
// letter pair, both on top of the font's own kerning. The numbers were set by eye from screenshots
// of the gallery; "default" keeps the font's own spacing so the gallery can show the difference.
const WORDMARKS = [
  { id: "title-500", text: "Aftermath", weight: 500, tracking: 0, pairs: { Af: -10, ft: 18, rm: -14, at: 4 } },
  { id: "lower-500", text: "aftermath", weight: 500, tracking: 0, pairs: {} },
  { id: "caps-500", text: "AFTERMATH", weight: 500, tracking: 0, pairs: {} },
  { id: "title-600", text: "Aftermath", weight: 600, tracking: 0, pairs: { Af: -10, ft: 18, rm: -14, at: 4 } },
  { id: "lower-600", text: "aftermath", weight: 600, tracking: 0, pairs: {} },
  { id: "caps-600", text: "AFTERMATH", weight: 600, tracking: 0, pairs: {} },
];
const CHOSEN = "title-600";

const fonts = new Map();
function font(weight) {
  if (!fonts.has(weight)) {
    const b = readFileSync(fontsource("space-grotesk", `files/space-grotesk-latin-${weight}-normal.woff`));
    fonts.set(weight, opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  }
  return fonts.get(weight);
}

// One path for the whole word, baseline at y = 0, first letter starting at x = 0, `size` units per em.
// Letters are placed one by one (no ligature substitution), so every pair can be corrected.
function outline({ text, weight, tracking = 0, pairs = {} }, size, tuned = true) {
  const f = font(weight);
  const k = size / f.unitsPerEm;
  const glyphs = [...text].map((ch) => f.charToGlyph(ch));
  const path = new opentype.Path();
  const log = [];
  let x = 0;
  glyphs.forEach((g, i) => {
    assert.ok(g.index > 0, `Space Grotesk ${weight} has no glyph for "${text[i]}"`);
    path.extend(g.getPath(x, 0, size));
    const next = glyphs[i + 1];
    const kern = next ? f.getKerningValue(g, next) : 0;
    const extra = next && tuned ? tracking + (pairs[text[i] + text[i + 1]] ?? 0) : 0;
    log.push({ pair: text[i] + (text[i + 1] ?? ""), advance: g.advanceWidth, kern, extra });
    x += (g.advanceWidth + kern + extra) * k;
  });
  const b = path.getBoundingBox();
  return {
    d: path.toPathData(2),
    box: { x: r2(b.x1), y: r2(b.y1), w: r2(b.x2 - b.x1), h: r2(b.y2 - b.y1) },
    cap: r2(f.tables.os2.sCapHeight * k),
    xHeight: r2(f.tables.os2.sxHeight * k),
    log,
  };
}

const wordmarks = WORDMARKS.map((w) => ({
  id: w.id, text: w.text, weight: w.weight, tracking: w.tracking, pairs: w.pairs,
  default: outline(w, 100, false),
  tuned: outline(w, 100, true),
}));
for (const w of wordmarks) {
  assert.equal((w.tuned.d.match(/Z/g) ?? []).length >= w.text.length, true, `${w.id}: fewer closed contours than letters`);
  if (process.argv.includes("--metrics")) console.log(w.id, w.default.log.map((p) => `${p.pair}:${p.advance}${p.kern ? `(${p.kern})` : ""}`).join(" "), "cap", w.default.cap, "x", w.default.xHeight);
}
out("wordmark/wordmarks.json", JSON.stringify({ chosen: CHOSEN, wordmarks: wordmarks.map(({ default: d, tuned: t, ...w }) => ({ ...w, default: { d: d.d, box: d.box, cap: d.cap, xHeight: d.xHeight }, tuned: { d: t.d, box: t.box, cap: t.cap, xHeight: t.xHeight } })) }, null, 1) + "\n");

const chosen = WORDMARKS.find((w) => w.id === CHOSEN);
assert.ok(chosen, `CHOSEN "${CHOSEN}" is not in WORDMARKS`);

const svg = (viewBox, title, desc, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.map(r2).join(" ")}" role="img">\n<title>${title}</title>\n<desc>${desc}</desc>\n${body}\n</svg>\n`;

{
  const w = outline(chosen, 100);
  out("wordmark/aftermath-wordmark.svg", svg([w.box.x, w.box.y, w.box.w, w.box.h], "Aftermath", `The word Aftermath as outlines of Space Grotesk ${chosen.weight}, letter spacing set by hand.`, `<path fill="currentColor" d="${w.d}"/>`));
}

// ---------------------------------------------------------------- gallery body face
mkdirSync(join(root, "vendor/inter"), { recursive: true });
copyFileSync(fontsource("inter", "files/inter-latin-400-normal.woff2"), join(root, "vendor/inter/inter-latin-400-normal.woff2"));
copyFileSync(fontsource("inter", "LICENSE"), join(root, "vendor/inter/LICENSE"));

// ---------------------------------------------------------------- finished sets
// box: the mark's own bounds inside its 64-unit square. cap: cap height of the wordmark in the same
// units. gap: space between mark and word. lift: how far the word's baseline sits above the mark's
// bottom edge in the horizontal lockup. Set by eye, then snapped to a part of the mark:
// two-ways: the capitals are as tall as two steps. therefore: as tall as a block.
// root: as tall as the leaf, and the word stands on the line the leaf stands on.
const FINALISTS = [
  { slug: "two-ways", name: "Two ways", idea: "Three steps and a ramp, back to back, reach the same height.", source: "explorations/01-two-ways.svg", box: [0, 16, 64, 36], cap: 24, gap: 14, lift: 0, stackScale: 0.8, stackGap: 11 },
  { slug: "therefore", name: "Therefore", idea: "A therefore sign: two blocks and, following from them, a leaf.", source: "explorations/03-therefore.svg", box: [0, 0, 64, 64], cap: 28, gap: 20, lift: 0, stackScale: 0.62, stackGap: 12 },
  { slug: "root", name: "Root", idea: "A square-root sign over a leaf: the game gets to the root.", source: "explorations/04-root.svg", box: [0, 4, 64, 58], cap: 24, gap: 14, lift: 14, stackScale: 0.7, stackGap: 10 },
];

const shapes = (file) => {
  const src = readFileSync(join(root, file), "utf8");
  const inner = src.slice(src.indexOf(">", src.indexOf("<svg")) + 1, src.lastIndexOf("</svg>")).replace(/<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>/g, "").trim();
  assert.ok(!/<text|<image|<script|href=/.test(inner), `${file}: only shapes and paths are allowed`);
  return inner;
};
const VERSIONS = { "on-dark": [C.recovery, C.text], "on-light": [C.moss, C.obsidian], "one-colour": ["currentColor", "currentColor"] };

for (const f of FINALISTS) {
  const mark = shapes(f.source);
  const size = (f.cap / font(chosen.weight).tables.os2.sCapHeight) * font(chosen.weight).unitsPerEm;
  const word = outline(chosen, size);
  const [bx, by, bw, bh] = f.box;
  for (const [version, [markColour, wordColour]] of Object.entries(VERSIONS)) {
    const about = version === "one-colour" ? "One colour: it takes the colour of the text around it." : `For a ${version.slice(3)} ground.`;
    out(`finalists/${f.slug}/mark-${version}.svg`, svg(f.box, `Aftermath mark: ${f.name}`, `${f.idea} ${about}`, `<g fill="${markColour}">\n${mark}\n</g>`));

    // Horizontal: mark at the left, word to its right.
    const wx = bx + bw + f.gap - word.box.x;
    const wy = by + bh - f.lift;
    const top = Math.min(by, wy + word.box.y);
    const bottom = Math.max(by + bh, wy + word.box.y + word.box.h);
    out(`finalists/${f.slug}/lockup-horizontal-${version}.svg`, svg([bx, top, wx + word.box.x + word.box.w - bx, bottom - top], "Aftermath", `${f.idea} Mark with the word Aftermath to its right. ${about}`, `<g fill="${markColour}">\n${mark}\n</g>\n<path fill="${wordColour}" transform="translate(${r2(wx)} ${r2(wy)})" d="${word.d}"/>`));

    // Stacked: mark above, word centred below it.
    const s = outline(chosen, size * f.stackScale);
    const width = Math.max(bw, s.box.w);
    const sx = bx + bw / 2 - s.box.w / 2 - s.box.x;
    const sy = by + bh + f.stackGap - s.box.y;
    out(`finalists/${f.slug}/lockup-stacked-${version}.svg`, svg([bx + bw / 2 - width / 2, by, width, sy + s.box.y + s.box.h - by], "Aftermath", `${f.idea} Mark with the word Aftermath below it. ${about}`, `<g fill="${markColour}">\n${mark}\n</g>\n<path fill="${wordColour}" transform="translate(${r2(sx)} ${r2(sy)})" d="${s.d}"/>`));
  }
}

// Self-check: every generated file is outlines only and carries a title.
for (const f of FINALISTS) {
  for (const kind of ["mark", "lockup-horizontal", "lockup-stacked"]) {
    for (const version of Object.keys(VERSIONS)) {
      const file = `finalists/${f.slug}/${kind}-${version}.svg`;
      const text = readFileSync(join(root, file), "utf8");
      assert.ok(text.includes("<title>") && !/<text|font-family|<image|<script|href=/.test(text), `${file}: must be outlines with a title`);
      assert.ok(kind === "mark" || text.includes('d="M'), `${file}: wordmark path missing`);
    }
  }
  if (!existsSync(join(root, `finalists/${f.slug}/favicon.svg`))) console.warn(`note: finalists/${f.slug}/favicon.svg is not drawn yet`);
}
console.log(`wordmark: ${CHOSEN}; ${wordmarks.length} candidates; ${FINALISTS.length} finished set(s) written`);
