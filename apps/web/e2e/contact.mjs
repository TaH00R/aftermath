#!/usr/bin/env node
// One picture that compares the plans "equal shares" and "by need" at the start, middle and end of the Harvest season.
//   node apps/web/e2e/contact.mjs [--out FILE]
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const i = process.argv.indexOf("--out");
const out = resolve(i >= 0 ? process.argv[i + 1] : resolve(here, "../shots/contact.png"));
const { origin, close } = await serve(resolve(here, "../dist"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const cells = await Promise.all(
  ["equal", "need"].flatMap((plan) =>
    [0, 5, 10].map(async (tick) => {
      const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
      page.on("pageerror", (e) => ((process.exitCode = 1), console.log(`page error: ${e.message}`)));
      await page.goto(`${origin}/?scene=crisis&scenario=harvest&plan=${plan}&tick=${tick}&motion=reduced&bare=1`);
      await page.locator(".am3-scene canvas").waitFor();
      await page.waitForTimeout(1500);
      const png = (await page.screenshot()).toString("base64");
      await page.close();
      return `<figure><img src="data:image/png;base64,${png}"><figcaption>${plan === "equal" ? "Equal shares" : "By need"}, step ${tick}</figcaption></figure>`;
    }),
  ),
);
const sheet = await browser.newPage({ viewport: { width: 1950, height: 900 } });
await sheet.setContent(`<style>body{margin:0;display:grid;align-content:start;grid-template-columns:repeat(3,1fr);gap:6px;font:18px sans-serif}figure{margin:0}img{width:100%;display:block}figcaption{padding:4px 8px}</style>${cells.join("")}`);
await sheet.screenshot({ path: out, fullPage: true });
await browser.close();
close();
console.log(out);
