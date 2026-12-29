#!/usr/bin/env node
// Smooth video clips of the 3D scenes, for films and the README. The page runs on a virtual clock: every frame is
// drawn, photographed, and only then is the clock moved on by 1/fps second. So the clip is smooth even where the
// browser draws slowly (software WebGL), and the same every time.
//
//   pnpm --filter @aftermath/web build
//   node apps/web/e2e/reel.mjs --out shots/reel [--width 1920 --height 1080 --fps 30] [--only harvest]
//
// Needs ffmpeg. Each clip is a scene address and a script of actions by second: press a button on the review
// page (its panel is hidden from the picture), or turn the view.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

/** `turn`: the view turns from the first angle to the second over the clip. `press`: [second, button text]. */
const CLIPS = {
  "harvest-season": { at: "scene=crisis&scenario=harvest&plan=need&tick=0", secs: 9, turn: [-25, 20], press: [1, 1.7, 2.4, 3.1, 3.8, 4.5, 5.2, 5.9, 6.6, 7.3].map((t) => [t, "Step"]) },
  "harvest-dry": { at: "scene=crisis&scenario=harvest&plan=equal&tick=0", secs: 7, turn: [20, -15], press: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5].map((t) => [t, "Step"]) },
  "foundry-night": { at: "scene=crisis&scenario=blackout&plan=need&tick=0", secs: 8, turn: [-20, 20], press: [1.2, 2.2, 3.2, 4.2, 5.2, 6.2].map((t) => [t, "Step"]) },
  "exchange-day": { at: "scene=crisis&scenario=exchange&plan=need&tick=0", secs: 7, turn: [15, -20], press: [1, 2, 3, 4, 5].map((t) => [t, "Step"]) },
  "city-restored": { at: "scene=world&all=restored", secs: 8, turn: [-30, 30], press: [] },
  "city-damaged": { at: "scene=world&all=damaged", secs: 6, turn: [25, -10], press: [] },
};

// The virtual clock. Timers, animation frames, performance.now and Date.now all follow it.
const CLOCK = () => {
  let now = 0;
  let seq = 0;
  const start = Date.now();
  const timers = new Map();
  let frames = [];
  performance.now = () => now;
  Date.now = () => start + now;
  window.requestAnimationFrame = (cb) => (frames.push([++seq, cb]), seq);
  window.cancelAnimationFrame = (id) => void (frames = frames.filter(([i]) => i !== id));
  window.setTimeout = (fn, ms = 0, ...args) => (typeof fn === "function" && timers.set(++seq, { at: now + Math.max(0, ms), fn, args }), seq);
  window.setInterval = (fn, ms = 0, ...args) => (timers.set(++seq, { at: now + Math.max(1, ms), fn, args, every: Math.max(1, ms) }), seq);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.__advance = (ms) => {
    const end = now + ms;
    for (;;) {
      let next = null;
      for (const entry of timers) if (entry[1].at <= end && (!next || entry[1].at < next[1].at)) next = entry;
      if (!next) break;
      const [id, t] = next;
      now = Math.max(now, t.at);
      if (t.every) t.at += t.every;
      else timers.delete(id);
      try {
        t.fn(...t.args);
      } catch (e) {
        console.error(e);
      }
    }
    now = end;
    const run = frames;
    frames = [];
    for (const [, cb] of run) cb(now);
  };
};

const only = arg("only", "").split(",").filter(Boolean);
const names = Object.keys(CLIPS).filter((n) => !only.length || only.some((o) => n.startsWith(o)));
const [width, height, fps] = [Number(arg("width", "1920")), Number(arg("height", "1080")), Number(arg("fps", "30"))];
const out = resolve(arg("out", resolve(here, "../shots/reel")));
mkdirSync(out, { recursive: true });

const { origin, close } = await serve(resolve(here, "../dist"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;
try {
  for (const name of names) {
    const clip = CLIPS[name];
    const page = await browser.newPage({ viewport: { width, height } });
    const cdp = await page.context().newCDPSession(page);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(CLOCK);
    await page.goto(`${origin}/?${clip.at}&quality=full`);
    // The page waits on the clock too: run it until the scene is mounted.
    for (let i = 0; i < 600 && !(await page.$("canvas")); i++) {
      await page.evaluate(() => window.__advance(50));
      await page.waitForTimeout(50);
    }
    // Hide the review page's own controls; they stay in the page, so they can still be pressed.
    await page.addStyleTag({ content: ".demo { display: block !important; } .demo-stage { height: 100dvh; } .demo-panel { position: absolute !important; left: -9999px; width: 20rem; } .am3-view { visibility: hidden !important; }" });
    // The scene turns 15 degrees at a press, and eases into it.
    let steps = 0;
    const turnTo = async (deg) => {
      const want = Math.round(deg / 15);
      for (; steps !== want; steps += Math.sign(want - steps))
        await page.evaluate((side) => document.querySelector(`button[aria-label^="Turn the view ${side}"]`)?.click(), want > steps ? "right" : "left");
    };
    const press = (text) => page.evaluate((t) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === t)?.click(), text);
    // Let textures, sky and the kit arrive, with the clock running, before the first frame.
    await turnTo(clip.turn[0]);
    for (let i = 0; i < 40; i++) {
      await page.evaluate(() => window.__advance(50));
      await page.waitForTimeout(150);
    }
    const dir = resolve(out, `${name}-frames`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir);
    const total = Math.round(clip.secs * fps);
    const pending = [...clip.press];
    let lastTurn = clip.turn[0];
    for (let f = 0; f < total; f++) {
      const t = f / fps;
      while (pending.length && pending[0][0] <= t) await press(pending.shift()[1]);
      const e = t / clip.secs;
      const deg = Math.round((clip.turn[0] + (clip.turn[1] - clip.turn[0]) * e * e * (3 - 2 * e)) / 5) * 5;
      if (deg !== lastTurn) await turnTo((lastTurn = deg));
      await page.evaluate((ms) => window.__advance(ms), 1000 / fps);
      // Straight from DevTools: page.screenshot would wait for an animation frame, and the clock is ours.
      const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
      writeFileSync(resolve(dir, `${String(f).padStart(4, "0")}.png`), Buffer.from(data, "base64"));
    }
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", resolve(dir, "%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-preset", "slow", resolve(out, `${name}.mp4`)]);
    rmSync(dir, { recursive: true, force: true });
    if (errors.length) {
      failed++;
      console.log(`${name}: ${errors.join(" | ")}`);
    } else console.log(`${name}: ${total} frames`);
    await page.close();
  }
} finally {
  await browser.close();
  await close();
}
process.exit(failed ? 1 : 0);
