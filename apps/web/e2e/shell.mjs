#!/usr/bin/env node
// The 3D shell with a mouse, a finger and a wheel, which the keyboard walk does not use: picking an object in the
// picture, closing in, dragging, leaving a refused amount, and changing view in the middle of a plan.
//   node apps/web/e2e/shell.mjs [--shots DIR]
import { mkdirSync, readFileSync } from "node:fs";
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
  const session = () => page.evaluate(() => JSON.parse(localStorage.getItem("aftermath.session.v1")));
  await press(button("Continue"));
  await page.locator(".am3-scene canvas").waitFor();
  await shot("brief");
  await press(button("Close briefing"));
  await shot("scene");

  // Tap across the picture until each terrace has been picked: the whole of the visible scene is searched.
  const box = await page.locator(".am3-scene canvas").boundingBox();
  const found = new Set();
  for (let y = 0.25; y < 0.85 && found.size < 5; y += touch ? 0.035 : 0.08) {
    for (let x = 0.12; x < 0.95 && found.size < 5; x += 0.09) {
      const p = [box.x + box.width * x, box.y + box.height * y];
      if (await page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.tagName !== "CANVAS", p)) continue;
      await (touch ? page.touchscreen.tap(...p) : page.mouse.click(...p));
      const id = (await session()).selectedId;
      if (id && !found.has(id)) {
        found.add(id);
        const close = button("Close objects");
        if (await close.count()) await press(close);
        await page.waitForTimeout(600); // the camera eases back
      }
    }
  }
  check(["A", "B", "C"].every((id) => found.has(id)), `${name}: every terrace can be picked in the picture (${[...found].join(", ")})`);

  if (!(await button("Close objects").count())) await press(button("Objects"));
  await press(button("Terrace B"));
  await shot("object");
  const water = amount("Terrace B");
  await water.fill("300");
  await press(button("Lowland C"));
  check((await session()).attempts[0].branches[0].actions.length === 1, `${name}: an amount is sent when the panel moves on`);
  await amount("Lowland C").fill("5000");
  await press(button("Terrace A"));
  check(await page.getByText("That amount was not accepted, so the earlier one stands.").isVisible(), `${name}: leaving a refused amount says so`);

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
    check((await page.getByLabel("Turn view").inputValue()) !== "0", `${name}: a drag turns the view`);
    await press(button("Reset view"));
  }

  const before = await session();
  await press(button("Open the Notebook"));
  await page.getByRole("heading", { name: "Your plan" }).waitFor();
  check((await page.evaluate(() => document.activeElement?.tagName)) === "H1", `${name}: changing view puts focus on the heading`);
  check((await amount("Terrace B").inputValue()) === "300", `${name}: the Notebook holds the same plan`);
  await press(button("Open the 3D scene"));
  await page.locator(".am3-scene canvas").waitFor();
  const after = await session();
  check(after.attempts[0].hash === before.attempts[0].hash && after.selectedId === before.selectedId, `${name}: changing view and back changes no state`);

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
  await context.close();
}

const { origin, close } = await serve(resolve(here, "../dist"));
const sizes = [
  { name: "desktop", width: 1280, height: 900, touch: false },
  { name: "phone", width: 390, height: 844, touch: true },
];
await Promise.all(
  sizes.map(async (size) => {
    const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
    await visit(browser, origin, size).catch((e) => problems.push(`${size.name}: ${e.message.split("\n").slice(0, 3).join(" ")}`));
    await browser.close();
  }),
);
close();
console.log(problems.length ? `FAILED\n- ${problems.join("\n- ")}` : "PASSED: the shell works with a mouse and with a finger");
process.exit(problems.length ? 1 : 0);
