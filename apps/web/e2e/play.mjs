#!/usr/bin/env node
// Plays the game from the landing screen to a restored district with the keyboard only, in a real
// browser: once in each view, once at 320 px wide and once with the text at 200%. On the way it checks
// that focus lands on each new screen's heading, runs axe on every screen, and checks that no screen
// needs sideways scrolling. At the end it compares the engine's state hashes between all the runs.
//
//   pnpm --filter @aftermath/web build && node apps/web/e2e/play.mjs [--shots DIR] [--designs all|a,b]
//
// The four standard runs play the default design with the design lab switched off. A fifth plays with
// the lab's bar on the page, to prove the bar does not get in the keyboard's way. --designs plays the
// walk again in each named design (wide and at 320 px), which is how a design's contrast and reflow
// are checked. The first run also saves the session at every screen to e2e/states, for shots.mjs.
//
// Exit code 1 when a step cannot be reached by keyboard, a check fails, the page logs an error, or the
// two views disagree. Axe findings are printed and written to the report; they fail the run with --strict.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const shots = resolve(arg("shots", resolve(here, "../shots/e2e")));
const strict = process.argv.includes("--strict");
const states = resolve(here, "states");
mkdirSync(shots, { recursive: true });
mkdirSync(states, { recursive: true });
// The design ids, read from the registry so this file never falls behind it.
const allDesigns = [...readFileSync(resolve(here, "../src/designs/index.ts"), "utf8").matchAll(/\{ id: "([a-z-]+)"/g)].map((m) => m[1]);
const wanted = arg("designs", "");
const designs = wanted === "all" ? allDesigns.slice(1) : wanted.split(",").filter(Boolean);
for (const d of designs) if (!allDesigns.includes(d)) throw new Error(`unknown design "${d}". Known: ${allDesigns.join(", ")}`);

const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { tag: "body", name: "" };
    const text = el.getAttribute("aria-label") ?? el.labels?.[0]?.innerText ?? el.innerText ?? "";
    return { tag: el.tagName.toLowerCase(), name: text.trim().replace(/\s+/g, " ") };
  });

/** Press Tab until the focused control's name matches. Proves the control is reachable by keyboard. */
async function tabTo(page, pattern) {
  const passed = [];
  for (let i = 0; i < 300; i++) {
    await page.keyboard.press("Tab");
    const f = await focused(page);
    if (pattern.test(f.name)) return f;
    passed.push(f.name.slice(0, 40));
  }
  throw new Error(`the keyboard could not reach ${pattern}. Passed: ${[...new Set(passed)].join(" | ")}`);
}
const press = async (page, pattern, key = "Enter") => {
  await tabTo(page, pattern);
  await page.keyboard.press(key);
};
const fill = async (page, pattern, value) => {
  await tabTo(page, pattern);
  await page.keyboard.press("Control+A");
  await page.keyboard.type(String(value));
};
const focusIs = (page, tag, pattern) =>
  page
    .waitForFunction(([t, src]) => document.activeElement?.tagName === t && new RegExp(src).test(document.activeElement.textContent ?? ""), [tag.toUpperCase(), pattern.source], { timeout: 5000 })
    .catch(async () => {
      const f = await focused(page);
      throw new Error(`expected focus on <${tag}> ${pattern}, found <${f.tag}> "${f.name}"`);
    });

async function play(browser, origin, { name: run, view, width = 1280, text = null, query = "lab=off", save = false }) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  const axe = [];
  const sideways = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(`page error: ${e.message}`));
  const look = async (name) => {
    // A dialog fades in; axe measuring mid-fade reports contrast that the finished screen does not have.
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    for (const v of r.violations) axe.push({ screen: name, id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, first: v.nodes[0]?.target?.join(" ") });
    // Reflow: a screen must fit its width. Data tables scroll inside themselves and are not counted.
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) sideways.push(`${name} is ${over}px wider than the window`);
    await page.screenshot({ path: resolve(shots, `${run}-${name}.png`), fullPage: true });
    if (save) writeFileSync(resolve(states, `${name}.json`), `${JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1"))), null, 1)}\n`);
  };
  const screen = async (heading, name) => {
    await focusIs(page, "h1", heading);
    await look(name);
  };
  const harvestPlan = async (water, compost) => {
    for (const [i, name] of ["Terrace A", "Terrace B", "Lowland C"].entries()) {
      await fill(page, new RegExp(`^Water for ${name}$`), water[i]);
      if (compost[i]) await fill(page, new RegExp(`^Compost for ${name}$`), compost[i]);
    }
  };

  await page.goto(`${origin}/?${query}`, { waitUntil: "load" });
  await look("landing");
  await press(page, /^Begin$/);
  await screen(/How do you want to work/, "access");
  if (view === "structured") {
    await tabTo(page, /^3D scene/);
    await page.keyboard.press("ArrowDown");
  }
  if (text) {
    await tabTo(page, /^Text size/);
    await page.keyboard.type(text); // typing in a closed select picks the option that starts with it
    await look("access-large-text");
  }
  await press(page, /^Continue$/);
  await screen(/Awakening/, "awakening");
  await press(page, /^Skip the opening$/);
  await screen(/Research terminal/, "terminal");
  await press(page, /^Go to the city$/);
  await screen(/The city/, "city");
  await press(page, /^Enter Fields$/);

  // First season, as the scripted "equal shares" learner plays it: everything split three ways.
  await screen(/Harvest: the dry terraces/, "crisis-plan");
  await harvestPlan([333, 333, 334], [5, 5, 5]);
  await fill(page, /^Total harvest$/, 1900);
  await press(page, /^Record prediction$/);
  await press(page, /^Run the season$/);
  await focusIs(page, "h2", /The season is over/);
  await look("crisis-outcome");
  await press(page, /^See what Archive noticed$/);

  await screen(/Archive's review/, "review");
  const suggested = await page.locator('[data-walk="suggested"]').first().innerText();
  await press(page, /^Start this$/);
  await screen(/./, "lab-predict");
  await tabTo(page, /^4, 4 and 4/);
  await page.keyboard.press("ArrowDown");
  await press(page, /^Lock in my prediction$/);
  await page.waitForSelector('[data-walk="bench"]');
  await look("lab-bench");
  await press(page, /^Back to Archive's review$/);
  await screen(/Archive's review/, "review-after-lab");

  // Echo: branch from the finished plan, share by need with compost on the short terrace, compare.
  await press(page, /^Go back and change one decision$/);
  await screen(/^Echo$/, "echo");
  await press(page, /^Branch from here: Predicted total harvest/);
  await screen(/Harvest: the dry terraces/, "what-if");
  await press(page, /^Clear the plan$/);
  await harvestPlan([200, 300, 500], [0, 15, 0]);
  await press(page, /^Run the season$/);
  await focusIs(page, "h2", /The season is over/);
  await press(page, /^Back to Echo$/);
  await screen(/^Echo$/, "echo-compare");
  const compared = await page.locator('[data-walk="compare"]').count();
  await press(page, /^Return to your own season$/);
  await screen(/Archive's review/, "review-after-echo");

  // The drought season, on your own.
  await press(page, /^Go on to the drought season$/);
  await screen(/Harvest retry: drought season/, "retry-plan");
  await harvestPlan([160, 240, 400], [0, 10, 0]);
  await press(page, /^Run the season$/);
  await focusIs(page, "h2", /The season is over/);
  await look("retry-outcome");
  await press(page, /^Go to the transfer problems$/);

  await screen(/The same ideas, somewhere else/, "transfer");
  await fill(page, /^Vaccine fridge$/, 10);
  await fill(page, /^Lights$/, 20);
  await fill(page, /^Water pump$/, 50);
  await press(page, /^Check answer$/);
  await fill(page, /^Your answer$/, 120);
  await press(page, /^Check answer$/);
  await look("transfer-answered");
  await press(page, /^See the district$/);
  await screen(/Fields is restored/, "restored");
  await press(page, /^Back to the city$/);
  await screen(/The city/, "city-restored");

  // An overlay: opens over the screen, traps focus, closes on Escape and gives focus back.
  await press(page, /^Mirror$/);
  await page.waitForFunction(() => document.activeElement?.closest("dialog[open]") !== null);
  await look("mirror");
  await page.keyboard.press("Escape");
  await focusIs(page, "button", /^Mirror$/);

  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));
  await context.close();
  return {
    run,
    view,
    sideways,
    suggested,
    compared,
    phase: session.phase,
    hashes: session.attempts.map((a) => [a.id, a.hash]),
    evidence: session.observations.map((o) => [o.id, o.outcome ?? o.correct, o.assisted, o.independent]),
    errors,
    axe,
  };
}

const { origin, close } = await serve(resolve(here, "../dist"));
// Software WebGL, so the 3D view renders on a machine without a GPU.
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const problems = [];
let runs = [];
try {
  for (const run of [
    { name: "structured", view: "structured", save: true },
    { name: "3d", view: "3d" },
    { name: "narrow", view: "structured", width: 320 },
    { name: "large-text", view: "structured", text: "200" },
    { name: "with-lab", view: "structured", query: "lab=open" },
    ...designs.flatMap((d) => [
      { name: `design-${d}`, view: "structured", query: `lab=off&design=${d}` },
      { name: `design-${d}-narrow`, view: "structured", width: 320, query: `lab=off&design=${d}` },
    ]),
  ])
    runs.push(await play(browser, origin, run));
} catch (e) {
  problems.push(e.message);
} finally {
  await browser.close();
  close();
}

for (const r of runs) {
  if (r.errors.length) problems.push(`${r.run}: the page logged ${r.errors.length} error(s): ${r.errors[0]}`);
  if (r.phase !== "world") problems.push(`${r.run}: ended in phase ${r.phase}`);
  if (!/Ratio blocks/.test(r.suggested)) problems.push(`${r.run}: after equal shares Archive suggested "${r.suggested}", expected the ratio blocks lab`);
  if (r.compared !== 1) problems.push(`${r.run}: Echo did not show the comparison`);
  if (r.evidence.some(([id]) => /echo/.test(id))) problems.push(`${r.run}: a what-if was recorded as evidence`);
  for (const s of r.sideways) problems.push(`${r.run}: ${s}`);
  if (strict && r.axe.length) problems.push(`${r.run}: axe reported ${r.axe.length} finding(s)`);
  // Same commands, same state: every run must end with the hashes and the evidence of the first.
  if (JSON.stringify(r.hashes) !== JSON.stringify(runs[0].hashes)) problems.push(`${r.run}: state hashes differ from ${runs[0].run}: ${JSON.stringify(r.hashes)}`);
  if (JSON.stringify(r.evidence) !== JSON.stringify(runs[0].evidence)) problems.push(`${r.run}: the evidence recorded differs from ${runs[0].run}`);
}
const report = { ok: problems.length === 0, problems, runs };
writeFileSync(resolve(shots, "report.json"), JSON.stringify(report, null, 2));
for (const r of runs) {
  console.log(`${r.run}: finished in phase ${r.phase}; hashes ${r.hashes.map(([id, h]) => `${id}=${h}`).join(", ")}; ${r.evidence.length} observations; ${r.errors.length} page errors; ${r.axe.length} axe findings`);
  for (const v of r.axe) console.log(`  axe [${v.screen}] ${v.id} (${v.impact}): ${v.help} x${v.nodes} at ${v.first}`);
}
console.log(problems.length ? `FAILED\n- ${problems.join("\n- ")}` : `PASSED: ${runs.length} runs completed by keyboard with equal state hashes`);
process.exit(problems.length ? 1 : 0);
