// Writes explorations/*.svg, the three finished sets and index.html (the gallery) from marks.mjs.
// Run on the build machine: node build.mjs
// The gallery is one static file with the outlines inlined, so it opens from disk with no server and no script.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { finals, marks, plain } from './marks.mjs';
import { P, gaps, pathData, svg } from './lib.mjs';

const root = new URL('../', import.meta.url);
const out = (p, text) => writeFileSync(new URL(p, root), text);
const C = { obsidian: '#101719', ruins: '#25322F', recovery: '#A8D5BA' };

rmSync(new URL('explorations/', root), { recursive: true, force: true });
mkdirSync(new URL('explorations/', root), { recursive: true });
// Inter is the project's body face: the header test sets its navigation text in it.
mkdirSync(new URL('vendor/inter/', root), { recursive: true });
for (const f of ['files/inter-latin-500-normal.woff2', 'LICENSE']) cpSync(new URL(`./node_modules/@fontsource/inter/${f}`, import.meta.url), new URL(`vendor/inter/${f.split('/').pop()}`, root));

// Favicon cut: a letter fitted into a 32 unit tile, unless the drawing brings its own pixel-fitted cut.
const fit = (item) => {
  const f = item.clone();
  f.scale(Math.min(20 / f.bounds.width, 21 / f.bounds.height), f.bounds.center);
  return f.translate(P(16 - f.bounds.center.x, 16 - f.bounds.center.y));
};
const favicon = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img"><title>Aftermath</title><rect width="32" height="32" rx="7" fill="${C.obsidian}"/><path fill="${C.recovery}" d="${d}"/></svg>\n`;
const paths = (L) => L.map((l) => l.item);

const built = marks.map((m) => {
  const b = m.build();
  const s = svg(paths(b.L), { title: 'Aftermath', desc: `Wordmark exploration ${m.id}, ${m.name}. ${m.idea}`, fill: C.obsidian });
  out(`explorations/${m.id}-${m.slug}.svg`, s.text);
  return { ...m, ...b, s, favD: pathData(b.fav32 ?? fit(b.fav), 2), gaps: gaps(b.L, Math.min(...b.L.map((l) => l.item.bounds.top)), 0) };
});

// The three finished sets. notes.md in each folder is written by hand and is not touched here.
const sets = finals.map((f) => {
  mkdirSync(new URL(`${f.slug}/`, root), { recursive: true });
  const m = built.find((x) => x.id === f.id);
  const file = (name, o, fill, note) => {
    const s = svg(paths(f.build(o).L), { title: 'Aftermath', desc: `Aftermath wordmark, "${f.name}". ${m.idea} ${note}`, fill });
    out(`${f.slug}/${name}.svg`, s.text);
    return s;
  };
  file('wordmark-dark', {}, C.recovery, 'For a dark ground.');
  file('wordmark-light', {}, C.ruins, 'For a light ground.');
  file('wordmark-mono', {}, 'currentColor', 'One colour: it takes the colour of the text around it, and is black when the file is used alone.');
  file('compact-dark', f.compact, C.recovery, 'Compact cut for small sizes, for a dark ground.');
  file('compact-light', f.compact, C.ruins, 'Compact cut for small sizes, for a light ground.');
  file('compact', f.compact, 'currentColor', 'Compact cut for small sizes, one colour.');
  out(`${f.slug}/favicon.svg`, favicon(m.favD));
  return { ...f, m };
});
const plains = plain.map((p, i) => ({ ...p, id: `p${i}`, s: svg(paths(p.L), { title: '', desc: '' }) }));

const use = (m, w, label, id = `m${m.id}`, s = m.s) =>
  `<svg width="${Math.round(w)}" height="${((w * s.H) / s.W).toFixed(1)}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><use href="#${id}"/></svg>`;
const ladder = (m, cls) => `<div class="g ${cls}">${use(m, 480)}<div class="row">${[240, 120, 72].map((w) => use(m, w)).join('')}</div></div>`;
const fav = (m, px) => `<svg width="${px}" height="${px}" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="${C.obsidian}"/><path fill="${C.recovery}" d="${m.favD}"/></svg>`;
const headerWidth = (m) => (m.tall ? (m.tall * m.s.W) / m.s.H : (m.s.W * (m.em ?? 19)) / 1000);
const header = (m, cls) => `<div class="hdr ${cls}">${use(m, headerWidth(m))}<span class="nav"><span>Play</span><span>Districts</span><span>Research</span><span>About</span></span></div>`;
const status = (m) => (m.status ? ` <small>${m.status}</small>` : '');

const card = (m) => `<section class="card" id="w${m.id}">
<h2>${m.id} · ${m.name}${status(m)}</h2><p>${m.idea}</p>
<div class="cols"><div class="grounds">${ladder(m, 'dark pal')}${ladder(m, 'light pal')}${ladder(m, 'dark flat')}${ladder(m, 'light flat')}</div>
<div class="side">${header(m, 'dark pal')}${header(m, 'light pal')}<div class="favs"><span class="light pal">${fav(m, 32)}${fav(m, 16)}</span><span class="tab">${fav(m, 32)}${fav(m, 16)}</span><span class="note">favicon cut, 32 and 16 px</span></div></div></div>
</section>`;

const img = (f, name, w, cls) => `<figure class="${cls}"><img src="${f.slug}/${name}.svg" width="${w}" alt="Aftermath wordmark, ${f.name}, file ${name}.svg"><figcaption>${name}.svg</figcaption></figure>`;
const sizes = (f, ground) => `<figure class="${ground} pal"><div class="cmp"><span>compact</span>${[112, 88, 64].map((w) => `<img src="${f.slug}/compact-${ground}.svg" width="${w}" alt="">`).join('')}</div><div class="cmp"><span>wordmark</span>${[112, 88, 64].map((w) => use(f.m, w)).join('')}</div><figcaption>compact-${ground}.svg and the wordmark at 112, 88 and 64 px wide</figcaption></figure>`;
const tab = (f, cls) => `<span class="btab ${cls}"><img src="${f.slug}/favicon.svg" width="16" height="16" alt="">Aftermath · Harvest</span>`;
const finalist = (f) => `<article class="card final" id="f${f.id}">
<h2>${f.id} · ${f.name}${status(f.m)}</h2><p>${f.m.idea}</p>
<div class="frow">${img(f, 'wordmark-dark', 440, 'dark pal')}${img(f, 'wordmark-light', 440, 'light pal')}${img(f, 'wordmark-mono', 440, 'light flat')}</div>
<div class="frow">${sizes(f, 'dark')}${sizes(f, 'light')}<figure class="tab icons"><div class="cmp">${[64, 32, 16].map((px) => `<img src="${f.slug}/favicon.svg" width="${px}" height="${px}" alt="">`).join('')}${tab(f, 'light flat')}${tab(f, 'dark')}</div><figcaption>favicon.svg at 64, 32 and 16 px, and in a browser tab</figcaption></figure></div>
</article>`;

const zoomWidth = (m) => Math.min(1400, (250 * m.s.W) / m.s.H);
const groups = [];
for (let i = 0; i < built.length; i += 4) groups.push(built.slice(i, i + 4));

out(
  'index.html',
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AFTERMATH wordmarks</title>
<style>
@font-face{font-family:Inter;font-weight:500;src:url(vendor/inter/inter-latin-500-normal.woff2) format("woff2")}
:root{--obsidian:#101719;--ruins:#25322F;--moss:#607C6B;--recovery:#A8D5BA;--text:#E0ECE7}
body{margin:0;padding:16px;background:#1b2427;color:var(--text);font:14px/1.45 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:0}h2 small{font-weight:400;color:var(--recovery);margin-left:8px}h3{font-size:14px;margin:26px 0 8px;color:var(--recovery)}
p{margin:2px 0 10px;max-width:100ch;color:#b9c9c2}
svg,img{display:block}svg{fill:currentColor}figure{margin:0}figcaption,.note{font-size:11px;color:#8fa39b}
.dark.pal{background:var(--obsidian);color:var(--recovery)}.dark.flat{background:#000;color:#fff}.tab{background:var(--ruins)}
.light.pal{background:var(--text);color:var(--ruins)}.light.flat{background:#fff;color:#000}
.light figcaption,.light .cmp span{color:#55655f}
section,article{margin:0 0 20px}
.sheet{display:grid;grid-template-columns:repeat(3,1fr);gap:22px 20px;padding:20px}
.sheet figure{display:flex;flex-direction:column;justify-content:flex-end;gap:6px}
.small{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 20px}
.small div{display:flex;align-items:stretch}.small span{display:flex;align-items:center;gap:14px;padding:8px 10px;min-height:26px}.small b{width:28px;align-self:center;font-size:11px;font-weight:400;color:#8fa39b}
.card{background:#141c1f;padding:14px;border:1px solid #2b3a3c}
.cols{display:flex;gap:14px;align-items:flex-start}
.grounds{display:grid;grid-template-columns:520px 520px;gap:8px}
.g{padding:18px 20px;display:flex;flex-direction:column;gap:14px}.row{display:flex;align-items:flex-end;gap:24px}
.side{display:flex;flex-direction:column;gap:8px;width:470px}
.hdr{display:flex;align-items:center;justify-content:space-between;height:56px;padding:0 18px}
.nav{display:flex;gap:18px;font:500 14px Inter,system-ui,sans-serif}.dark .nav{color:var(--text)}.light .nav{color:var(--ruins)}
.favs{display:flex;align-items:center;gap:8px}.favs span.pal,.favs span.tab{display:flex;align-items:center;gap:10px;padding:10px 12px}
.frow{display:flex;gap:8px;margin-top:8px}.frow figure{padding:20px 22px 10px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;width:440px}.frow figure.icons{width:auto}
.cmp{display:flex;align-items:center;gap:18px;min-height:34px}.cmp span{font-size:11px;color:#8fa39b;width:84px}
.cmp .btab{width:auto;display:flex;align-items:center;gap:8px;padding:7px 12px;border-radius:8px 8px 0 0;font:500 12px Inter,system-ui,sans-serif;white-space:nowrap}.btab.dark{background:#3a4447;color:var(--text)}
#favicons{width:380px}#favicons div{display:grid;grid-template-columns:repeat(6,62px);padding:8px 0 0 8px}#favicons span{display:flex;align-items:center;gap:6px;height:40px}
.plain{display:grid;grid-template-columns:repeat(3,1fr);gap:18px 20px;padding:20px}
.zg{background:#fff;color:#000;padding:20px;width:1440px}.zg figure{margin:0 0 22px}.zg figcaption{font:11px ui-monospace,monospace;color:#666;margin-top:6px}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${built.map((m) => `<symbol id="m${m.id}" viewBox="0 0 ${m.s.W} ${m.s.H}">${m.s.paths}</symbol>`).join('')}${plains.map((p) => `<symbol id="${p.id}" viewBox="0 0 ${p.s.W} ${p.s.H}">${p.s.paths}</symbol>`).join('')}</svg>
<h1>AFTERMATH: wordmark explorations</h1>
<p>The name alone is the logo, with one idea inside the letterforms. Every wordmark is outlines only. Nothing here has had a trademark search or a test with people. README.md gives the critique of each wordmark.</p>
<h3>The three finished sets</h3>
<section id="finalists">${sets.map(finalist).join('\n')}</section>
<h3>All ${built.length} drawings at one size</h3>
<section id="sheet" class="sheet dark pal">${built.map((m) => `<figure>${use(m, Math.min(480, (150 * m.s.W) / m.s.H), `Aftermath wordmark ${m.id}, ${m.name}`)}<figcaption>${m.id} · ${m.name}${m.status ? ` (${m.status})` : ''}</figcaption></figure>`).join('')}</section>
<h3>All drawings at 120 and 72 px wide</h3>
<section id="small" class="small">${built.map((m) => `<div><b>${m.id}</b><span class="dark pal">${use(m, 120)}${use(m, 72)}</span><span class="light pal">${use(m, 120)}${use(m, 72)}</span></div>`).join('')}</section>
<h3>Each drawing: 480, 240, 120 and 72 px wide, palette colour and flat colour, in a page header, and as a favicon cut</h3>
${built.map(card).join('\n')}
<h3>Favicon cuts together</h3>
<section id="favicons"><div class="light pal">${built.map((m) => `<span>${fav(m, 32)}${fav(m, 16)}</span>`).join('')}</div><div class="tab">${built.map((m) => `<span>${fav(m, 32)}${fav(m, 16)}</span>`).join('')}</div></section>
<h3>The plain name: the cases, weights, spacings and faces compared before any change</h3>
<section id="plain" class="plain light pal">${plains.map((p) => `<figure>${use(p, Math.min(440, (64 * p.s.W) / p.s.H), null, p.id, p.s)}<figcaption>${p.label}</figcaption></figure>`).join('')}</section>
<h3>Close inspection for spacing and joins</h3>
${groups.map((g, i) => `<section class="zg" id="zg${i + 1}">${g.map((m) => `<figure id="z${m.id}">${use(m, zoomWidth(m))}<figcaption>${m.id} ${m.slug} · gap aid ${m.gaps.join(' ')}</figcaption></figure>`).join('')}</section>`).join('\n')}
</body>
</html>
`,
);
console.log(`wrote ${built.length} explorations, ${sets.length} finished sets and index.html`);
for (const m of built) console.log(m.id, m.slug.padEnd(24), `${m.s.W}x${m.s.H}`, 'gap aid', m.gaps.join(' '));
