#!/usr/bin/env node
// A smoke test of the published game: it opens, every file loads, each district's 3D scene draws, a season runs,
// and the progress is there after a reload.
//   node apps/web/e2e/live.mjs https://tah00r.github.io/aftermath/ [--shot FILE]
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const url = process.argv[2];
if (!url?.startsWith("http")) throw new Error("Give the address of the published game.");
const shot = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : null;
const problems = [];
const check = (ok, what) => void (console.log(`${ok ? "ok  " : "FAIL"} ${what}`), ok || problems.push(what));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function open(state) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("response", (r) => r.status() >= 400 && !r.url().endsWith("/favicon.ico") && problems.push(`${r.status()} for ${r.url()}`));
  if (state) {
    const save = JSON.parse(readFileSync(resolve(import.meta.dirname, `states/${state}.json`), "utf8"));
    save.prefs = { ...save.prefs, renderer: "3d", reducedMotion: true };
    await page.addInitScript((x) => localStorage.getItem("aftermath.session.v1") ?? localStorage.setItem("aftermath.session.v1", x), JSON.stringify(save));
  }
  await page.goto(url);
  return { context, page, button: (name) => page.getByRole("button", { name, exact: true }) };
}
try {
  const first = await open();
  check((await first.page.getByRole("button", { name: /^Begin/ }).count()) === 1, "a new visitor sees the title and Begin");
  await first.context.close();
  for (const district of ["Fields", "Foundry", "Exchange"]) {
    const { context, page, button } = await open("city");
    await button("Continue").click();
    await page.getByRole("button", { name: new RegExp(`^(Enter|Return to) ${district}$`) }).click();
    await page.locator(".shell canvas").waitFor({ timeout: 20000 });
    check(true, `${district}: the 3D scene opens`);
    await context.close();
  }
  const { page, button } = await open("crisis-plan");
  await button("Continue").click();
  await page.locator(".shell canvas").waitFor({ timeout: 20000 });
  await button("Run the season").click();
  await page.getByText("Season over").first().waitFor({ timeout: 15000 });
  const hash = () => page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")).attempts[0].hash);
  const before = await hash();
  if (shot) await page.screenshot({ path: shot });
  await page.reload();
  await button("Continue").waitFor();
  check((await hash()) === before, "a season runs, and is still there after a reload");
  for (const file of ["licences/libraries.md", "licences/typefaces.txt"]) check((await page.request.get(new URL(file, url).href)).ok(), `${file} is served`);
} catch (e) {
  problems.push(e.message.split("\n")[0]);
}
await browser.close();
console.log(problems.length ? `FAILED\n- ${problems.join("\n- ")}` : `PASSED: ${url}`);
process.exit(problems.length ? 1 : 0);
