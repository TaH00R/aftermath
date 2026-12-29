#!/usr/bin/env node
// What happens when something breaks: the graphics context is lost, the scene's code does not load, the save is
// damaged, or the page is closed in the middle of a run. It also counts what each scene costs to load and to draw.
//   node apps/web/e2e/faults.mjs
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const problems = [];
const check = (ok, what) => void (ok ? console.log(`ok   ${what}`) : (problems.push(what), console.log(`FAIL ${what}`)));
const state = (name) => {
  const s = JSON.parse(readFileSync(resolve(here, `states/${name}.json`), "utf8"));
  s.prefs = { ...s.prefs, renderer: "3d", reducedMotion: true };
  return s;
};
const { origin, close } = await serve(resolve(here, "../dist"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(save, { block, count } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((x) => localStorage.getItem("aftermath.session.v1") ?? localStorage.setItem("aftermath.session.v1", x), typeof save === "string" ? save : JSON.stringify(save));
  if (count)
    await page.addInitScript(() => {
      window.drawn = { calls: 0, triangles: 0 };
      for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
        const real = WebGL2RenderingContext.prototype[name];
        WebGL2RenderingContext.prototype[name] = function (...a) {
          window.drawn.calls++;
          window.drawn.triangles += ((name.startsWith("drawArrays") ? a[2] : a[1]) / 3) * (name.endsWith("Instanced") ? a[a.length - 1] : 1);
          return real.apply(this, a);
        };
      }
    });
  if (block) await page.route(block, (r) => r.abort());
  const bytes = { total: 0 };
  // Sizes as the server sends them here: files on disk, not compressed.
  page.on("response", (r) => {
    const file = new URL(r.url()).pathname;
    if (r.url().startsWith(origin)) bytes.total += statSync(resolve(here, `../dist${file === "/" ? "/index.html" : file}`), { throwIfNoEntry: false })?.size ?? 0;
  });
  await page.goto(`${origin}/?lab=off`);
  return { context, page, errors, bytes, button: (name) => page.getByRole("button", { name, exact: true }) };
}
const saveOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));

async function contextLoss() {
  const { context, page, button } = await open(state("crisis-plan"));
  await button("Continue").click();
  await page.locator(".am3-scene canvas").waitFor();
  await page.waitForTimeout(800);
  const before = (await saveOf(page)).attempts[0].hash;
  await page.evaluate(() => (window.ext = document.querySelector(".am3-scene canvas").getContext("webgl2").getExtension("WEBGL_lose_context")).loseContext());
  await page.getByText("The 3D view stopped. In words, it showed this.").waitFor({ timeout: 5000 });
  check(true, "a lost graphics context is replaced by the scene in words");
  await button("Open the Notebook").click();
  await page.getByRole("heading", { name: "Your plan" }).waitFor();
  check((await saveOf(page)).attempts[0].hash === before, "the Notebook opens from there with the same plan");
  await button("Open the 3D scene").click();
  await page.locator(".am3-scene canvas").waitFor();
  check((await page.getByText("The 3D view stopped.").count()) === 0, "and the scene can be opened again");
  await context.close();
}

async function noScene(screen, words) {
  const { context, page, button } = await open(state(screen), { block: /(CrisisScene|WorldScene|labels|props)-.*\.js/ });
  await button("Continue").click();
  await page.waitForTimeout(1500);
  const text = await page.locator("#main").innerText().catch(() => "");
  check(words.test(text), `${screen}: with the scene's code missing, the screen still works`);
  check((await saveOf(page)).attempts.length === state(screen).attempts.length, `${screen}: and the progress is kept`);
  await context.close();
}

async function badSaves() {
  const good = state("crisis-outcome");
  for (const [what, save] of [["cut off in the middle", JSON.stringify(good).slice(0, 900)], ["not a session", '{"hello":1}'], ["with a changed command", JSON.stringify({ ...good, attempts: good.attempts.map((a) => ({ ...a, branches: a.branches.map((b) => ({ ...b, actions: [{ type: "nonsense" }, ...b.actions] })) })) })]]) {
    const { context, page, errors } = await open(save);
    await page.locator("h1").first().waitFor({ timeout: 5000 }).catch(() => {});
    const buttons = await page.getByRole("button", { name: /^(Play|Continue)$/ }).count();
    if (buttons) await page.getByRole("button", { name: /^(Play|Continue)$/ }).first().click();
    await page.waitForTimeout(300);
    check(buttons === 1 && errors.length === 0 && (await page.locator("#main h1").count()) === 1, `a save that is ${what} does not stop the game${errors[0] ? `: ${errors[0]}` : ""}`);
    await context.close();
  }
}

async function midRun() {
  const { context, page, button } = await open(state("crisis-plan"));
  await button("Continue").click();
  await page.locator(".am3-scene canvas").waitFor();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: /^Step/ }).click();
  const before = (await saveOf(page)).attempts[0];
  await page.reload();
  await button("Continue").click();
  await page.getByText("Step 3 of 10").first().waitFor({ timeout: 5000 });
  check((await saveOf(page)).attempts[0].hash === before.hash, "a page closed in the middle of a run goes on from the same step");
  await context.close();
}

/** Go between the city and a crisis many times: scenes must let go of their graphics contexts and memory. */
async function backAndForth() {
  const { context, page, button, errors } = await open(state("city"));
  const warnings = [];
  page.on("console", (m) => /context/i.test(m.text()) && warnings.push(m.text()));
  await button("Continue").click();
  await page.locator(".city__map canvas").waitFor();
  // Graphics contexts still in memory: one per old canvas if something shared keeps its renderer alive.
  const cdp = await context.newCDPSession(page);
  const contexts = async () => {
    await page.waitForTimeout(2500); // three.js lets a renderer go a moment after its canvas
    await cdp.send("HeapProfiler.collectGarbage");
    const { result } = await cdp.send("Runtime.evaluate", { expression: "WebGL2RenderingContext.prototype", objectGroup: "count" });
    const { objects } = await cdp.send("Runtime.queryObjects", { prototypeObjectId: result.objectId, objectGroup: "count" });
    const n = (await cdp.send("Runtime.callFunctionOn", { objectId: objects.objectId, functionDeclaration: "function () { return this.length; }", returnByValue: true })).result.value;
    await cdp.send("Runtime.releaseObjectGroup", { objectGroup: "count" }); // what the console holds, it keeps alive
    return n;
  };
  for (let i = 0; i < 12; i++) {
    await page.getByRole("button", { name: /^(Enter|Return to) (Fields|Foundry|Exchange)$/ }).nth(i % 3).click();
    await page.locator(".shell canvas").waitFor();
    await button("City").click();
    await page.locator(".city__map canvas").waitFor();
  }
  const live = await contexts();
  check(errors.length === 0 && !warnings.some((w) => /too many/i.test(w)), `12 trips between city and crisis: no errors${warnings[0] ? ` (${warnings[0].slice(0, 90)})` : ""}`);
  check(live <= 2, `12 trips between city and crisis: ${live} graphics context${live === 1 ? "" : "s"} left in memory (at most 2)`);
  await context.close();
}

// Two tabs: playing on in one must not let the other, older one write over it later.
async function twoTabs() {
  const { context, page, button } = await open(state("city"));
  const other = await context.newPage();
  await other.goto(page.url());
  const loads = { page: 0, other: 0 };
  page.on("load", () => loads.page++);
  other.on("load", () => loads.other++);
  await other.getByRole("button", { name: "Continue", exact: true }).click();
  await other.getByRole("button", { name: /^(Enter|Return to) Fields$/ }).click();
  await other.locator(".shell canvas").waitFor();
  await page.waitForTimeout(4000);
  const newest = await other.evaluate(() => localStorage.getItem("aftermath.session.v1"));
  const after = await page.evaluate(() => localStorage.getItem("aftermath.session.v1"));
  check(loads.page === 1 && loads.other === 0 && after === newest && (await button("Continue").isVisible()), `two tabs: the older one reloads once and offers the newer save (reloads ${loads.page} and ${loads.other})`);
  await context.close();
}

async function cost(name, save, enter) {
  const { context, page, button, bytes } = await open(save, { count: true });
  await page.waitForLoadState("networkidle");
  const first = bytes.total;
  await button("Continue").click();
  if (enter) await button(enter).click();
  await page.locator(".am3-scene canvas").waitFor();
  await page.waitForTimeout(1500);
  // One frame: ask for one by turning the view, with the counters cleared.
  const frame = await page.evaluate(async () => {
    const turn = [...document.querySelectorAll(".am3-view button")].find((b) => b.getAttribute("aria-label") === "Turn the view right");
    const next = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.drawn = { calls: 0, triangles: 0 };
    turn.click();
    for (let i = 0; i < 10 && window.drawn.calls === 0; i++) await next();
    return window.drawn;
  });
  console.log(`cost ${name}: page ${(first / 1e6).toFixed(2)} MB, with the scene ${(bytes.total / 1e6).toFixed(2)} MB (uncompressed); at most ${frame.calls} draw calls and ${Math.round(frame.triangles).toLocaleString("en")} triangles for one change of view`);
  await context.close();
}

const jobs = [contextLoss, () => noScene("crisis-plan", /could not be loaded[\s\S]*Run the season/), () => noScene("city", /could not be loaded[\s\S]*Enter Fields/), badSaves, midRun, backAndForth, twoTabs, () => cost("city", state("city")), () => cost("Fields", state("city"), "Enter Fields"), () => cost("Foundry", state("city"), "Enter Foundry"), () => cost("Exchange", state("city"), "Enter Exchange")].values();
const worker = async () => {
  for (const job of jobs) await job().catch((e) => check(false, `${job.name || "a check"}: ${e.message.split("\n").slice(0, 2).join(" ")}`));
};
await Promise.all([worker(), worker(), worker()]);
await browser.close();
close();
console.log(problems.length ? `FAILED\n- ${problems.join("\n- ")}` : "PASSED: every failure leaves the game playable and the progress kept");
process.exit(problems.length ? 1 : 0);
