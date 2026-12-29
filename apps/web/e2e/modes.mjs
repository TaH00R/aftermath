#!/usr/bin/env node
// Every screen in the ways of working that change how it looks: high contrast, forced colours, 200% text, a 320 px
// window, and a browser without WebGL. For each it runs axe and checks that nothing is wider than the window, that
// every control in reach of Tab shows its focus, and that no control is smaller than 24 px.
//   node apps/web/e2e/modes.mjs [--only MODE,...] [--shots DIR]
import { mkdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const arg = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const shots = resolve(arg("shots", resolve(here, "../shots/modes")));
mkdirSync(shots, { recursive: true });

const SCREENS = ["access", "awakening", "terminal", "city-restored", "crisis-plan", "crisis-outcome", "review", "lab-predict", "lab-bench", "echo-compare", "transfer", "restored"];
const MODES = {
  "contrast-3d": { prefs: { renderer: "3d", highContrast: true } },
  "contrast-notebook": { prefs: { renderer: "structured", highContrast: true, enhancedFocus: true } },
  "forced-3d": { prefs: { renderer: "3d" }, forced: true },
  "forced-notebook": { prefs: { renderer: "structured" }, forced: true },
  "text-200-3d": { prefs: { renderer: "3d", textScale: 2, lineSpacing: "loose" } },
  "narrow-3d": { prefs: { renderer: "3d" }, width: 320 },
  "narrow-text-200": { prefs: { renderer: "structured", textScale: 2 }, width: 320 },
  "no-webgl": { prefs: { renderer: "3d" }, blind: true },
};
const only = arg("only", "").split(",").filter(Boolean);
const unknown = only.filter((m) => !(m in MODES));
if (unknown.length) throw new Error(`no such mode: ${unknown.join(", ")}. Modes: ${Object.keys(MODES).join(", ")}`);
const problems = [];
let looked = 0;

async function look(browser, origin, modeName, screen) {
  const mode = MODES[modeName];
  const where = `${modeName} ${screen}`;
  const saved = JSON.parse(readFileSync(resolve(here, `states/${screen}.json`), "utf8"));
  saved.prefs = { ...saved.prefs, reducedMotion: true, ...mode.prefs };
  const context = await browser.newContext({ viewport: { width: mode.width ?? 1280, height: 900 }, forcedColors: mode.forced ? "active" : "none" });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${where}: page error: ${e.message}`));
  await context.addInitScript((x) => localStorage.setItem("aftermath.session.v1", x), JSON.stringify(saved));
  if (mode.blind) await context.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };
  });
  await page.goto(`${origin}/?lab=off`);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#main h1").first().waitFor();
  if (mode.prefs.renderer === "3d" && !mode.blind && /^(city|crisis|awak)/.test(screen)) await page.locator(".am3-scene canvas").waitFor();
  if (mode.blind && (await page.locator(".am3-scene").count())) problems.push(`${where}: a 3D scene was opened without WebGL`);
  await page.waitForTimeout(300);
  const axe = await new AxeBuilder({ page }).setLegacyMode().withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  for (const v of axe.violations) problems.push(`${where}: axe ${v.id} x${v.nodes.length} at ${v.nodes[0]?.target?.join(" ")}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) problems.push(`${where}: ${wide}px wider than the window`);
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const ring = [el, ...(el.labels ?? []), el.parentElement, el.closest("label")].filter(Boolean).some((x) => {
        const s = getComputedStyle(x);
        return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1) || (x === el && s.boxShadow !== "none");
      });
      const r = (el.closest("label") ?? el).getBoundingClientRect();
      // Something else on top of the whole control hides where the keyboard is.
      const own = el.getBoundingClientRect();
      const spots = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]].map(([a, b]) => document.elementFromPoint(own.x + own.width * a, own.y + own.height * b));
      const covered = own.width > 2 && spots.every((x) => x && !el.contains(x) && !x.contains(el) && !(el.closest("label") ?? el).contains(x));
      el.dataset.seen ??= String(Math.random());
      return { key: el.dataset.seen, name: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40) || el.id || el.tagName, tag: el.tagName, ring, covered, by: spots[0]?.className?.toString().slice(0, 40), w: r.width, h: r.height };
    });
    if (!f || seen.has(f.key)) break;
    seen.add(f.key);
    if (f.covered) problems.push(`${where}: "${f.name}" is covered by "${f.by}" while it has the focus`);
    if (!f.ring) problems.push(`${where}: no visible focus on "${f.name}" (${f.tag})`);
    if ((f.w < 24 || f.h < 24) && f.tag !== "A") problems.push(`${where}: "${f.name}" is ${Math.round(f.w)} x ${Math.round(f.h)} px`);
  }
  if (seen.size === 0) problems.push(`${where}: Tab reaches nothing`);
  await page.screenshot({ path: resolve(shots, `${modeName}-${screen}.png`) });
  await context.close();
  looked++;
}

const { origin, close } = await serve(resolve(here, "../dist"));
const queue = Object.keys(MODES).filter((m) => only.length === 0 || only.includes(m)).flatMap((m) => SCREENS.map((s) => [m, s])).values();
const worker = async () => {
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  for (const [m, s] of queue) await look(browser, origin, m, s).catch((e) => problems.push(`${m} ${s}: ${e.message.split("\n")[0]}`));
  await browser.close();
};
await Promise.all(Array.from({ length: Math.min(5, Math.max(1, Math.floor(availableParallelism() / 2))) }, worker));
close();
console.log(problems.length ? `FAILED\n- ${[...new Set(problems)].join("\n- ")}` : `PASSED: ${looked} screens in ${looked / SCREENS.length} modes`);
process.exit(problems.length ? 1 : 0);
