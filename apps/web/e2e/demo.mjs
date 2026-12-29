#!/usr/bin/env node
// Records the demo: plays the real game by script with a drawn cursor, frame by frame on a virtual clock, so the film is
// smooth however slowly the machine draws. Each scene starts from a saved session and can be recorded by itself.
//
//   pnpm --filter @aftermath/web build
//   node apps/web/e2e/demo.mjs --out shots/demo [--only fields,rewind] [--fps 30] [--still]     (needs ffmpeg)
//
// Every scene writes <scene>.mp4 and <scene>.json (its captions). --join puts the scenes and the captions together as
// demo.mp4 and demo.srt. --still takes one picture after every step in place of the film. Where there is a GPU it is used.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../../tools/serve.mjs";

const here = import.meta.dirname;
const flag = (name) => process.argv.includes(`--${name}`);
const arg = (name, fallback) => (flag(name) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const out = resolve(arg("out", resolve(here, "../shots/demo")));
const fps = Number(arg("fps", "30"));
const still = flag("still");
// The game is 1536 x 768 at 1.25, over a caption strip: 1920 x 1080 together.
const [W, H, SCALE, STRIP] = [1536, 768, 1.25, 120];
const state = (name) => JSON.parse(readFileSync(resolve(here, `states/${name}.json`), "utf8"));

const SCENES = {
  title: {
    async play(d) {
      await d.say("A city has stopped working. Your job is to find out why, and bring it back.", 5.5);
      await d.click("Play");
      await d.say("First you choose how to play: how much help you want, and 3D or plain text.", 1.5);
      await d.scroll(260, 1.6);
      await d.wait(1.2);
      await d.click("Continue");
      await d.wait(0.6);
      await d.click("Skip the intro");
      await d.wait(0.6);
      await d.click("Skip the opening");
    },
  },
  fields: {
    from: () => state("city"),
    async play(d) {
      await d.say("Each district has one crisis. We start in the Fields, where water is short.", 4);
      await d.click("Enter Fields");
      await d.say("The goals are in the corner, and a line always says what to do next.", 3.5);
      await d.click("Start planning");
      await d.say("Say we share the water equally. It looks fair.", 0.8);
      for (const [name, water] of [["Terrace A", 333], ["Terrace B", 333], ["Lowland C", 334]]) {
        await d.click(name);
        await d.type(`Water for ${name}`, water);
        await d.type(`Compost for ${name}`, 5);
      }
      await d.click("Predict");
      await d.say("Predict first, so there is something to check yourself against.", 0.6);
      await d.type("Total harvest", 1900);
      await d.click("Record prediction");
      await d.wait(0.5);
      await d.click("Close your prediction");
      await d.click("Run the season");
      await d.say("The scene shows only what the simulation computes. Lowland C is running dry.", 0.5);
      await d.until("The season is over", 16);
      await d.say("1,468 kg. The goal was 1,800. Equal shares were not fair shares.", 4);
      await d.click("See what Archive noticed");
    },
  },
  archive: {
    from: () => state("review"),
    async play(d) {
      await d.say("Archive does not just mark it wrong. It asks why you chose that.", 3.5);
      await d.say("It weighs seven explanations against your plan and your prediction, using Bayes' rule.", 1);
      await d.scroll(330, 2);
      await d.wait(3);
      await d.scroll(-330, 1);
      await d.say("Then it picks the experiment most likely to tell those explanations apart.", 2.5);
      await d.click("Start this");
      await d.wait(1);
      await d.click(/^2, 4 and 6/);
      await d.click("Lock in my prediction");
      await d.say("A lab tests one idea at a time. Equal blocks spill in one basin and fall short in another.", 2);
      await d.scroll(300, 1.5);
      await d.type("Basin 1", 2, true);
      await d.type("Basin 3", 6, true);
      await d.wait(2);
    },
  },
  rewind: {
    from: () => state("echo"),
    async play(d) {
      await d.say("Rewind goes back to a decision. Change it, and compare the two timelines.", 3);
      await d.click(/^Branch from here: Predicted total harvest/);
      await d.click("Plan");
      await d.say("This time each terrace gets what it needs.", 0.5);
      await d.click("Clear the plan");
      for (const [name, water, compost] of [["Terrace A", 200], ["Terrace B", 300, 15], ["Lowland C", 500]]) {
        await d.click(name);
        await d.type(`Water for ${name}`, water);
        if (compost) await d.type(`Compost for ${name}`, compost);
      }
      await d.click("Close plan");
      await d.click("Run the season");
      await d.until("The season is over", 16);
      await d.say("Same water, better harvest. A what-if never counts as evidence about you.", 3);
      await d.click("Back to Rewind");
      await d.wait(2.5);
    },
  },
  nexus: {
    from: () => state("before-nexus"),
    async play(d) {
      await d.say("Foundry is about power, Exchange about money. With all three solved, the Nexus opens.", 5);
      await d.click("Enter Nexus");
      await d.say("Now it is one system: power lifts water, water grows food, food earns credits, credits repair the grid.", 4);
      await d.click("Plan");
      await d.click("Fields");
      await d.type("Power for the pump", 25);
      await d.click("Exchange");
      await d.type("Power for the market", 10);
      await d.click("Foundry");
      await d.type("Lines to repair each week", 2);
      await d.click("Close plan");
      await d.say("Six weeks, one choice at a time. A change in one district arrives in another a week later.", 0.5);
      for (let week = 0; week < 6; week++) {
        await d.click("Run one week");
        await d.wait(0.9);
      }
      await d.until("is over", 6);
      await d.wait(3.5);
    },
  },
  close: {
    from: () => state("whole-game"),
    async play(d) {
      await d.say("The city is back.", 4);
      await d.click("My progress");
      await d.say("The map shows what you have shown you can use. A star means you used it in a new problem.", 5.5);
      await d.click("Close");
      await d.click("Return to Fields");
      await d.wait(2);
      await d.click(/Notebook$/);
      await d.say("The whole game also plays as text, by keyboard alone, with the same results.", 5);
      await d.click("Open the 3D scene");
      await d.click("City");
      await d.say("No study with learners has been run yet. What we can show is how it works, and how it was checked.", 6);
    },
  },
};

// Timers, animation frames and both clocks follow the film. CSS animations are moved by hand (see `frame`).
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
    for (const a of document.getAnimations()) {
      a.pause();
      const last = a.effect?.getComputedTiming().endTime ?? 0;
      if (Number.isFinite(last) && a.currentTime + ms >= last) a.finish();
      else a.currentTime += ms;
    }
  };
  window.__cursor = (x, y, down) => {
    let c = document.getElementById("demo-cursor");
    if (!c) {
      c = document.createElement("div");
      c.id = "demo-cursor";
      c.setAttribute("popover", "manual");
      c.style.cssText = "position:fixed;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;width:30px;height:34px;inset:auto;left:0;top:0;filter:drop-shadow(0 2px 3px #0009)";
      c.innerHTML = '<svg width="30" height="34" viewBox="0 0 30 34"><circle cx="4" cy="4" r="0" fill="#ffc94a88"/><path d="M4 3v24l6.500-6 4.200 9.500 4.600-2-4.200-9.300H24z" fill="#fff" stroke="#101f2b" stroke-width="2" stroke-linejoin="round"/></svg>';
      document.body.append(c);
      c.showPopover();
    }
    if (document.querySelector("dialog[open]") && !c.dataset.over) (c.hidePopover(), c.showPopover(), (c.dataset.over = "1"));
    if (!document.querySelector("dialog[open]")) delete c.dataset.over;
    c.style.transform = `translate(${x - 4}px, ${y - 3}px) scale(${down ? 0.85 : 1})`;
  };
};
/** Finds a control by its name, as text or a pattern, marks it and brings it into sight. */
const FIND = ([source, exact, field]) => {
  const want = new RegExp(source);
  const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const nameOf = (el) => (el.getAttribute("aria-label") ?? el.labels?.[0]?.innerText ?? el.innerText ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
  const root = document.querySelector("dialog[open]") ?? document;
  const all = [...root.querySelectorAll(field ? "input:not([type=range]):not([aria-hidden=true])" : "button, label, summary, a")].filter(visible);
  const el = all.find((x) => (exact ? nameOf(x) === source : want.test(nameOf(x)))) ?? (field && all.find((x) => nameOf(x).includes(source)));
  if (!el) return null;
  const box = () => el.getBoundingClientRect();
  const b0 = box();
  if (b0.top < 60 || b0.bottom > innerHeight - 40 || !el.contains(document.elementFromPoint(b0.x + b0.width / 2, b0.y + b0.height / 2))) el.scrollIntoView({ block: "center" });
  const b = box();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

async function record(browser, origin, name) {
  const scene = SCENES[name];
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(CLOCK);
  const saved = scene.from?.();
  if (saved) {
    saved.prefs = { ...saved.prefs, renderer: "3d", reducedMotion: false };
    await page.addInitScript((x) => localStorage.getItem("aftermath.session.v1") ?? localStorage.setItem("aftermath.session.v1", x), JSON.stringify(saved));
  }
  const video = still ? null : spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "fast", resolve(out, `${name}.mp4`)], { stdio: ["pipe", "inherit", "inherit"] });
  const captions = [];
  let [frames, shots, x, y] = [0, 0, W * 0.6, H * 0.55];
  const step = (ms) => page.evaluate((t) => window.__advance(t), ms);
  const picture = async (quality) => Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality })).data, "base64");
  const film = async () => {
    await page.evaluate(([a, b]) => window.__cursor(a, b), [x, y]);
    await step(1000 / fps);
    frames++;
    if (video && !video.stdin.write(await picture(94))) await new Promise((r) => video.stdin.once("drain", r));
  };
  const settle = async (rounds = 12) => {
    // Code, models and textures arrive in real time; the film waits for them, not the viewer.
    for (let i = 0; i < rounds; i++) {
      await step(still ? 60 : 1);
      await page.waitForTimeout(25);
    }
    for (let i = 0; i < 200 && (await page.evaluate(() => document.querySelector(".am3-scene, .bench__apparatus") !== null && document.querySelector(".am3-scene canvas") === null)); i++) (await step(20), await page.waitForTimeout(50));
    // A scene that has just opened: give its models time to come, or the film shows an empty sky.
    const fresh = await page.evaluate(() => {
      const canvas = document.querySelector(".am3-scene canvas");
      const is = canvas !== null && canvas !== window.__seen;
      window.__seen = canvas;
      return is;
    });
    if (fresh) for (let i = 0; i < 60; i++) (await step(40), await page.waitForTimeout(40));
  };
  const d = {
    async wait(seconds) {
      for (let i = 0; i < seconds * fps; i++) still ? await step(1000 / fps) : await film();
    },
    async say(text, seconds) {
      captions.push({ at: frames / fps, text });
      await d.wait(seconds);
      if (still) await d.photo(text);
    },
    async photo(what) {
      writeFileSync(resolve(out, `${name}-${String(++shots).padStart(2, "0")}.jpg`), await picture(80));
      console.log(`${name} ${shots}: ${what}`);
    },
    async point(wanted, field) {
      let spot = null;
      const args = [typeof wanted === "string" ? wanted : wanted.source, typeof wanted === "string" && !field, field];
      for (let i = 0; i < 80 && !spot; i++) {
        spot = await page.evaluate(FIND, args);
        if (!spot) (await step(30), await page.waitForTimeout(40));
      }
      if (!spot) {
        await d.photo(`MISSING ${wanted}`);
        throw new Error(`${name}: no control named ${wanted}`);
      }
      const [x0, y0] = [x, y];
      const n = Math.round(fps * Math.min(0.75, 0.3 + Math.hypot(spot.x - x, spot.y - y) / 2200));
      for (let i = 1; i <= n; i++) {
        const e = 1 - (1 - i / n) ** 3;
        [x, y] = [x0 + (spot.x - x0) * e, y0 + (spot.y - y0) * e];
        if (!still) await film();
      }
      await page.mouse.move(x, y);
    },
    async click(wanted) {
      await d.point(wanted, false);
      await d.wait(0.12);
      await page.mouse.click(x, y);
      await settle();
      await d.wait(0.35);
      if (still) await d.photo(`click ${wanted}`);
    },
    async type(label, value, part) {
      await d.point(label, true);
      await page.mouse.click(x, y);
      await page.keyboard.press("Control+A");
      for (const digit of String(value)) {
        await page.keyboard.type(digit);
        await d.wait(0.09);
      }
      await page.keyboard.press("Enter");
      await settle(4);
      await d.wait(0.25);
      if (still) await d.photo(`type ${label} ${value}${part ? " (bench)" : ""}`);
    },
    async scroll(by, seconds) {
      const n = Math.max(1, Math.round(seconds * fps));
      let done = 0;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const to = Math.round(by * t * t * (3 - 2 * t));
        await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "instant" }), to - done);
        done = to;
        still ? await step(1000 / fps) : await film();
      }
      if (still) await d.photo(`scroll ${by}`);
    },
    /** Films until a heading holds the words. */
    async until(words, atMost) {
      for (let i = 0; i < atMost * fps; i++) {
        if (await page.evaluate((w) => [...document.querySelectorAll("h1, h2")].some((h) => h.textContent.includes(w)), words)) return void (still && (await d.photo(`until ${words}`)));
        still ? (await step(1000 / fps), await page.waitForTimeout(2)) : await film();
      }
      await d.photo(`NEVER ${words}`);
      throw new Error(`${name}: "${words}" did not come within ${atMost} s`);
    },
  };
  await page.goto(`${origin}/?lab=off&quality=full`);
  const load = async () => {
    for (let i = 0; i < 60; i++) (await step(40), await page.waitForTimeout(60));
  };
  await load();
  if (saved) {
    const spot = await page.evaluate(FIND, ["Continue", true, false]);
    await page.mouse.click(spot.x, spot.y);
    await load();
  }
  try {
    await scene.play(d);
  } finally {
    if (video) {
      const ended = new Promise((r) => video.on("close", r));
      video.stdin.end();
      await ended;
    }
    await context.close();
  }
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify({ seconds: frames / fps, captions }, null, 1));
  if (errors.length) throw new Error(`${name}: page errors: ${errors.join(" | ")}`);
  console.log(`${name}: ${(frames / fps).toFixed(1)} s`);
}

/** One caption strip as a picture, set in the game's own typeface. */
async function strip(page, text, file) {
  await page.evaluate((t) => (document.getElementById("t").textContent = t), text);
  await page.locator("#s").screenshot({ path: file });
}

async function join(browser, origin) {
  const names = Object.keys(SCENES);
  const meta = names.map((n) => JSON.parse(readFileSync(resolve(out, `${n}.json`), "utf8")));
  const page = await browser.newPage({ viewport: { width: 1920, height: 200 } });
  await page.goto(`${origin}/?lab=off`);
  await page.evaluate((h) => {
    document.body.innerHTML = `<div id="s" style="width:1920px;height:${h}px;box-sizing:border-box;padding:0 90px;display:grid;place-items:center;text-align:center;background:#0f1e29;color:#fbf4e2;font:600 38px/1.2 'Figtree Variable',sans-serif;text-wrap:balance"><span id="t"></span></div>`;
  }, STRIP);
  await page.evaluate(() => document.fonts.load("600 38px 'Figtree Variable'"));
  const [list, srt, texts] = [[], [], []];
  const stamp = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace(".", ",");
  let at = 0;
  for (const m of meta) {
    m.captions.forEach((c, i) => texts.push({ from: at + (i === 0 ? 0 : c.at), text: c.text }));
    at += m.seconds;
  }
  for (const [i, c] of texts.entries()) {
    const file = resolve(out, `caption-${String(i).padStart(2, "0")}.png`);
    await strip(page, c.text, file);
    const to = texts[i + 1]?.from ?? at;
    list.push(`file '${file}'\nduration ${(to - c.from).toFixed(3)}`);
    srt.push(`${i + 1}\n${stamp(c.from)} --> ${stamp(to)}\n${c.text}\n`);
    if (i === texts.length - 1) list.push(`file '${file}'`);
  }
  writeFileSync(resolve(out, "captions.txt"), list.join("\n"));
  writeFileSync(resolve(out, "scenes.txt"), names.map((n) => `file '${resolve(out, `${n}.mp4`)}'`).join("\n"));
  writeFileSync(resolve(out, "demo.srt"), srt.join("\n"));
  const end = (at - 0.8).toFixed(2);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", resolve(out, "scenes.txt"), "-f", "concat", "-safe", "0", "-i", resolve(out, "captions.txt"), "-filter_complex", `[1:v]fps=${fps},format=yuv420p[c];[0:v]format=yuv420p[g];[g][c]vstack=inputs=2:shortest=1,fade=in:0:15,fade=out:st=${end}:d=0.8[v]`, "-map", "[v]", "-t", at.toFixed(2), "-c:v", "libx264", "-crf", "19", "-preset", "medium", "-movflags", "+faststart", resolve(out, "demo.mp4")]);
  console.log(`demo.mp4: ${at.toFixed(1)} s, ${texts.length} captions`);
}

mkdirSync(out, { recursive: true });
const { origin, close } = await serve(resolve(here, "../dist"));
const gpu = existsSync("/dev/dri/renderD128");
const browser = await chromium.launch({ channel: "chromium", args: [...(flag("join") ? [] : [`--force-device-scale-factor=${SCALE}`]), ...(gpu ? ["--use-angle=gl-egl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]), "--ignore-gpu-blocklist"] });
let failed = false;
try {
  if (flag("join")) await join(browser, origin);
  else for (const name of arg("only", Object.keys(SCENES).join(",")).split(",")) await record(browser, origin, name).catch((e) => ((failed = true), console.log(`FAILED ${e.message}`)));
} finally {
  await browser.close();
  close();
}
process.exit(failed ? 1 : 0);
