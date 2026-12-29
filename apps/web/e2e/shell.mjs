#!/usr/bin/env node
// The 3D shell with a mouse, a finger and a wheel, which the keyboard walk does not use: picking an object in the
// picture, closing in, dragging, leaving a refused amount, and changing view in the middle of a plan.
//   node apps/web/e2e/shell.mjs [--shots DIR] [--only visit,visitFoundry,pickFoundry,visitExchange,visitCity]
import { mkdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const at = process.argv.indexOf("--shots");
const shots = resolve(at >= 0 ? process.argv[at + 1] : resolve(here, "../shots/shell"));
mkdirSync(shots, { recursive: true });
const saved = JSON.parse(readFileSync(resolve(here, "states/crisis-plan.json"), "utf8"));
saved.prefs.renderer = "3d";
const problems = [];
const check = (ok, what) => void (ok ? console.log(`ok   ${what}`) : (problems.push(what), console.log(`FAIL ${what}`)));

async function visit(browser, origin, { name, width, height, touch }) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name}: page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${name}: ${m.text()}`));
  await context.addInitScript((x) => localStorage.getItem("aftermath.session.v1") ?? localStorage.setItem("aftermath.session.v1", x), JSON.stringify(saved));
  await page.goto(`${origin}/?lab=off`);
  const button = (label) => page.getByRole("button", { name: label, exact: true });
  const amount = (field) => page.getByRole("spinbutton", { name: `Water for ${field}`, exact: true });
  const press = (l) => (touch ? l.tap() : l.click());
  const shot = async (id) => {
    await page.waitForTimeout(700); // the camera eases
    await page.screenshot({ path: resolve(shots, `${name}-${id}.png`) });
  };
  /** On an empty Terrace B: a wrong claim, one that fits two causes, and one that the readings support. */
  const verdicts = async (view) => {
    if (view === "the scene") await press(button("Terrace B"));
    else await page.getByLabel("Object", { exact: true }).selectOption("B");
    await amount("Terrace B").fill("100");
    await amount("Terrace B").press("Enter");
    await press(button("Take readings from Terrace B"));
    const tick = async (label, on) => void ((await page.getByRole("checkbox", { name: label }).isChecked()) === on || (await page.getByRole("checkbox", { name: label }).click()));
    for (const [cause, nutrients, says] of [
      ["It gets more water than it can use", false, /^Not supported\./],
      ["It gets less water than it needs", true, /^More than one cause fits\./],
      ["It gets less water than it needs", false, /^Supported\./],
    ]) {
      await page.getByLabel("What holds Terrace B back?").selectOption({ label: cause });
      await tick(/^Water allocated: 100 L/, true);
      await tick(/^Water demand/, true);
      await tick(/^Nutrients/, nutrients);
      await press(page.getByRole("button", { name: /^Record (claim|the change)$/ }));
      const said = page.locator('[data-walk="claim"]');
      check(says.test(await said.innerText()), `${name}: in ${view}: ${(await said.innerText()).slice(0, 60)}`);
    }
    await shot(`verdict-${view === "the scene" ? "scene" : "notebook"}`);
    await amount("Terrace B").fill("300"); // as it was
    await amount("Terrace B").press("Enter");
  };
  const session = () => page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));
  await press(button("Continue"));
  await page.locator(".am3-scene canvas").waitFor();
  await shot("brief");
  await press(button("Close mission"));
  await shot("scene");

  // Tap across the picture until each terrace has been picked: the whole of the visible scene is searched.
  const box = await canvasBox(page);
  const found = new Set();
  for (let y = 0.25; y < 0.85 && found.size < 5; y += touch ? 0.035 : 0.08) {
    for (let x = 0.12; x < 0.95 && found.size < 5; x += 0.09) {
      const p = [box.x + box.width * x, box.y + box.height * y];
      if (await page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName !== "CANVAS", p)) continue;
      await (touch ? page.touchscreen.tap(...p) : page.mouse.click(...p));
      const id = (await session()).selectedId;
      if (id && !found.has(id)) {
        found.add(id);
        const close = button("Close plan");
        if (await close.count()) await press(close);
        await page.waitForTimeout(600); // the camera eases back
      }
    }
  }
  check(["A", "B", "C"].every((id) => found.has(id)), `${name}: every terrace can be picked in the picture (${[...found].join(", ")})`);

  if (!(await button("Close plan").count())) await press(button("Plan"));
  await press(button("Terrace B"));
  await shot("object");
  const water = amount("Terrace B");
  await water.fill("300");
  await press(button("Lowland C"));
  check((await session()).attempts[0].branches[0].actions.length === 1, `${name}: an amount is sent when the panel moves on`);
  await amount("Lowland C").fill("5000");
  await press(button("Terrace A"));
  check(await page.getByText("That amount was not accepted, so the earlier one stands.").isVisible(), `${name}: leaving a refused amount says so`);

  // The three verdicts, in this view and then in the Notebook: see `verdicts`.
  await verdicts("the scene");
  if (!touch) {
    await press(button("Terrace B"));
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
    await shot("closer");
    check((await button("Move the view closer").getAttribute("aria-disabled")) === "true", `${name}: the wheel closes in and stops at the limit`);
    await press(button("Reset view"));
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.6, { steps: 5 });
    await page.mouse.up();
    check((await page.getByRole("button", { name: "Reset view", exact: true }).getAttribute("aria-disabled")) !== "true", `${name}: a drag turns the view`);
    await press(button("Reset view"));
  }

  const before = await session();
  await press(button("Open the Notebook"));
  await page.getByRole("heading", { name: "Your plan" }).waitFor();
  check((await page.evaluate(() => document.activeElement?.tagName)) === "H1", `${name}: changing view puts focus on the heading`);
  check((await amount("Terrace B").inputValue()) === "300", `${name}: the Notebook holds the same plan`);
  await verdicts("the Notebook");
  await press(button("Open the 3D scene"));
  await page.locator(".am3-scene canvas").waitFor();
  const after = await session();
  check(after.attempts[0].hash === before.attempts[0].hash && after.claims.length === 1 && after.selectedId === before.selectedId, `${name}: changing view and back changes no state`);

  await press(button("Run the season"));
  await press(button("Pause"));
  const step = async () => (await session()).attempts[0].branches[0].actions.filter((a) => a.type === "step").length;
  const at1 = await step();
  await page.waitForTimeout(1500); // longer than a step takes to come
  check(at1 >= 1 && at1 < 10 && (await step()) === at1, `${name}: a paused season stays where it is (step ${at1})`);
  await shot("paused");
  await press(button("Continue"));
  await press(button("Fast"));
  await page.getByRole("heading", { name: "The season is over" }).waitFor({ timeout: 15_000 });
  await shot("results");
  check(await page.getByRole("heading", { name: "The season is over" }).isVisible(), `${name}: the results open when the season ends`);
  await page.keyboard.press("Escape");
  check((await page.evaluate(() => document.activeElement?.id)) === "tool-results", `${name}: Escape closes the panel and returns focus to its button`);
  await shot("after");
  await press(button("Labs"));
  await shot("labs");
  await press(page.getByRole("button", { name: /^Open the lab: / }).first());
  await page.waitForFunction(() => !document.querySelector(".shell"));
  check((await session()).phase === "intervention", `${name}: a lab opens from the scene: ${await page.locator("#main h1").innerText()}`);
  await context.close();
}

/** Foundry's city session, opened at the crisis. */
async function openFoundry(browser, origin, { name, width, height, touch }, reducedMotion) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name}: page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${name}: ${m.text()}`));
  const city = JSON.parse(readFileSync(resolve(here, "states/city.json"), "utf8"));
  city.prefs = { ...city.prefs, renderer: "3d", reducedMotion };
  await context.addInitScript((x) => localStorage.getItem("aftermath.session.v1") ?? localStorage.setItem("aftermath.session.v1", x), JSON.stringify(city));
  await page.goto(`${origin}/?lab=off`);
  const button = (label) => page.getByRole("button", { name: label, exact: true });
  const press = (l) => (touch ? l.tap() : l.click());
  const session = () => page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));
  await press(button("Continue"));
  // In the city picture a click on a name selects the district; its button in the list opens it.
  await page.locator('.city__map [role="img"]').waitFor();
  await press(button("Enter Foundry"));
  await page.locator(".am3-scene canvas").waitFor();
  await press(button("Close mission"));
  return { context, page, button, press, session };
}

/** Where the canvas is. It is 300 x 150 px until it has been fitted to its place, so this waits for that. */
async function canvasBox(page) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector(".am3-scene canvas");
    const [a, b] = [canvas, canvas?.closest(".am3-scene")].map((el) => el?.getBoundingClientRect());
    return a && b && a.width > 0 && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2;
  });
  return page.locator(".am3-scene canvas").boundingBox();
}

/** Every object can be picked in the picture. With reduced motion the camera jumps, so nothing has to be waited for. */
async function pickFoundry(browser, origin, size) {
  const { context, page, button, press, session } = await openFoundry(browser, origin, size, true);
  const box = await canvasBox(page);
  const wanted = ["G1", "G2", "S1", "S2", "S3", "L1", "L2", "L3", "L4", "clinic", "pump", "homes", "workshop", "link"];
  const found = new Set();
  const dx = 26 / box.width;
  for (let y = 0.12; y < 0.9 && found.size < wanted.length; y += 24 / box.height) {
    for (let x = 0.03; x < 0.98 && found.size < wanted.length; x += dx) {
      const p = [box.x + box.width * x, box.y + box.height * y];
      if (await page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName !== "CANVAS", p)) continue;
      await (size.touch ? page.touchscreen.tap(...p) : page.mouse.click(...p));
      const close = button("Close plan");
      if ((await close.count()) === 0) continue;
      found.add((await session()).selectedId);
      await press(close);
    }
  }
  check(wanted.every((id) => found.has(id)), `foundry-${size.name}: every object can be picked in the picture (missing: ${wanted.filter((id) => !found.has(id)).join(", ") || "none"})`);
  await context.close();
}

/** A full night in Foundry with the pointer: its lines and lamps play, pause and end. */
async function visitFoundry(browser, origin, size) {
  const name = `foundry-${size.name}`;
  const { context, page, button, press } = await openFoundry(browser, origin, size, false);
  const shot = async (id) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: resolve(shots, `${name}-${id}.png`) });
  };
  await shot("scene");
  if (!(await button("Close plan").count())) await press(button("Plan"));
  await press(button("Spare link"));
  await page.getByLabel("Place the spare link on").selectOption({ label: "North to Mill line" });
  await press(button("Homes"));
  await press(page.getByRole("switch", { name: "Supply Homes" }));
  await shot("object");
  await press(button("Take readings from Homes"));
  await press(button("Flow map"));
  await shot("basin");
  await press(button("Close flow map"));
  await press(button("Run the night"));
  await press(button("Pause"));
  await shot("paused");
  await press(button("Run to the end"));
  await page.getByRole("heading", { name: "The night is over" }).waitFor({ timeout: 15_000 });
  await shot("results");
  await page.keyboard.press("Escape");
  await shot("after");
  check(!/season|terrace/i.test(await page.locator(".shell").innerText()), `${name}: the shell speaks of the night, not of a season`);
  await context.close();
}

/** Exchange by pointer: every object can be picked, orders arrive while the market plays, and the button reads only when pressed. */
async function visitExchange(browser, origin, { name: size, width, height, touch }) {
  const name = `exchange-${size}`;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${name}: page error: ${e.message}`));
  // A stand-in for the browser's voice that writes down what it is asked to say.
  await context.addInitScript(() => {
    window.said = [];
    const synth = { cancel() {}, getVoices: () => [], speak: (u) => window.said.push(u.text) };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  });
  const city = JSON.parse(readFileSync(resolve(here, "states/city.json"), "utf8"));
  city.prefs = { ...city.prefs, renderer: "3d", reducedMotion: true, readAloud: true };
  await context.addInitScript((x) => localStorage.getItem("aftermath.session.v1") ?? localStorage.setItem("aftermath.session.v1", x), JSON.stringify(city));
  await page.goto(`${origin}/?lab=off`);
  const button = (label) => page.getByRole("button", { name: label, exact: true });
  const press = (l) => (touch ? l.tap() : l.click());
  const session = () => page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));
  const shot = async (id) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: resolve(shots, `${name}-${id}.png`) });
  };
  await press(button("Continue"));
  await press(button("Enter Exchange"));
  await page.locator(".am3-scene canvas").waitFor();
  check((await page.evaluate(() => window.said.length)) === 0, `${name}: nothing is read before the button is pressed`);
  await press(button("Read aloud"));
  const said = await page.evaluate(() => window.said);
  check(said.length > 3 && !said.some((x) => /Close mission|undefined/.test(x)), `${name}: the briefing is read, ${said.length} sentences, from "${said[0]}"`);
  await press(button("Stop reading"));
  check(await button("Read aloud").isVisible(), `${name}: reading can be stopped`);
  await press(button("Close mission"));
  const box = await canvasBox(page);
  const wanted = ["budget", "market", "bread", "candles", "blankets"];
  const found = new Set();
  for (let y = 0.15; y < 0.9 && found.size < wanted.length; y += 0.05)
    for (let x = 0.05; x < 0.97 && found.size < wanted.length; x += 0.07) {
      const p = [box.x + box.width * x, box.y + box.height * y];
      if (await page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName !== "CANVAS", p)) continue;
      await (touch ? page.touchscreen.tap(...p) : page.mouse.click(...p));
      if ((await button("Close plan").count()) === 0) continue;
      found.add((await session()).selectedId);
      await press(button("Close plan"));
    }
  check(wanted.every((id) => found.has(id)), `${name}: every object can be picked in the picture (missing: ${wanted.filter((id) => !found.has(id)).join(", ") || "none"})`);
  await press(button("Plan"));
  for (const [good, units] of [["Bread", "50"], ["Candles", "20"], ["Blankets", "2"]]) {
    await press(button(good));
    const field = page.getByRole("spinbutton", { name: `${good} to make`, exact: true });
    await field.fill(units);
    await field.press("Enter");
  }
  await press(button("Close plan"));
  await shot("plan");
  await press(button("Run one market day"));
  await shot("day-1");
  await press(button("Run to the end"));
  await page.getByRole("heading", { name: "The season is over" }).waitFor();
  await shot("results");
  await page.keyboard.press("Escape");
  await shot("after");
  await context.close();
}

/** The city by pointer: a district in the picture is selected by the first press and entered by the second. */
async function visitCity(browser, origin, { name, width, height, touch }) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`city-${name}: page error: ${e.message}`));
  const city = JSON.parse(readFileSync(resolve(here, "states/city.json"), "utf8"));
  city.prefs = { ...city.prefs, renderer: "3d", reducedMotion: true };
  await context.addInitScript((x) => localStorage.setItem("aftermath.session.v1", x), JSON.stringify(city));
  const tap = (p) => (touch ? page.touchscreen.tap(...p) : page.mouse.click(...p));
  const chosen = async () => ((await page.locator(".city__district[data-selected]").count()) ? page.locator(".city__district[data-selected]").getAttribute("data-district") : null);
  const open = async () => {
    await page.goto(`${origin}/?lab=off`);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    const canvas = page.locator(".city__map canvas");
    await canvas.waitFor();
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    return canvasBox(page);
  };
  let box = await open();
  const found = new Set();
  let entered = null;
  for (let y = 0.25; y < 0.9 && (found.size < 4 || !entered); y += 0.06)
    for (let x = 0.08; x < 0.95 && (found.size < 4 || !entered); x += 0.08) {
      const p = [box.x + box.width * x, box.y + box.height * y];
      if (await page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName !== "CANVAS", p)) continue;
      const before = await chosen();
      if (before && before !== "nexus" && entered) box = await open(); // seen already: start with nothing selected
      const had = await chosen();
      await tap(p);
      if (await page.locator(".shell").count()) {
        check(had !== null, `city-${name}: only a second press on a district enters it (${had})`);
        entered = had;
        box = await open();
      } else if (await chosen()) found.add(await chosen());
    }
  check(found.size === 4 && entered !== null, `city-${name}: every district can be picked in the picture, and entered (${[...found].join(", ")})`);
  await page.screenshot({ path: resolve(shots, `city-${name}.png`) });
  await context.close();
}

const { origin, close } = await serve(resolve(here, "../dist"));
const sizes = [
  { name: "desktop", width: 1280, height: 900, touch: false },
  { name: "phone", width: 390, height: 844, touch: true },
];
// As many browsers as the machine can draw for: a starved software renderer misses steps that play by the clock.
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const queue = [visit, visitFoundry, pickFoundry, visitExchange, visitCity].filter((go) => !only || only.includes(go.name)).flatMap((go) => sizes.map((size) => [size, go])).values();
const worker = async () => {
  for (const [size, go] of queue) {
    const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
    await go(browser, origin, size).catch((e) => problems.push(`${size.name} (${go.name}): ${e.message.split("\n").slice(0, 3).join(" ")}`));
    await browser.close();
  }
};
await Promise.all(Array.from({ length: Math.min(6, Math.max(1, Math.floor(availableParallelism() / 2))) }, worker));
close();
console.log(problems.length ? `FAILED\n- ${problems.join("\n- ")}` : "PASSED: the shell works with a mouse and with a finger");
process.exit(problems.length ? 1 : 0);
