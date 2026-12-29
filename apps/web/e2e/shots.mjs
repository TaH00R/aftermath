#!/usr/bin/env node
// Screenshots of any screen in any design, without playing the game to get there. Each screen is opened
// from a saved session in e2e/states (written by play.mjs, one per screen of the walk).
//
//   pnpm --filter @aftermath/web build
//   node apps/web/e2e/shots.mjs --states crisis-plan,review --designs instrument,notebook --widths 1280,390 --out shots/mine
//
//   --states   names from e2e/states, or "all" (default: all). "landing", "specimen" and "kit" need no saved session.
//   --designs  design ids, or "all" (default: instrument)
//   --widths   viewport widths in px (default: 1280)
//   --vs ID    split the screen with a second design, as the lab's Compare does
//   --lab      leave the design lab's bar on the page (default: off, so it does not cover the screen)
//   --open X   open an overlay after the screen loads: mirror, settings or about
//   --press B  press the button named B after the screen loads, e.g. "Enter Foundry|Close mission" for two
//   --quality full|light  force the 3D setting; --wait MS  time for a 3D scene to settle (default 4000 with --renderer 3d)
//   --view     capture the first viewport only, not the whole page
//   --contrast high, --text 2, --renderer 3d|structured: add a setting on top of the saved ones
//   --axe      run axe on each capture and print what it finds
//   --out DIR  where the PNGs go (default: apps/web/shots/states)
//
// Files are named <state>--<design>--<width>.png. Exit code 1 when a page logs an error.
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const flag = (name) => process.argv.includes(`--${name}`);
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const list = (name, fallback) => arg(name, fallback).split(",").filter(Boolean);

const stateDir = resolve(here, "states");
const saved = existsSync(stateDir) ? readdirSync(stateDir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : [];
const allDesigns = [...readFileSync(resolve(here, "../src/designs/index.ts"), "utf8").matchAll(/\{ id: "([a-z-]+)"/g)].map((m) => m[1]);
const states = arg("states", "all") === "all" ? ["landing", ...saved.filter((s) => s !== "landing")] : list("states");
const designs = arg("designs", "instrument") === "all" ? allDesigns : list("designs", "instrument");
const widths = list("widths", "1280").map(Number);
const out = resolve(arg("out", resolve(here, "../shots/states")));
const vs = arg("vs", "");
const overlay = arg("open", "");
mkdirSync(out, { recursive: true });
for (const d of [...designs, ...(vs ? [vs] : [])]) if (!allDesigns.includes(d)) throw new Error(`unknown design "${d}". Known: ${allDesigns.join(", ")}`);
const PAGES = ["landing", "specimen", "kit"];
for (const s of states) if (!PAGES.includes(s) && !saved.includes(s)) throw new Error(`no saved state "${s}". Known: ${[...PAGES, ...saved].join(", ")}`);

const { origin, close } = await serve(resolve(here, "../dist"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;
try {
  for (const state of states)
    for (const design of designs)
      for (const width of widths) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await context.newPage();
        const errors = [];
        page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
        const session = PAGES.includes(state) ? null : JSON.parse(readFileSync(resolve(stateDir, `${state}.json`), "utf8"));
        if (session) {
          if (arg("contrast", "") === "high") session.prefs.highContrast = true;
          if (arg("text", "")) session.prefs.textScale = Number(arg("text"));
          if (arg("renderer", "")) session.prefs.renderer = arg("renderer");
          await context.addInitScript((s) => localStorage.setItem("aftermath.session.v1", s), JSON.stringify(session));
        }
        const query = new URLSearchParams({ design, lab: flag("lab") ? "open" : "off", ...(vs ? { vs } : {}), ...(arg("quality", "") ? { quality: arg("quality") } : {}) });
        await page.goto(`${origin}/?${state === "kit" || state === "specimen" ? `${state}&` : ""}${query}`, { waitUntil: "load" });
        // A saved session is offered from the landing screen, never resumed silently.
        if (session && session.phase !== "landing") await page.getByRole("button", { name: /^Continue/ }).click();
        if (overlay) await page.getByRole("button", { name: new RegExp(`^${overlay}$`, "i") }).click();
        for (const name of arg("press", "").split("|").filter(Boolean)) await page.getByRole("button", { name, exact: true }).click();
        // Every screen has a heading; a page that is loaded on demand has it a moment later.
        await page.waitForSelector("h1", { timeout: 10000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(Number(arg("wait", arg("renderer", "") === "3d" ? "4000" : "150"))); // a 3D scene needs a moment for its first frames
        const press = arg("press", "").split("|")[0].toLowerCase().replace(/\W+/g, "-");
        const name = `${state}${overlay ? `+${overlay}` : ""}${press ? `+${press}` : ""}--${design}${vs ? `-vs-${vs}` : ""}--${width}`;
        await page.screenshot({ path: resolve(out, `${name}.png`), fullPage: !flag("view") });
        const notes = [];
        if (flag("axe")) {
          const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          for (const v of r.violations) notes.push(`axe ${v.id} (${v.impact}) x${v.nodes.length} at ${v.nodes[0]?.target?.join(" ")}`);
        }
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) notes.push(`${over}px wider than the window`);
        for (const e of errors) notes.push(`error: ${e}`);
        failed += errors.length;
        console.log(`${name}.png${notes.length ? `\n  ${notes.join("\n  ")}` : ""}`);
        await context.close();
      }
} finally {
  await browser.close();
  close();
}
process.exit(failed ? 1 : 0);
