// Checks that the film's story is the engine's, and writes the three files that state it in words:
// the captions, the transcript and the status list. `pnpm test` fails when any of them is out of date;
// `pnpm test -u` rewrites them.
import { describe, expect, it } from "vitest";
import { STATE_LABEL, STATE_SYMBOL, STATUS } from "@aftermath/showcase";
import { byNeed, captions, diagnosis, equal, explanations, leading, limits, lines, n, observations, pct, T, threshold, vtt } from "../film/src/story";

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const clock = (frame: number): string => `${Math.floor(frame / T.fps / 60)}:${String(Math.floor(frame / T.fps) % 60).padStart(2, "0")}`;
const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;

describe("the film tells the copy deck's example with the engine's numbers", () => {
  it("starts from the scenario's real quantities", () => {
    expect(limits).toMatchObject({ reservoir: 1000, compost: 15, target: 1800 });
    expect(limits.fields.map((f) => f.waterDemand)).toEqual([200, 300, 500]);
    expect(equal.water.reduce((a, b) => a + b, 0)).toBe(limits.reservoir);
    expect(byNeed.water).toEqual(limits.fields.map((f) => f.waterDemand));
  });
  it("equal shares: 1,668 kg, 166 litres of runoff, the rice short of water", () => {
    expect(equal.result).toMatchObject({ ok: true, totalYield: 1668, runoff: 166, target: 1800, reservoirLeft: 0 });
    expect(equal.result.fields.map((f) => f.runoff)).toEqual([133, 33, 0]);
    expect(equal.result.fields.map((f) => f.limiting)).toEqual(["none", "none", "water"]);
    expect(equal.result.objectives.some((o) => o.met)).toBe(false);
    expect(lines.short).toBe("The rice goes short");
  });
  it("by need with compost on B: 2,000 kg, nothing wasted", () => {
    expect(byNeed.result).toMatchObject({ ok: true, totalYield: 2000, runoff: 0, reservoirLeft: 0 });
    expect(byNeed.result.fields.every((f) => f.growth === 1)).toBe(true);
    expect(byNeed.result.objectives.every((o) => o.met)).toBe(true);
  });
  it("draws only what the engine computed", () => {
    for (const plan of [equal, byNeed]) {
      // crops come up on the wet share of a terrace, so that share has to be the engine's growth
      plan.result.fields.forEach((f) => expect(Math.min(1, f.waterAllocated / f.waterDemand)).toBeCloseTo(f.growth, 9));
      // the store fills with the terraces' harvests and the gutter with their runoff
      expect(plan.result.fields.reduce((sum, f) => sum + f.harvest, 0)).toBe(plan.result.totalYield);
      expect(plan.result.fields.reduce((sum, f) => sum + f.runoff, 0)).toBe(plan.result.runoff);
    }
  });
  it("keeps seven explanations open after the equal-shares run and names none", () => {
    expect(explanations.map((e) => e.label)).toEqual([
      "Sound reasoning", "Equal shares seem fair", "More water always helps", "Inputs add up", "Unclear instructions", "Interaction friction", "Something else",
    ]);
    for (const stage of [0, 1, 2]) expect(explanations.reduce((sum, e) => sum + (e.p[stage] ?? 0), 0)).toBeCloseTo(1, 9);
    expect(observations).toHaveLength(2);
    expect(diagnosis.abstain).toBe(true);
    expect(leading?.label).toBe("Equal shares seem fair");
    expect(leading?.p[2]).toBeLessThan(threshold);
    expect(explanations.every((e) => (e.p[2] ?? 0) > 0)).toBe(true);
    expect(diagnosis.recommended).not.toBeNull();
  });
  it("has captions in order, inside the film, slow enough to read", () => {
    captions.forEach((cue, i) => {
      expect(cue.to).toBeGreaterThan(cue.from);
      if (i > 0) expect(cue.from).toBeGreaterThanOrEqual(captions[i - 1]?.to ?? 0);
      // 3.5 words a second is a fast but ordinary subtitle rate
      expect(words(cue.text) / (cue.to - cue.from), cue.text).toBeLessThanOrEqual(3.5);
    });
    expect(captions.at(-1)?.to).toBeCloseTo(T.duration / T.fps, 6);
  });
});

const row = (frame: number, onScreen: string[], picture: string): string =>
  `  <li>\n    <time datetime="PT${Math.floor(frame / T.fps)}S">${clock(frame)}</time>\n` +
  (onScreen.length ? `    <p class="said">${onScreen.map((line) => `<span>${esc(line)}</span>`).join(" ")}</p>\n` : "") +
  `    <p>${esc(picture)}</p>\n  </li>`;

const [a, b, c] = limits.fields;
const fieldTag = (f: (typeof limits.fields)[number] | undefined): string => (f ? `${f.name}, ${f.crop}, needs ${n(f.waterDemand)} litres` : "");

const transcript = (): string =>
  [
    `<ol class="transcript">`,
    row(0, [lines.setup], `The film opens close on a model of a valley on a dark plinth: a concrete reservoir with a glass front, full of water, above three walled terraces. Each terrace is as wide as its need. A readout says ${n(limits.reservoir)} litres. The camera moves back and a label lands under each terrace: ${fieldTag(a)}. ${fieldTag(b)}. ${fieldTag(c)}.`),
    row(T.equal, [lines.equal], `The camera comes round to the front. A number appears above each of the three gates: ${equal.water.map(n).join(", ")}. The soil of ${b?.name ?? ""} darkens and its label adds ${n(limits.compost)} units of compost.`),
    row(T.run1, [lines.runoff, lines.short], `The gates open and three equal streams run down. The reservoir readout falls to ${n(equal.result.reservoirLeft)}. ${a?.name ?? ""} is wet all over before its stream stops, and the rest pours off its edge into a gutter. ${b?.name ?? ""} spills a little. The front of ${c?.name ?? ""} stays dry, and nothing grows there.`),
    row(T.gauge1, [`${n(equal.result.totalYield)} kg`, `${n(equal.result.target)} kg needed`], `Crops come up on the wet soil. A glass store beside the terraces fills as they grow, and stops below the ring that marks the target.`),
    row(T.why, [lines.why], `The picture of the valley closes to a window on the left. On the right, one bar that stands for 100% divides into ${explanations.length} bars, one for each explanation. A line is drawn at ${pct(threshold)}. No bar is removed at any point.`),
    row(T.seen1, [`Seen: ${observations[0]?.answer ?? ""}`], `The first observation arrives. The window moves in on the three gates and their numbers, ${equal.water.map(n).join(", ")}. The bars change length.`),
    row(T.seen2, [`Seen: ${observations[1]?.answer ?? ""}`], `The second observation arrives. The window moves down to the terraces and their labels, where ${b?.name ?? ""} has ${n(limits.compost)} units of compost. The bars change again. The longest bar, "${leading?.label ?? ""}", ends at ${pct(leading?.p[2] ?? 0)}, below the line.`),
    row(T.reason, [lines.reason, lines.next], `The model's own sentence replaces the heading. The step it would offer next appears under the bars. The window shows the whole valley again.`),
    row(T.byNeed, [lines.byNeed], `The window opens to the full picture. The water goes back into the reservoir. The numbers at the gates change to ${byNeed.water.map(n).join(", ")}.`),
    row(T.run2, [lines.noRunoff, `${n(byNeed.result.totalYield)} kg`], `The gates open again. The three streams are now different widths. Every terrace is wet to its front edge when the water stops, and the gutter stays dry. Crops grow on all three terraces. The store passes its ring and fills.`),
    row(T.status, [lines.status, lines.name, lines.concept], `The camera pulls back from the green valley, which turns slowly. The status line is set in type under it. The name arrives last, above the status line.`),
    `</ol>`,
    `<table class="beliefs">`,
    `  <caption>The seven explanations in the film, with the probability the model gives each one</caption>`,
    `  <thead><tr><th scope="col">Explanation</th><th scope="col">Before any observation</th><th scope="col">After one</th><th scope="col">After two</th></tr></thead>`,
    `  <tbody>`,
    ...explanations.map((e) => `    <tr><th scope="row">${esc(e.label)}</th>${e.p.map((p) => `<td>${pct(p)}</td>`).join("")}</tr>`),
    `  </tbody>`,
    `</table>`,
    "",
  ].join("\n");

const status = (): string =>
  [
    `<ul class="status-list">`,
    ...STATUS.map(
      (item) =>
        `  <li data-state="${item.state}">\n    <span class="state"><span aria-hidden="true">${STATE_SYMBOL[item.state]}</span> ${esc(STATE_LABEL[item.state])}</span>\n` +
        `    <strong>${esc(item.label)}</strong>\n    <span class="note">${esc(item.note)}</span>\n  </li>`,
    ),
    `</ul>`,
    "",
  ].join("\n");

describe("the words that ship with the film are current", () => {
  it("captions.vtt", () => expect(vtt()).toMatchFileSnapshot("../public/film/captions.vtt"));
  it("transcript", () => expect(transcript()).toMatchFileSnapshot("./generated/transcript.html"));
  it("status list", () => expect(status()).toMatchFileSnapshot("./generated/status.html"));
});
