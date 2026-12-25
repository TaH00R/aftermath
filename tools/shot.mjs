#!/usr/bin/env node
// Capture screenshots (and optional accessibility checks) of a built static site with headless Chromium.
// One command, nothing left running: it serves the folder on a private port, captures, then exits.
//
//   node tools/shot.mjs --serve sites/01-reconstruction/dist --out sites/01-reconstruction/shots
//   node tools/shot.mjs --url http://127.0.0.1:5173/ --out shots
//
// Options
//   --path /page.html          page to open under --serve (default /)
//   --viewports 1440x900,390x844
//   --scroll 0,0.5,1           fractions of the scrollable height to capture (default 0)
//   --full                     also capture one full-page image per viewport
//   --selector '#id'           capture only this element
//   --wait 1500                settle time in ms after load and after each scroll
//   --reduced-motion           emulate prefers-reduced-motion: reduce
//   --name hero                file name prefix
//   --axe                      run axe-core (WCAG 2.2 A/AA rules) and write axe.json
//   --tab 12                   press Tab N times and list what receives focus
//   --eval 'js expression'     run in the page before capturing (e.g. click a button)
//   --strict                   exit 1 on console errors, page errors or axe violations
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};

const serveDir = opt("serve", null);
const outDir = resolve(opt("out", "shots"));
const viewports = opt("viewports", "1440x900,390x844").split(",").map((v) => v.split("x").map(Number));
const scrolls = opt("scroll", "0").split(",").map(Number);
const wait = Number(opt("wait", "1500"));
const name = opt("name", "page");

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".vtt": "text/vtt", ".txt": "text/plain; charset=utf-8", ".map": "application/json", ".glb": "model/gltf-binary", ".wasm": "application/wasm",
};

function serve(dir) {
  const root = resolve(dir);
  if (!existsSync(root)) throw new Error(`--serve: ${root} does not exist (build the site first)`);
  const server = createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
    let file = normalize(join(root, urlPath));
    if (file !== root && !file.startsWith(root + sep)) return void res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return void res.writeHead(404).end("not found");
    res.writeHead(200, { "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

const served = serveDir ? await serve(serveDir) : null;
const base = served ? served.origin + opt("path", "/") : opt("url", null);
if (!base) {
  console.error("Give --serve DIR or --url URL");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

// Software WebGL so three.js and WebGL2 canvases render on a machine without a GPU.
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--hide-scrollbars"],
});
const problems = [];
const report = { url: base, shots: [], console: [], axe: null, focus: null };

try {
  for (const [width, height] of viewports) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      reducedMotion: flag("reduced-motion") ? "reduce" : "no-preference",
      hasTouch: width < 600,
      isMobile: width < 600,
    });
    const page = await context.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") report.console.push(`[${width}] ${m.text()}`);
    });
    page.on("pageerror", (e) => report.console.push(`[${width}] pageerror: ${e.message}`));
    await page.goto(base, { waitUntil: "load", timeout: 60000 });
    await page.waitForTimeout(wait);
    if (opt("eval", null)) {
      await page.evaluate(opt("eval"));
      await page.waitForTimeout(wait);
    }
    const tag = `${name}-${width}${flag("reduced-motion") ? "-reduced" : ""}`;
    const selector = opt("selector", null);
    for (const fraction of scrolls) {
      await page.evaluate((f) => window.scrollTo(0, Math.round((document.documentElement.scrollHeight - window.innerHeight) * f)), fraction);
      await page.waitForTimeout(fraction === 0 ? 200 : wait);
      const file = join(outDir, `${tag}-s${String(Math.round(fraction * 100)).padStart(3, "0")}.png`);
      if (selector) await page.locator(selector).first().screenshot({ path: file });
      else await page.screenshot({ path: file });
      report.shots.push(file);
    }
    if (flag("full")) {
      await page.evaluate(() => window.scrollTo(0, 0));
      const file = join(outDir, `${tag}-full.png`);
      await page.screenshot({ path: file, fullPage: true });
      report.shots.push(file);
    }
    if (flag("axe") && width === viewports[0][0]) {
      const { AxeBuilder } = await import("@axe-core/playwright");
      await page.evaluate(() => window.scrollTo(0, 0));
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      report.axe = results.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, first: v.nodes[0]?.target?.join(" ") }));
      writeFileSync(join(outDir, "axe.json"), JSON.stringify(results.violations, null, 2));
    }
    const tabs = Number(opt("tab", "0"));
    if (tabs > 0 && width === viewports[0][0]) {
      await page.evaluate(() => window.scrollTo(0, 0));
      report.focus = [];
      for (let i = 0; i < tabs; i++) {
        await page.keyboard.press("Tab");
        report.focus.push(
          await page.evaluate(() => {
            const el = document.activeElement;
            if (!el || el === document.body) return "(body)";
            const style = getComputedStyle(el);
            const ring = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0 ? "outline" : style.boxShadow !== "none" ? "shadow" : "NO VISIBLE FOCUS STYLE";
            const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || "").trim().replace(/\s+/g, " ").slice(0, 50);
            return `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${label}" [${ring}]`;
          }),
        );
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  served?.server.close();
}

console.log(`Saved ${report.shots.length} screenshot(s) to ${outDir}`);
for (const s of report.shots) console.log("  " + s);
if (report.console.length) {
  problems.push(`${report.console.length} console/page error(s)`);
  console.log("Console and page errors:");
  for (const c of [...new Set(report.console)].slice(0, 20)) console.log("  " + c);
} else console.log("No console or page errors.");
if (report.axe) {
  if (report.axe.length) {
    problems.push(`${report.axe.length} axe violation type(s)`);
    console.log("axe violations (automated checks find only some accessibility problems):");
    for (const v of report.axe) console.log(`  ${v.impact ?? "?"}  ${v.id}  x${v.nodes}  ${v.help}  e.g. ${v.first}`);
  } else console.log("axe: no violations found by automated rules (this is not a conformance claim).");
}
if (report.focus) {
  console.log("Tab order:");
  report.focus.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
}
writeFileSync(join(outDir, `${name}-report.json`), JSON.stringify(report, null, 2));
if (flag("strict") && problems.length) {
  console.error("FAILED: " + problems.join("; "));
  process.exit(1);
}
