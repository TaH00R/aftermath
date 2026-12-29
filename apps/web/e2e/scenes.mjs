#!/usr/bin/env node
// Pictures of the 3D scenes straight from the review page (`?scene`), for looking at the art without playing.
//
//   pnpm --filter @aftermath/web build
//   node apps/web/e2e/scenes.mjs --out shots/scenes [--width 1600 --height 900] [--wait 6000] [--only world,harvest]
//
// Each picture is a named address below. Exit code 1 when a page logs an error.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

const SHOTS = {
  models: "scene=models",
  "world-damaged": "scene=world&all=damaged",
  "world-mixed": "scene=world&fields=restored&foundry=stabilizing&exchange=damaged&nexus=dormant",
  "world-restored": "scene=world&all=restored",
  "harvest-plan": "scene=crisis&scenario=harvest&plan=none&tick=0",
  "harvest-equal-mid": "scene=crisis&scenario=harvest&plan=equal&tick=5",
  "harvest-equal-end": "scene=crisis&scenario=harvest&plan=equal&tick=10",
  "harvest-need-end": "scene=crisis&scenario=harvest&plan=need&tick=10",
  "foundry-plan": "scene=crisis&scenario=blackout&plan=none&tick=0",
  "foundry-need-mid": "scene=crisis&scenario=blackout&plan=need&tick=3",
  "foundry-over-end": "scene=crisis&scenario=blackout&plan=over&tick=6",
  "exchange-need-mid": "scene=crisis&scenario=exchange&plan=need&tick=3",
};

const only = arg("only", "").split(",").filter(Boolean);
const names = Object.keys(SHOTS).filter((n) => !only.length || only.some((o) => n.startsWith(o)));
const width = Number(arg("width", "1600"));
const height = Number(arg("height", "900"));
const wait = Number(arg("wait", "6000"));
const out = resolve(arg("out", resolve(here, "../shots/scenes")));
mkdirSync(out, { recursive: true });

const { origin, close } = await serve(resolve(here, "../dist"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;
try {
  await Promise.all(
    names.map(async (name) => {
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.goto(`${origin}/?${SHOTS[name]}&motion=reduced&bare=1&quality=full`);
      await page.waitForSelector("canvas", { timeout: 60_000 });
      await page.waitForTimeout(wait);
      await page.screenshot({ path: resolve(out, `${name}.png`) });
      if (errors.length) {
        failed++;
        console.log(`${name}: ${errors.join(" | ")}`);
      } else console.log(`${name}: ok`);
      await page.close();
    }),
  );
} finally {
  await browser.close();
  await close();
}
process.exit(failed ? 1 : 0);
