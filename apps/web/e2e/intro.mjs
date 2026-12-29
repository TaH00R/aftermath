#!/usr/bin/env node
// Films the game's intro as a player sees it, on the virtual clock of clock.mjs: smooth, and the same every time.
//   pnpm --filter @aftermath/web build
//   node apps/web/e2e/intro.mjs [--out DIR] [--fps 30] [--at 4,12]     (needs ffmpeg; --at takes stills at these seconds)
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";
import { CLOCK } from "./clock.mjs";

const here = import.meta.dirname;
const arg = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const out = resolve(arg("out", resolve(here, "../shots/demo")));
const fps = Number(arg("fps", "30"));
const at = arg("at", "").split(",").filter(Boolean).map(Number);
const [width, height] = [Number(arg("width", "1920")), Number(arg("height", "1080"))];
mkdirSync(out, { recursive: true });

const { origin, close } = await serve(resolve(here, "../dist"));
const gpu = existsSync("/dev/dri/renderD128");
const browser = await chromium.launch({ channel: "chromium", args: [...(gpu ? ["--use-angle=gl-egl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]), "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage({ viewport: { width, height } });
  const cdp = await page.context().newCDPSession(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const session = JSON.parse(readFileSync(resolve(here, "states/awakening.json"), "utf8"));
  session.prefs.renderer = "3d";
  await page.addInitScript((s) => localStorage.setItem("aftermath.session.v1", s), JSON.stringify(session));
  await page.addInitScript(CLOCK);
  await page.goto(`${origin}/?lab=off&quality=full`);
  const go = (ms) => page.evaluate((x) => window.__advance(x), ms);
  const press = (text) => page.evaluate((t) => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === t); b?.click(); return !!b; }, text);
  for (let i = 0; i < 100 && !(await press("Continue")); i++) await go(50);
  // Pause while the sky and the surfaces arrive, so the film starts complete.
  for (let i = 0; i < 200 && !(await page.$(".fall canvas")); i++) { await go(16); await page.waitForTimeout(50); }
  await press("Pause");
  for (let i = 0; i < 40; i++) { await go(16); await page.waitForTimeout(100); }
  await page.addStyleTag({ content: ".fall__actions { visibility: hidden; } .fall__title { outline: none !important; }" });
  await press("Play");
  const shot = async (type) => Buffer.from((await cdp.send("Page.captureScreenshot", type)).data, "base64");
  if (at.length) {
    let t = 0;
    for (const stop of at) {
      for (; t < stop; t += 0.05) await go(50);
      writeFileSync(resolve(out, `intro-${String(stop).padStart(4, "0")}.jpg`), await shot({ format: "jpeg", quality: 88 }));
    }
  } else {
    const file = resolve(out, "aftermath-intro.mp4");
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "25", "-preset", "slow", "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
    let frames = 0;
    for (; frames < 60 * fps && (await page.$(".fall")); frames++) {
      if (!ff.stdin.write(await shot({ format: "jpeg", quality: 94 }))) await new Promise((r) => ff.stdin.once("drain", r));
      await go(1000 / fps);
    }
    ff.stdin.end();
    await new Promise((r) => ff.on("close", r));
    console.log(`${file}: ${frames} frames, ${execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim()} s`);
  }
  if (errors.length) throw new Error(errors.join(" | "));
} finally {
  await browser.close();
  await close();
}
