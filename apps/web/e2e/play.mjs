#!/usr/bin/env node
// Plays the game from the landing screen to a restored district with the keyboard only, in a real
// browser. Every district is played in both views and at 320 px wide; Fields also with the text at 200%
// and with the design lab's bar on the page. On the way it checks that focus lands on each new screen's
// heading, runs axe on every screen, and checks that no screen needs sideways scrolling. At the end it
// compares the engine's state hashes and the evidence between all the runs of a district.
//
//   pnpm --filter @aftermath/web build && node apps/web/e2e/play.mjs [--shots DIR] [--districts a,b]
//     [--designs all|a,b] [--only run,run] [--jobs N] [--save-states] [--strict]
//
// --designs plays Fields again in each named design (wide and at 320 px), which is how a design's
// contrast and reflow are checked. --jobs sets how many runs play at the same time (default 4).
// --save-states writes the session at every screen to e2e/states, for shots.mjs: use it when the
// session's shape or the walk changes. Without it the walk leaves no tracked file changed.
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
const saveStates = process.argv.includes("--save-states");
const jobs = Math.max(1, Number(arg("jobs", "4")) || 4);
const states = resolve(here, "states");
mkdirSync(shots, { recursive: true });
if (saveStates) mkdirSync(states, { recursive: true });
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
    .waitForFunction(([t, src]) => document.activeElement?.tagName === t && new RegExp(src).test(document.activeElement.textContent ?? ""), [tag.toUpperCase(), pattern.source], { timeout: 20000 })
    .catch(async () => {
      const f = await focused(page);
      throw new Error(`expected focus on <${tag}> ${pattern}, found <${f.tag}> "${f.name}"`);
    });

/** Pick a radio option: reach the group at its first option, then move down. */
const choose = async (page, first, down) => {
  await tabTo(page, first);
  for (let i = 0; i < down; i++) await page.keyboard.press("ArrowDown");
};
/** Pick from a closed select by typing the start of the option. */
const pick = async (page, label, text) => {
  await tabTo(page, label);
  await page.keyboard.type(text);
};

/** Run the season to its end. In the shell it plays step by step: speed it up once, and it stays fast. */
const runSeason = async (page) => {
  await press(page, /^Run the (season|night)$/);
  const fast = page.locator(".shell__run [aria-pressed=false]");
  if ((await fast.count()) > 0) await press(page, /^Fast$/);
};

/** In the 3D shell the controls are in panels: open one from the strip, unless it is open. */
const panel = async (page, name) => {
  if ((await page.locator(".shell").count()) === 0) return;
  await tabTo(page, new RegExp(`^${name}$`));
  if ((await page.evaluate(() => document.activeElement.getAttribute("aria-expanded"))) !== "true") await page.keyboard.press("Enter");
};
const inShell = async (page) => (await page.locator(".shell").count()) > 0;

/** In the scene's panel one object is open at a time; the page shows them all. */
const object = async (page, name) => {
  if (await inShell(page)) await press(page, new RegExp(`^${name}$`));
};

/** The clinic before the night: read the line that failed, claim that the clinic is cut off, and cite the line. */
const claimClinic = async (page) => {
  const open = async (name) => {
    if (await inShell(page)) return press(page, new RegExp(`^${name}$`));
    await tabTo(page, /^Object$/);
    await page.keyboard.type(name);
  };
  await panel(page, "Plan");
  await open("North to Mill line");
  await press(page, /^Take readings from North to Mill line$/);
  await open("Clinic");
  await press(page, /^Work out what holds Clinic back/);
  await tabTo(page, /^What holds Clinic back/);
  await page.keyboard.type("A line on the way to it has");
  await press(page, /^Readings from other objects$/);
  await press(page, /^North to Mill line, Condition: failed$/, "Space");
  await press(page, /^Record claim$/);
};

/** Blankets before the market opens: at the opening price each one sells for less than it costs. */
const claimBlankets = async (page) => {
  await panel(page, "Plan");
  if (await inShell(page)) await press(page, /^Blankets$/);
  else {
    await tabTo(page, /^Object$/);
    await page.keyboard.type("Blankets");
  }
  await press(page, /^Take readings from Blankets$/);
  await tabTo(page, /^What holds Blankets back/);
  await page.keyboard.type("It sells for too little");
  await press(page, /^Opening price: 80 credits/, "Space");
  await press(page, /^Cost to make: 90 credits/, "Space");
  await press(page, /^Record claim$/);
};

/** Lowland C under equal shares: read it, claim that it is short of water, and cite the two readings that show it. */
const claimLowland = async (page) => {
  if (await inShell(page)) await panel(page, "Plan");
  else {
    await tabTo(page, /^Object$/);
    await page.keyboard.type("Lowland C");
  }
  if (await inShell(page)) await press(page, /^Lowland C$/);
  await press(page, /^Take readings from Lowland C$/);
  await tabTo(page, /^What holds Lowland C back/);
  await page.keyboard.type("It gets less water");
  await press(page, /^Water allocated: 334 L$/, "Space");
  await press(page, /^Water demand: 500 L$/, "Space");
  await press(page, /^Record claim$/);
};

const harvestPlan = async (page, water, compost) => {
  await panel(page, "Plan");
  for (const [i, name] of ["Terrace A", "Terrace B", "Lowland C"].entries()) {
    if (await inShell(page)) await press(page, new RegExp(`^${name}$`));
    await fill(page, new RegExp(`^Water for ${name}$`), water[i]);
    if (compost[i]) await fill(page, new RegExp(`^Compost for ${name}$`), compost[i]);
  }
};
/** From the start of a night: connect the stored generator, leave the homes off, and place the spare link. */
const foundryPlan = async (page, { generator, line, kw, link }) => {
  await panel(page, "Plan");
  await object(page, generator);
  await fill(page, new RegExp(`^${generator} dispatch`), kw);
  await object(page, line);
  await press(page, new RegExp(`^${line} closed`), "Space");
  await object(page, "Homes");
  await press(page, /^Supply Homes/, "Space");
  await object(page, "Spare link");
  await pick(page, /^Place the spare link on/, link);
};
const exchangePlan = async (page, percent, [bread, candles, blankets]) => {
  await panel(page, "Plan");
  await object(page, "Bread");
  await fill(page, /^Bread to make/, bread);
  await object(page, "Candles");
  await fill(page, /^Candles to make/, candles);
  if (blankets) {
    await object(page, "Blankets");
    await fill(page, /^Blankets to make/, blankets);
  }
  await object(page, "Market");
  await fill(page, /^Price change from day/, percent);
};

// What each district's walk does. The first plan holds one misconception, `suggests` is the lab Archive must
// offer for it, and the what-if corrects that one decision (Fields starts over from a cleared plan).
const DISTRICTS = {
  fields: {
    name: "Fields",
    kind: "harvest",
    crisis: /Harvest: the dry terraces/,
    first: (page) => harvestPlan(page, [333, 333, 334], [5, 5, 5]),
    claim: (page) => claimLowland(page),
    predict: [/^Total harvest$/, 1900],
    suggests: /Ratio blocks/,
    lab: [/^4, 4 and 4/, 1],
    branch: /^Branch from here: Predicted total harvest/,
    whatIf: async (page) => {
      await panel(page, "Plan");
      await press(page, /^Clear the plan$/);
      await harvestPlan(page, [200, 300, 500], [0, 15, 0]);
    },
    retry: /Harvest retry: drought season/,
    second: (page) => harvestPlan(page, [160, 240, 400], [0, 10, 0]),
    transfer: async (page) => {
      await fill(page, /^Vaccine fridge$/, 10);
      await fill(page, /^Lights$/, 20);
      await fill(page, /^Water pump$/, 50);
      await press(page, /^Check answer$/);
      await fill(page, /^Your answer$/, 120);
      await press(page, /^Check answer$/);
    },
  },
  foundry: {
    name: "Foundry",
    kind: "blackout",
    crisis: /Blackout: the dark yards/,
    // The spare link goes beside the dark clinic instead of on the line that failed.
    first: (page) => foundryPlan(page, { generator: "Diesel set", line: "Diesel line", kw: 20, link: "Mill" }),
    claim: (page) => claimClinic(page),
    predict: [/^Energy delivered to the loads$/, 420],
    suggests: /Trace the dark lamp/,
    lab: [/^The link from Relay B/, 1],
    branch: /^Branch from here: Predicted energy delivered/i,
    whatIf: async (page) => {
      await panel(page, "Plan");
      await object(page, "Spare link");
      await pick(page, /^Place the spare link on/, "North");
    },
    retry: /^Blackout retry/,
    second: (page) => foundryPlan(page, { generator: "Battery bank", line: "Battery line", kw: 30, link: "Mill" }),
    transfer: async (page) => {
      await choose(page, /^Pipe 2/, 2);
      await press(page, /^Check answer$/);
      await fill(page, /^Your answer$/, 150);
      await press(page, /^Check answer$/);
    },
  },
  exchange: {
    name: "Exchange",
    kind: "exchange",
    crisis: /Exchange: the empty market/,
    // A cut of 20% is "undone" with a rise of 20%.
    first: (page) => exchangePlan(page, 20, [60, 22, 0]),
    claim: (page) => claimBlankets(page),
    predict: [/^Profit over the season$/, 1100],
    suggests: /Percent change/,
    lab: [/^80 credits/, 1],
    branch: /^Branch from here: Predicted profit/i,
    whatIf: async (page) => {
      await panel(page, "Plan");
      await object(page, "Market");
      await fill(page, /^Price change from day/, 25);
    },
    retry: /^Exchange retry/,
    second: (page) => exchangePlan(page, 100, [60, 12, 0]),
    transfer: async (page) => {
      await choose(page, /^The pump and the footbridge/, 1);
      await press(page, /^Check answer$/);
      await fill(page, /^Your answer$/, 90);
      await press(page, /^Check answer$/);
    },
  },
};

async function play(browser, origin, { name: run, district = "fields", view, width = 1280, text = null, motion = null, query = "lab=off", save = false, from = null, all = null }) {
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
    // Legacy mode skips the extra page axe opens to merge results from iframes. The game has none.
    const r = await new AxeBuilder({ page }).setLegacyMode().withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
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
  if (from) {
    // Go on from a city that another walk left behind.
    const saved = JSON.parse(readFileSync(resolve(states, `${from}.json`), "utf8"));
    saved.prefs.renderer = view;
    await page.goto(`${origin}/?${query}`, { waitUntil: "load" });
    await page.evaluate((x) => localStorage.setItem("aftermath.session.v1", x), JSON.stringify(saved));
    await page.reload();
    await press(page, /^Continue$/);
    await screen(/The city/, "city");
  } else {
    await page.goto(`${origin}/?${query}`, { waitUntil: "load" });
    await look("landing");
    await press(page, /^Play$/);
    await screen(/How do you want to play/, "access");
    if (view === "structured") {
      await tabTo(page, /^3D world/);
      await page.keyboard.press("ArrowDown");
    }
    if (motion || text) await press(page, /^More options/);
    if (motion === "reduced") await press(page, /^Reduce motion/, "Space");
    if (text) {
      await tabTo(page, /^Text size/);
      await page.keyboard.type(text); // typing in a closed select picks the option that starts with it
      await look("access-large-text");
    }
    await press(page, /^Continue$/);
    await screen(/How the city fell/, "fall");
    await press(page, view === "structured" ? /^Go on$/ : /^Skip the intro$/);
    await screen(/Awakening/, "awakening");
    await press(page, /^Skip the opening$/);
    await screen(/Research terminal/, "terminal");
    await press(page, /^Go to the city$/);
    await screen(/The city/, "city");
  }
  const restoredSoFar = from ? ["Fields"] : [];
  let claimed = null;
  let shell, suggested, compared;
  for (const key of all ?? [district]) {
    const d = DISTRICTS[key];
    await press(page, new RegExp(`^Enter ${d.name}$`));

    // First season: a plan that holds one misconception.
    await screen(d.crisis, "crisis-plan");
    shell = await inShell(page);
    await d.first(page);
    if (await inShell(page)) await look("crisis-objects");
    if (d.claim) {
      await d.claim(page);
      claimed = await page.locator('[data-walk="claim"]').innerText();
      if (!/^Supported\./.test(claimed)) throw new Error(`the claim was not judged as supported: ${claimed}`);
      await look("crisis-claim");
    }
    if (shell) {
      await panel(page, "Flow map");
      await look("crisis-basin");
    }
    await panel(page, "Predict");
    await fill(page, ...d.predict);
    await press(page, /^Record prediction$/);
    await runSeason(page);
    await focusIs(page, "h2", /The (season|night) is over/);
    await look("crisis-outcome");
    await press(page, /^See what Archive noticed$/);

    await screen(/Archive's review/, "review");
    suggested = await page.locator('[data-walk="suggested"]').first().innerText();
    await press(page, /^Start this$/);
    await screen(/./, "lab-predict");
    await choose(page, ...d.lab);
    await press(page, /^Lock in my prediction$/);
    await page.waitForSelector('[data-walk="bench"]');
    await look("lab-bench");
    await press(page, /^Back to Archive's review$/);
    await screen(/Archive's review/, "review-after-lab");

    // Rewind: branch from the finished plan, correct the decision that went wrong, compare.
    await press(page, /^Go back and change one decision$/);
    await screen(/^Rewind$/, "echo");
    await press(page, d.branch);
    await screen(d.crisis, "what-if");
    await d.whatIf(page);
    await runSeason(page);
    await focusIs(page, "h2", /The (season|night) is over/);
    await press(page, /^Back to Rewind$/);
    await screen(/^Rewind$/, "echo-compare");
    compared = await page.locator('[data-walk="compare"]').count();
    // Both timelines in one picture: switch to the what-if, and go back to the two plans.
    const echoShows = () => page.locator('[data-walk="echo-view"]').innerText();
    await press(page, /^Show What-if 1$/);
    if (!/^What-if 1, step (\d+) of \1$/.test(await echoShows())) throw new Error(`Echo shows ${await echoShows()}`);
    await tabTo(page, /^Step of the (season|night)/);
    await page.keyboard.press("Home");
    if ((await echoShows()) !== "What-if 1, the plan") throw new Error(`Echo shows ${await echoShows()} at step 0`);
    await look("echo-plans");
    await press(page, /^Return to your own (season|night)$/);
    await screen(/Archive's review/, "review-after-echo");

    // The retry season, on your own.
    await press(page, /^Go on to the /);
    await screen(d.retry, "retry-plan");
    await d.second(page);
    await runSeason(page);
    await focusIs(page, "h2", /The (season|night) is over/);
    await look("retry-outcome");
    await press(page, /^Go to the new problems$/);

    await screen(/The same ideas, somewhere else/, "transfer");
    await d.transfer(page);
    await look("transfer-answered");
    await press(page, /^See the district$/);
    await screen(new RegExp(`${d.name} is restored`), "restored");
    await press(page, /^Back to the city$/);
    await screen(/The city/, "city-restored");

    // The city shows it, and still does after the page is closed and opened again.
    const cityShows = async () => {
      if (view !== "3d") return;
      const picture = page.locator('.city__map [role="img"]');
      await picture.waitFor();
      const said = await picture.getAttribute("aria-label");
      for (const name of [...restoredSoFar, d.name]) if (!new RegExp(`${name} \\([^)]*\\) is restored`).test(said)) throw new Error(`the city does not show ${name} as restored: ${said}`);
    };
    await cityShows();
    restoredSoFar.push(d.name);
    if (from) {
      await page.goto("about:blank");
      await page.goto(`${origin}/?${query}`, { waitUntil: "load" });
      await press(page, /^Continue$/);
      await screen(/The city/, "city-resumed");
      await cityShows();
    }
  }

  // The finale: one plan for the whole city, week by week, opened by the three districts.
  if (all) {
    await press(page, /^Enter Nexus$/);
    await screen(/./, "nexus-plan");
    await panel(page, "Plan");
    await object(page, "Fields");
    await fill(page, /^Power for the pump/, 25);
    await object(page, "Exchange");
    await fill(page, /^Power for the market/, 10);
    await object(page, "Foundry");
    await fill(page, /^Lines to repair each week/, 2);
    await look("nexus-set");
    await press(page, /^Run one week$/);
    await press(page, /^Run to the end$/);
    await focusIs(page, "h2", /is over/);
    await look("nexus-outcome");
    await press(page, /^City$/);
    await screen(/The city/, "city-whole");
    if (!/Restored/.test(await page.locator('.city__district[data-district="nexus"]').innerText())) throw new Error("the finale did not restore the Nexus");
  }

  // An overlay: opens over the screen, traps focus, closes on Escape and gives focus back.
  await press(page, /^My progress$/);
  await page.waitForFunction(() => document.activeElement?.closest("dialog[open]") !== null);
  await look("mirror");
  await page.keyboard.press("Escape");
  await focusIs(page, "button", /^My progress$/);

  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));
  await context.close();
  return {
    run,
    district,
    view,
    sideways,
    suggested,
    compared,
    claimed,
    shell,
    phase: session.phase,
    from: from ?? (all && "the start, through every district"),
    hashes: session.attempts.filter((a) => a.scenarioId.startsWith(DISTRICTS[district].kind)).map((a) => [a.id, a.hash]),
    evidence: session.observations.map((o) => [o.id, o.outcome ?? o.correct, o.assisted, o.independent]),
    errors,
    axe,
  };
}

const { origin, close } = await serve(resolve(here, "../dist"));
const problems = [];
const runs = [];
const districts = arg("districts", Object.keys(DISTRICTS).join(",")).split(",").filter(Boolean);
for (const d of districts) if (!DISTRICTS[d]) throw new Error(`unknown district "${d}". Known: ${Object.keys(DISTRICTS).join(", ")}`);
const only = arg("only", "").split(",").filter(Boolean); // run names, for working on one of them
const planned = [
  ...districts.flatMap((district) => [
    { name: `${district}-structured`, district, view: "structured", save: saveStates && district === "fields" },
    { name: `${district}-3d`, district, view: "3d" },
    { name: `${district}-narrow`, district, view: "structured", width: 320 },
  ]),
  ...(districts.length === 3 ? [{ name: "whole-game", district: "exchange", view: "structured", all: districts }] : []),
  ...(districts.includes("exchange") ? [{ name: "exchange-3d-phone", district: "exchange", view: "3d", width: 390 }] : []),
  ...(districts.includes("foundry") ? [
        { name: "foundry-3d-phone", district: "foundry", view: "3d", width: 390 },
        { name: "foundry-after-fields", district: "foundry", view: "3d", from: "city-restored" },
      ] : []),
  ...(districts.includes("fields")
    ? [
        { name: "fields-3d-phone", view: "3d", width: 390 },
        { name: "fields-3d-large-text", view: "3d", text: "200", motion: "reduced" },
        { name: "fields-large-text", view: "structured", text: "200" },
        { name: "fields-with-lab", view: "structured", query: "lab=open" },
        ...designs.flatMap((d) => [
          { name: `design-${d}`, view: "structured", query: `lab=off&design=${d}` },
          { name: `design-${d}-narrow`, view: "structured", width: 320, query: `lab=off&design=${d}` },
        ]),
      ]
    : []),
].filter((r) => only.length === 0 || only.includes(r.name));
if (planned.length === 0) throw new Error("no run matches");
// The runs share nothing, so they play side by side, each worker in its own browser. One that fails does not stop the rest.
// The 3D runs take longest, so they start first.
const queue = [...planned.entries()].sort(([, a], [, b]) => Number(b.view === "3d") - Number(a.view === "3d")).values();
const worker = async () => {
  // Software WebGL, so the 3D view renders on a machine without a GPU.
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    for (const [i, run] of queue) {
      const began = performance.now();
      try {
        runs[i] = { ...(await play(browser, origin, run)), seconds: Math.round((performance.now() - began) / 1000) };
      } catch (e) {
        problems.push(`${run.name}: ${e.message}`);
      }
    }
  } finally {
    await browser.close();
  }
};
try {
  await Promise.all(Array.from({ length: jobs }, worker));
} finally {
  close();
}

const finished = runs.filter(Boolean);
const firstOf = (r) => finished.find((x) => x.district === r.district && !x.from) ?? r;
for (const r of finished) {
  if (r.errors.length) problems.push(`${r.run}: the page logged ${r.errors.length} error(s): ${r.errors[0]}`);
  if (r.phase !== "world") problems.push(`${r.run}: ended in phase ${r.phase}`);
  const expected = DISTRICTS[r.district].suggests;
  if (!expected.test(r.suggested)) problems.push(`${r.run}: Archive suggested "${r.suggested}", expected ${expected}`);
  if (r.view === "3d" && !r.shell) problems.push(`${r.run}: the crisis did not open in the 3D shell`);
  if (r.compared !== 1) problems.push(`${r.run}: Echo did not show the comparison`);
  if (r.evidence.some(([id]) => /echo/.test(id))) problems.push(`${r.run}: a what-if was recorded as evidence`);
  for (const s of r.sideways) problems.push(`${r.run}: ${s}`);
  if (strict && r.axe.length) problems.push(`${r.run}: axe reported ${r.axe.length} finding(s)`);
  // Same commands, same state: every run of a district must end with the hashes and the evidence of its first.
  if (JSON.stringify(r.hashes) !== JSON.stringify(firstOf(r).hashes)) problems.push(`${r.run}: state hashes differ from ${firstOf(r).run}: ${JSON.stringify(r.hashes)}`);
  // A run that goes on from an earlier district also holds the evidence of that one.
  if (!r.from && JSON.stringify(r.evidence) !== JSON.stringify(firstOf(r).evidence)) problems.push(`${r.run}: the evidence recorded differs from ${firstOf(r).run}`);
}
const report = { ok: problems.length === 0, problems, runs: finished };
writeFileSync(resolve(shots, "report.json"), JSON.stringify(report, null, 2));
for (const r of finished) {
  console.log(`${r.run}: finished in phase ${r.phase}; hashes ${r.hashes.map(([id, h]) => `${id}=${h}`).join(", ")}; ${r.evidence.length} observations; ${r.errors.length} page errors; ${r.axe.length} axe findings; ${r.seconds} s`);
  for (const v of r.axe) console.log(`  axe [${v.screen}] ${v.id} (${v.impact}): ${v.help} x${v.nodes} at ${v.first}`);
}
console.log(problems.length ? `FAILED\n- ${problems.join("\n- ")}` : `PASSED: ${finished.length} runs in ${districts.length} district(s) completed by keyboard with equal state hashes`);
process.exit(problems.length ? 1 : 0);
