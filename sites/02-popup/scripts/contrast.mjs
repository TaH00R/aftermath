// Contrast of every text pair the page's stylesheet uses (WCAG 2 relative luminance).
// Run: node scripts/contrast.mjs   Exits 1 if a pair is under its floor.
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// [what, foreground, background, floor]
const PAIRS = [
  ["Body text on the bench", "#e0ece7", "#101719", 4.5],
  ["Soft text on the bench (notes, footer, planned)", "#b3c2bb", "#101719", 4.5],
  ["Links, tagline, built state on the bench", "#a8d5ba", "#101719", 4.5],
  ["In-progress state on the bench", "#d8a65d", "#101719", 4.5],
  ["Body text on a raised panel (notice, scene in words)", "#e0ece7", "#172124", 4.5],
  ["Soft text on a raised panel", "#b3c2bb", "#172124", 4.5],
  ["Ink on paper (instruments, tabs, action)", "#101719", "#efe6d2", 4.5],
  ["Soft ink on paper (hints, units, need marks)", "#25322f", "#efe6d2", 4.5],
  ["Red ink on paper (rejected plan, over the stock)", "#8c2b2b", "#efe6d2", 4.5],
  ["Green ink on paper (nothing held it back)", "#1f5a3c", "#efe6d2", 4.5],
  ["Blue ink on paper (held back by water)", "#2c5876", "#efe6d2", 4.5],
  ["Brown ink on paper (held back by nutrients)", "#5d4322", "#efe6d2", 4.5],
  ["Ink on a number field", "#101719", "#f7f1e2", 4.5],
  ["Primary button: paper on ink", "#f7f1e2", "#101719", 4.5],
  ["Status tag: ink on kraft", "#101719", "#b48e58", 4.5],
  ["Disabled button text on paper (not required to pass)", "#5c5a4c", "#efe6d2", 0],
  ["Field and rule edges on paper (non-text)", "#6f6548", "#efe6d2", 3],
  ["Focus ring on the bench (non-text)", "#e0ece7", "#101719", 3],
  ["Focus ring on paper (non-text)", "#101719", "#efe6d2", 3],
  ["Moss rule on the bench (decoration, not text)", "#607c6b", "#101719", 0],
  ["Scientific rule on the bench (decoration, not text)", "#739fbd", "#101719", 0],
];
let bad = 0;
for (const [what, fg, bg, floor] of PAIRS) {
  const r = ratio(fg, bg);
  const ok = r >= floor;
  if (!ok) bad++;
  console.log(`${r.toFixed(2).padStart(6)}:1  ${ok ? "ok  " : "LOW "} ${fg} on ${bg}  ${what}${floor ? ` (floor ${floor}:1)` : ""}`);
}
process.exit(bad ? 1 : 0);
