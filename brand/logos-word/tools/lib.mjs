// Outline a font, set a word, cut and join the outlines. Geometry only: nothing here draws to a screen.
// Units are font units (Space Grotesk: 1000 per em, capitals 700 high, x-height 486). y grows downward, the baseline is y = 0.
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';
import paper from 'paper';

paper.setup(new paper.Size(1, 1));
paper.settings.insertItems = false;
export { paper };
export const P = (x, y) => new paper.Point(x, y);
export const CAP = 700;
export const XH = 486;

const fonts = {};
export function font(family, weight) {
  const key = `${family}-latin-${weight}-normal`;
  if (!fonts[key]) {
    const b = readFileSync(new URL(`./node_modules/@fontsource/${family}/files/${key}.woff`, import.meta.url));
    fonts[key] = opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  }
  return fonts[key];
}

export const shape = (d) => new paper.CompoundPath({ pathData: d, fillRule: 'nonzero' });
export const poly = (...pts) => new paper.Path({ segments: pts.map(([x, y]) => P(x, y)), closed: true });
export const rect = (x1, y1, x2, y2) => new paper.Path.Rectangle(P(Math.min(x1, x2), Math.min(y1, y2)), P(Math.max(x1, x2), Math.max(y1, y2)));

const toD = (commands) =>
  commands.map((c) => (c.type === 'Z' ? 'Z' : c.type + ['x1', 'y1', 'x2', 'y2', 'x', 'y'].filter((k) => k in c).map((k) => +c[k].toFixed(2)).join(' '))).join('');

// A glyph of any font, at the origin.
export function glyph(f, ch) {
  const g = f.charToGlyph(ch);
  if (!g.index) throw new Error(`no glyph for ${JSON.stringify(ch)}`);
  return { ch, adv: (g.advanceWidth * 1000) / f.unitsPerEm, item: shape(toD(g.getPath(0, 0, 1000).commands)) };
}

// A Space Grotesk glyph at any weight from 300 to 700. The five weights share one point structure, so
// a weight between two of them is a straight mix of the two outlines. Asserted, not assumed.
export function sg(ch, w = 700) {
  const lo = Math.min(600, Math.floor(w / 100) * 100);
  const t = (w - lo) / 100;
  const [a, b] = [lo, lo + 100].map((x) => font('space-grotesk', x).charToGlyph(ch));
  const [pa, pb] = [a, b].map((g) => g.getPath(0, 0, 1000).commands);
  if (!a.index || pa.map((c) => c.type).join() !== pb.map((c) => c.type).join()) throw new Error(`cannot mix weights for ${ch}`);
  const mix = (p, q) => p + (q - p) * t;
  const commands = pa.map((c, i) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, k === 'type' ? v : mix(v, pb[i][k])])));
  return { ch, adv: mix(a.advanceWidth, b.advanceWidth), item: shape(toD(commands)) };
}

// Set a word on the baseline. `w` is one weight or one per letter; `k` is the hand kerning, one value per gap,
// added to the font's own pair kerning and to `track`. Returns the letters, each already at its x position.
export function set(text, { w = 700, track = 0, k = [], get = sg } = {}) {
  const kernFont = font('space-grotesk', 700);
  let x = 0;
  return [...text].map((ch, i, all) => {
    const g = get(ch, Array.isArray(w) ? w[i] : w);
    if (i > 0) x += track + (k[i - 1] ?? 0) + (get === sg ? kernFont.getKerningValue(kernFont.charToGlyph(all[i - 1]), kernFont.charToGlyph(ch)) : 0);
    g.x = x;
    g.item.translate(P(x, 0));
    x += g.adv;
    return g;
  });
}

// x positions where a horizontal line at height y crosses the shape, left to right.
export function xs(item, y) {
  return item.getIntersections(new paper.Path.Line(P(-1e5, y), P(1e5, y))).map((i) => i.point.x).sort((a, b) => a - b);
}
// y positions where a vertical line at x crosses the shape, top to bottom.
export function ys(item, x) {
  return item.getIntersections(new paper.Path.Line(P(x, -1e5), P(x, 1e5))).map((i) => i.point.y).sort((a, b) => a - b);
}

// Kerning aid: the mean white distance between neighbours, measured on scan lines and capped so that an open
// side (under a T, beside an A) does not count for everything. It points the eye at uneven gaps; the eye decides.
export function gaps(letters, top = -CAP, bottom = 0, n = 28, cap = 190) {
  return letters.slice(1).map((b, i) => {
    let sum = 0;
    for (let j = 0; j < n; j++) {
      const y = top + ((bottom - top) * (j + 0.5)) / n;
      const right = Math.max(-Infinity, ...xs(letters[i].item, y));
      const left = Math.min(Infinity, ...xs(b.item, y));
      const edge = [Number.isFinite(right) ? right : letters[i].item.bounds.right - cap / 2, Number.isFinite(left) ? left : b.item.bounds.left + cap / 2];
      sum += Math.max(0, Math.min(cap, edge[1] - edge[0]));
    }
    return Math.round(sum / n);
  });
}

export const join = (items) => items.reduce((a, b) => a.unite(b));
export const bounds = (items) => items.reduce((r, i) => (r ? r.unite(i.bounds) : i.bounds), null);

// Path data of an item. The fonts carry zero-length segments (v0, h0): they draw nothing, so they are left out.
export const pathData = (item, places = 1) => item.getPathData(null, places).replace(/[hv]0(?=[a-zA-Z])/g, '');

// Write the outlines as one SVG path per item, moved so the artwork starts at 0,0. No text, no font needed.
export function svg(items, { title, desc, fill = 'currentColor' }) {
  const b = bounds(items);
  const [W, H] = [Math.ceil(b.width), Math.ceil(b.height)];
  const paths = items.map((i) => `<path d="${pathData(i.clone().translate(P(-b.left, -b.top)))}"/>`).join('');
  return { W, H, paths, text: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img"><title>${title}</title><desc>${desc}</desc><g fill="${fill}">${paths}</g></svg>\n` };
}
