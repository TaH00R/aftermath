#!/usr/bin/env node
// Self-check: the contrast of every colour pair the page puts text or a control's edge on.
// It reads the colours from src/index.css, so it checks what ships. Exit 1 if a pair falls short.
//   node scripts/contrast.mjs
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const color = Object.fromEntries([...css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2]]));
color.edge = "#7f9b8c";   // the edge of a field and of an empty radio (index.css: .field, --fabric-check-round-edge)
if (!css.includes(color.edge)) throw new Error("the control edge colour is no longer in index.css: update this script");

const lum = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// [foreground, background, the least it must reach, where it is used]
const TEXT = 4.5, MARK = 3;
const pairs = [
  ...["obsidian", "cloth", "panel", "ruins"].flatMap(bg => [["text", bg, TEXT, "body text"], ["mid", bg, TEXT, "secondary text"]]),
  ["dim", "obsidian", TEXT, "hints under the map"],
  ["dim", "panel", TEXT, "hints in a sheet"],
  ["text", "ruins-hi", TEXT, "a soft button under the pointer"],
  ["obsidian", "text", TEXT, "the primary button"],
  ["obsidian", "recovery", TEXT, "selected text"],
  ["scientific", "cloth", TEXT, "water names on the map"],
  ["recovery", "cloth", TEXT, "terrace letters on the map"],
  ...["obsidian", "cloth", "panel", "ruins"].map(bg => ["recovery", bg, MARK, "the focus mark, the built mark"]),
  ...["obsidian", "panel"].flatMap(bg => [["warning", bg, MARK, "the in-progress mark"], ["scientific", bg, MARK, "the water slider, a bar"], ["edge", bg, MARK, "a control's edge"]]),
  ["critical", "obsidian", MARK, "(not used for text)"],
  ["text", "cloth", MARK, "place marks, the pin, the survey line"],
];

let bad = 0;
for (const [fg, bg, least, use] of pairs) {
  if (!color[fg] || !color[bg]) throw new Error(`no colour named ${color[fg] ? bg : fg} in index.css`);
  const r = ratio(color[fg], color[bg]);
  if (r < least) bad++;
  console.log(`${r < least ? "FAIL" : "ok  "}  ${r.toFixed(2).padStart(5)} : 1  (needs ${least})  ${fg} on ${bg}  -  ${use}`);
}
console.log(bad ? `${bad} pair(s) fall short.` : `All ${pairs.length} pairs pass.`);
process.exit(bad ? 1 : 0);
