// Every wordmark, one entry each. `idea` says it in a sentence; `build` does it to the outlines.
// build() returns { L: the letters or items, fav: the letter for the favicon cut, em: px per 1000 units in a page header }.
import { paper, P, CAP, XH, font, glyph, sg, set, xs, ys, join, poly, rect } from './lib.mjs';

// Hand kerning, one value per gap, added to the font's own pairs. Set by eye on the large views in the gallery.
const KC = [-16, 4, -16, -12, -10, -22, 6, -14]; // capitals, bold
const KL = [28, 16, 0, -8, -16, -6, 28, -10]; // lower case, bold: the font sets a-f and a-t almost touching
const KR = [20, 14, 0, -4, -10, -4, 24, -8]; // lower case, light to bold
const caps = (o = {}) => set('AFTERMATH', { w: 700, k: KC, ...o });
const lower = (o = {}) => set('aftermath', { w: 700, k: KL, ...o });
const circle = (x, y, r) => new paper.Path.Circle(P(x, y), r);
const moveTo = (item, left) => item.translate(P(left - item.bounds.left, 0));
const ramp = (from, to) => Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8);

// One stem carries on past its line and ends in a slanted cut. `high` names the higher side of the cut.
function grow(item, x1, x2, top, rise, high, cut = 0.9) {
  const [hi, lo] = [top - rise, top - rise + (x2 - x1) * cut];
  return item.unite(poly([x1, top + 4], [x1, high === 'left' ? hi : lo], [x2, high === 'left' ? lo : hi], [x2, top + 4]));
}
const plus = (cx, cy, r, tv, th) => rect(cx - tv / 2, cy - r, cx + tv / 2, cy + r).unite(rect(cx - r, cy - th / 2, cx + r, cy + th / 2));

// ---- The three finalists. Each takes options, so the compact cut is the same drawing with other numbers.

// The t in math is a plus-or-minus sign. Its strokes are measured from the t it replaces.
export function plusMinus({ r = 200, gap = 80, track = 0 } = {}) {
  const L = lower({ track });
  const t = L[7].item;
  const [s1, s2] = xs(t, -300), [b1, b2] = ys(t, t.bounds.left + 30);
  const [tv, th] = [s2 - s1, b2 - b1];
  const sign = plus(0, -th - gap - r, r, tv, th).unite(rect(-r, -th, r, 0));
  moveTo(sign, L[6].item.bounds.right + 62 + track);
  moveTo(L[8].item, sign.bounds.right + 76 + track);
  L[7].item = sign;
  return { L, fav: sign, fav32: join([rect(14, 4, 18, 20), rect(8, 10, 24, 14), rect(8, 24, 24, 28)]), em: 23 };
}

// The stem of the h grows past every other letter and ends in a slanted cut, like a blade of grass.
export function secondGrowth({ text = 'aftermath', w = 600, rise = 220, track = 0, k = KL } = {}) {
  const L = set(text, { w, k, track });
  const v = xs(L[8].item, -640);
  L[8].item = grow(L[8].item, v[0], v[1], -CAP, rise, 'left', 0.75);
  const h = sg('h', 700).item; // favicon: the same h, bold, its stem 4 units wide (2 px at 16 px) and on the pixel grid
  const s = xs(h, -640);
  const f = grow(h, s[0], s[1], -CAP, 110, 'left', 0.75);
  f.scale(4 / (s[1] - s[0]), P(0, 0));
  return { L, fav: L[8].item, fav32: f.translate(P(8 - f.bounds.left, 29 - f.bounds.bottom)), em: 23 };
}

// Each letter is a little heavier than the one before it. Weights above 700 are the script's own extrapolation.
export function growingWeight({ text = 'aftermath', from = 380, to = 780, track = 0, k = KR } = {}) {
  const L = set(text, { w: ramp(from, to), k, track });
  return { L, fav: sg(text[0], 620).item, em: 23 };
}

export const finals = [
  { slug: 'plus-or-minus', id: '01', name: 'Plus or minus', build: plusMinus, compact: { r: 212, gap: 100, track: 14 } },
  { slug: 'second-growth', id: '02', name: 'Second growth', build: secondGrowth, compact: { w: 700, rise: 250, track: 14 } },
  { slug: 'growing-weight', id: '03', name: 'Growing weight', build: growingWeight, compact: { from: 480, to: 780, track: 12 } },
];

// ---- The other drawings.

// The capital A as points. Its legs are straight and its apex is flat, so both contours are plain polygons.
function aPoints(item) {
  const [outer, counter] = [...item.children].sort((p, q) => Math.abs(q.area) - Math.abs(p.area)).map((c) => c.segments.map((s) => [s.point.x, s.point.y]));
  const isBar = ([, y]) => y < -1 && y > -CAP + 1; // the two lower corners of the crossbar
  const i = outer.findIndex(isBar);
  const from = i === 0 && isBar(outer[outer.length - 1]) ? outer.length - 1 : i;
  const rot = [...outer.slice(from), ...outer.slice(0, from)]; // starts with the two crossbar corners
  const top = counter.slice().sort((p, q) => p[1] - q[1]).slice(0, 2).sort((p, q) => Math.abs(p[0] - rot[0][0]) - Math.abs(q[0] - rot[0][0]));
  const low = counter.slice().sort((p, q) => q[1] - p[1]).slice(0, 2).sort((p, q) => p[0] - q[0]); // counter floor, left then right
  return { hull: rot.slice(2), top, bar: [low[0], low[1], ...rot.slice(0, 2)] };
}
// The A with its crossbar gone: the counter opens down to the baseline along the inner edges of the legs.
const barless = (item) => {
  const { hull, top } = aPoints(item);
  return poly(...top, ...hull);
};
// The A with its crossbar hanging loose from the left leg.
function looseBar(item, angle = 23) {
  const { bar } = aPoints(item);
  const [x1, x2] = [Math.min(...bar.map((p) => p[0])), Math.max(...bar.map((p) => p[0]))];
  const [y1, y2] = [Math.min(...bar.map((p) => p[1])), Math.max(...bar.map((p) => p[1]))];
  return barless(item).unite(rect(x1 - 20, y1, x2 - 62, y2).rotate(angle, P(x1 + 16, (y1 + y2) / 2)));
}
// The A with its crossbar dropped to the baseline: a delta.
function delta(item, bar = 120) {
  const { hull, top } = aPoints(item);
  const base = hull.filter(([, y]) => y > -1).sort((p, q) => p[0] - q[0]); // four feet, left to right
  const at = (foot, apex) => [foot[0] + ((apex[0] - foot[0]) * bar) / -apex[1], -bar];
  const [tl, tr] = top.slice().sort((p, q) => p[0] - q[0]);
  const outer = poly(...hull.filter(([x, y]) => y < -1 || x === base[0][0] || x === base[3][0]));
  const inner = poly(tl, tr, at(base[2], tr), at(base[1], tl));
  outer.clockwise = true;
  inner.clockwise = false;
  return new paper.CompoundPath({ children: [outer, inner], fillRule: 'nonzero' });
}

// A bar of even thickness whose centre line is one sine period: up first, then down, like a tilde.
function wave(x1, x2, yc, amp, t, n = 44) {
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const slope = ((amp * 2 * Math.PI) / (x2 - x1)) * Math.cos(2 * Math.PI * u);
    const half = (t / 2) * Math.hypot(1, slope);
    const y = yc - amp * Math.sin(2 * Math.PI * u);
    top.push([x1 + (x2 - x1) * u, y - half]);
    bot.push([x1 + (x2 - x1) * u, y + half]);
  }
  return poly(...top, ...bot.reverse());
}

function shootCaps(which) {
  const L = caps({ track: 6 });
  if (which === 'H' || which === 'thin') {
    const v = xs(L[8].item, -80); // 'thin': a thinner shoot from the cut stem, as from a stump
    L[8].item = grow(L[8].item, which === 'thin' ? v[3] - 70 : v[2], v[3], -CAP, 250, 'right', which === 'thin' ? 0.9 : 0.62);
  } else if (which === 'M') {
    const v = xs(L[5].item, -80);
    L[5].item = grow(L[5].item, v[0], v[1], -CAP, 270, 'left');
  } else {
    const a = L[0].item, rise = 250; // the left stroke of the first A runs on past the apex
    const [o1, i1] = xs(a, -40), [o2, i2] = xs(a, -140);
    const xl = (y) => o1 + ((o2 - o1) * (y + 40)) / -100, xr = (y) => i1 + ((i2 - i1) * (y + 40)) / -100;
    L[0].item = a.unite(poly([xl(-690), -690], [xl(-CAP - rise + 100), -CAP - rise + 100], [xr(-CAP - rise), -CAP - rise], [xr(-690), -690]));
  }
  return { L, fav: L[{ M: 5, A: 0 }[which] ?? 8].item };
}

function plusOnly(high) {
  const L = lower();
  const sign = high ? plus(0, -420, 230, 124, 108) : plus(0, -XH / 2, XH / 2, 124, 108);
  moveTo(sign, L[6].item.bounds.right + 40);
  moveTo(L[8].item, sign.bounds.right + 56);
  L[7].item = sign;
  return { L, fav: sign, em: 23 };
}

function approx(double) {
  const L = caps();
  const h = L[8].item;
  const [s1, s2, s3, s4] = xs(h, -80);
  const [b1, b2] = ys(h, (s2 + s3) / 2);
  const yc = (b1 + b2) / 2;
  const bars = double ? [wave(s2 - 8, s3 + 8, yc - 58, 26, 64), wave(s2 - 8, s3 + 8, yc + 58, 26, 64)] : [wave(s2 - 8, s3 + 8, yc, 30, b2 - b1)];
  L[8].item = join([rect(s1, -CAP, s2, 0), rect(s3, -CAP, s4, 0), ...bars]);
  return { L, fav: L[8].item };
}

function righting(start) {
  const L = caps({ track: 14, k: start > 0 ? [-40, -6, -22, -14, -8, -22, 6, -14] : KC });
  L.forEach((l, i) => l.item.shear(-Math.tan(((start * (8 - i)) / 8) * (Math.PI / 180)), 0, P(l.x + l.adv / 2, -CAP / 2)));
  return { L, fav: L[0].item };
}

// The f reaches over and lands on the t: one arch over one shared crossbar.
function bridge() {
  const L = set('aftermath', { w: 700, k: [28, -44, 0, -8, -16, -6, 28, -10] });
  const [f, t] = [L[1], L[2]];
  const [X, k] = [t.x + 276, 0.552];
  const arch = new paper.Path({ closed: true });
  arch.moveTo(P(f.x + 380, -700));
  arch.lineTo(P(X - 112, -700));
  arch.cubicCurveTo(P(X - 112 + 112 * k, -700), P(X, -588 - 112 * k), P(X, -588));
  arch.lineTo(P(X, -560));
  arch.lineTo(P(X - 126, -560));
  arch.lineTo(P(X - 126, -568));
  arch.cubicCurveTo(P(X - 126, -568 - 28 * k), P(X - 154 + 28 * k, -596), P(X - 154, -596));
  arch.lineTo(P(f.x + 380, -596));
  const ft = join([f.item, t.item.subtract(rect(t.x + 100, -720, t.x + 320, -570)), arch, rect(f.x + 396, -496, t.x + 40, -392)]); // the t loses its square top
  return { L: [L[0], { item: ft }, ...L.slice(3)], fav: ft, em: 23 };
}

function therefore() {
  const A = set('after', { w: 700, k: KL }), M = set('math', { w: 700, k: KL.slice(5) });
  const [d, s] = [66, 196];
  const sign = join([circle(0, -d - 92, d), circle(s, -d - 92, d), circle(s / 2, -d - 92 - s * 0.866, d)]);
  moveTo(sign, A[4].item.bounds.right + 64);
  const dx = sign.bounds.right + 70 - M[0].item.bounds.left;
  M.forEach((l) => l.item.translate(P(dx, 0)));
  return { L: [...A, { item: sign }, ...M], fav: sg('a').item, em: 23 }; // the sign alone would be three dots in a triangle: see README
}

function fraction() {
  const A = set('AFTER', { w: 700, k: KC });
  const width = (L) => L[L.length - 1].item.bounds.right - L[0].item.bounds.left;
  const k = [-34, 30, -40];
  const M = set('MATH', { w: 700, k, track: (width(A) - width(set('MATH', { w: 700, k }))) / 3 }); // tracked out to the width of AFTER
  const [gap, th] = [118, 96];
  const dx = A[0].item.bounds.left - M[0].item.bounds.left;
  M.forEach((l) => l.item.translate(P(dx, CAP + 2 * gap + th)));
  const f = [sg('A').item, sg('M').item];
  f[1].translate(P(f[0].bounds.center.x - f[1].bounds.center.x, CAP + 2 * gap + th));
  return { L: [...A, { item: rect(A[0].item.bounds.left, gap, A[4].item.bounds.right, gap + th) }, ...M], fav: join([...f, rect(f[1].bounds.left, gap, f[1].bounds.right, gap + th)]), tall: 40 };
}

function waterLine() {
  const L = caps({ track: 10 });
  const [y0, dx] = [-134, 46];
  for (const l of L) {
    const b = l.item.bounds.expand(200);
    l.item = l.item.intersect(rect(b.left, b.top, b.right, y0 + 1)).unite(l.item.intersect(rect(b.left, y0 - 1, b.right, b.bottom)).translate(P(dx, 0)));
  }
  return { L, fav: L[0].item };
}

function headword() {
  const out = [];
  let x = 0;
  [['af', [20]], ['ter', [0, -6]], ['math', [-4, 20, -8]]].forEach(([t, k], i) => {
    const L = set(t, { w: 500, k });
    if (i) { out.push({ item: circle(x + 96, -XH / 2, 54) }); x += 192; }
    const dx = x - L[0].item.bounds.left;
    L.forEach((l) => l.item.translate(P(dx, 0)));
    x = L[L.length - 1].item.bounds.right;
    out.push(...L);
  });
  return { L: out, fav: sg('a', 500).item, em: 23 };
}

const first = (L, i = 0) => ({ L, fav: L[i].item });
const R1 = 'dropped in round 1', R2 = 'drawn in round 2, dropped in round 2';

export const marks = [
  { id: '00', slug: 'plain', name: 'Plain (control)', build: () => first(caps()),
    idea: 'The name in Space Grotesk Bold capitals with hand kerning and no idea. Every other wordmark is compared with this.' },
  { id: '01', slug: 'plus-or-minus', name: 'Plus or minus', status: 'finalist, recommended', build: () => plusMinus(),
    idea: 'The t in math is a plus-or-minus sign: an answer with its uncertainty.' },
  { id: '02', slug: 'second-growth', name: 'Second growth', status: 'finalist', build: () => secondGrowth(),
    idea: 'The stem of the h grows past every other letter, like the second growth of grass after a mowing.' },
  { id: '03', slug: 'growing-weight', name: 'Growing weight', status: 'finalist', build: () => growingWeight(),
    idea: 'The word starts light and ends bold. Each letter is a little heavier than the one before it.' },
  { id: '04', slug: 'second-growth-capitals', name: 'Second growth, capitals', build: () => shootCaps('H'),
    idea: 'All letters are cut to one height, like mown grass. The last stem grows past the line.' },
  { id: '05', slug: 'second-growth-mixed', name: 'Second growth, mixed case', status: 'drawn in round 2', build: () => secondGrowth({ text: 'Aftermath', w: 700, rise: 215, k: [14, ...KL.slice(1)] }),
    idea: 'Mixed case. The stem of the h grows past the capital A.' },
  { id: '06', slug: 'growing-weight-mixed', name: 'Growing weight, mixed case', status: 'drawn in round 2', build: () => growingWeight({ text: 'Aftermath', k: [10, ...KR.slice(1)] }),
    idea: 'Mixed case. The word starts light and ends bold.' },
  { id: '07', slug: 'righting', name: 'Righting', build: () => righting(18),
    idea: 'The word starts at a lean and ends upright. Each letter stands a little straighter than the one before it.' },
  { id: '08', slug: 'lost-crossbar', name: 'Lost crossbar', build: () => { const L = caps(); L[0].item = barless(L[0].item); return first(L); },
    idea: 'The first A has lost its crossbar. The second A has it back.' },
  { id: '09', slug: 'approximately-equal', name: 'Approximately equal', build: () => approx(true),
    idea: 'The crossbar of the H is the sign for approximately equal: two waves.' },
  { id: '10', slug: 'therefore', name: 'Therefore', build: therefore,
    idea: 'A therefore sign sits between after and math: what follows.' },
  { id: '11', slug: 'fraction', name: 'Fraction', build: fraction,
    idea: 'AFTER over MATH with a fraction bar between them.' },
  { id: '12', slug: 'terraces', name: 'Terraces', build: () => { const L = caps({ w: 600, track: 4 }); L.forEach((l, i) => l.item.translate(P(0, -36 * i))); return first(L); },
    idea: 'Each letter stands one step higher than the letter before it.' },
  { id: '13', slug: 'headword', name: 'Headword', build: headword,
    idea: 'Lower case with syllable dots, like the headword of a dictionary entry.' },
  { id: '14', slug: 'bridge', name: 'Bridge', status: 'drawn in round 2 in place of the beam', build: bridge,
    idea: 'The f reaches over to the t and the two letters become one.' },
  { id: '15', slug: 'second-growth-middle', name: 'Second growth, middle stem', status: R1, build: () => shootCaps('M'),
    idea: 'The first stem of MATH grows past the line. It also marks where AFTER stops and MATH starts.' },
  { id: '16', slug: 'second-growth-first', name: 'Second growth, first stroke', status: R1, build: () => shootCaps('A'),
    idea: 'The left stroke of the first A continues past the apex, like a blade of grass.' },
  { id: '17', slug: 'second-growth-thin', name: 'Second growth, thin shoot', status: R2, build: () => shootCaps('thin'),
    idea: 'The last stem is cut flat like the others. A thinner shoot grows from it, as from a cut stump.' },
  { id: '18', slug: 'delta', name: 'Delta', status: R1, build: () => { const L = caps(); L[0].item = delta(L[0].item); return first(L); },
    idea: 'The crossbar of the first A has dropped to the baseline. The letter is now a delta, the sign for change.' },
  { id: '19', slug: 'plus-low', name: 'Plus, on the baseline', status: R1, build: () => plusOnly(false),
    idea: 'The t in math is a plus sign as tall as the small letters.' },
  { id: '20', slug: 'plus-high', name: 'Plus, at t height', status: R1, build: () => plusOnly(true),
    idea: 'The t in math is a plus sign that keeps the height and the bar of the t.' },
  { id: '21', slug: 'tilde', name: 'Approximately', status: R1, build: () => approx(false),
    idea: 'The crossbar of the H is a tilde, the sign for approximately.' },
  { id: '22', slug: 'water-line', name: 'Water line', status: R1, build: waterLine,
    idea: 'The word stands in shallow water. Below the water line each letter is shifted, like a stick in a glass.' },
  { id: '23', slug: 'beam', name: 'Beam', status: R1,
    build: () => { const L = caps({ k: [-14, -60, -98, 4, 4, -18, 0, 0] }); return { L: [L[0], { item: join([L[1].item, L[2].item, L[3].item]) }, ...L.slice(4)], fav: L[0].item }; },
    idea: 'F, T and E share one top bar, like three posts under one beam.' },
  { id: '24', slug: 'gathering', name: 'Gathering', status: R1, build: () => first(set('AFTERMATH', { w: 600, k: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 300 * 0.62 ** i - 8) })),
    idea: 'The letters start far apart and close up: pieces that come back together.' },
  { id: '25', slug: 'for-all', name: 'For all', status: R1, build: () => { const L = caps(); L[6].item.rotate(180, L[6].item.bounds.center); return first(L, 6); },
    idea: 'The A in MATH is upside down. It is the sign for "for all".' },
  { id: '26', slug: 'righting-backward', name: 'Righting, from a backward lean', status: R2, build: () => righting(-16),
    idea: 'The word starts at a backward lean and ends upright.' },
  { id: '27', slug: 'loose-crossbar', name: 'Loose crossbar', status: R2, build: () => { const L = caps(); L[0].item = looseBar(L[0].item); return first(L); },
    idea: 'The crossbar of the first A hangs loose. The second A is mended.' },
];

// The plain name in the settings that were compared before any change was made: case, weight, spacing, face.
const other = (family, w) => (ch) => glyph(font(family, w), ch);
export const plain = [
  ...[400, 500, 700].flatMap((w) => ['AFTERMATH', 'aftermath', 'Aftermath'].map((t) => ({ label: `Space Grotesk ${w}`, L: set(t, { w }) }))),
  { label: 'Space Grotesk 500, capitals, open (+90)', L: set('AFTERMATH', { w: 500, track: 90 }) },
  { label: 'Space Grotesk 700, capitals, tight (-24)', L: set('AFTERMATH', { w: 700, track: -24 }) },
  { label: 'Space Grotesk 700, lower case, tight (-18)', L: set('aftermath', { w: 700, track: -18 }) },
  { label: 'Inter 700 (comparison only)', L: set('aftermath', { get: other('inter', 700) }) },
  { label: 'Inter 500 (comparison only)', L: set('AFTERMATH', { get: other('inter', 500) }) },
  { label: 'IBM Plex Mono 600 (comparison only)', L: set('aftermath', { get: other('ibm-plex-mono', 600) }) },
];
