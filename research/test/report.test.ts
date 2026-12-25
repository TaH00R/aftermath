import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fnv1a64 } from "@aftermath/simulation";
import { authoredStudy } from "../src/authored.js";
import { load, type Results } from "../src/evaluate.js";
import { render } from "../src/render.js";

const root = resolve(import.meta.dirname, "../..");
const results = JSON.parse(readFileSync(resolve(root, "research/results/synthetic-eval.json"), "utf8")) as Results;
const md = render(results);
const stale = "the results are out of date: run pnpm eval, then pnpm report, in research/";

describe("the committed results", () => {
  const { content, cases } = load(root);

  it("were computed from the content and the cases in the repository", () => {
    expect(results.meta.content.fingerprint, stale).toBe(fnv1a64(JSON.stringify(content)));
    expect(results.meta.cases.fingerprint, stale).toBe(fnv1a64(JSON.stringify(cases)));
  });

  it("hold the authored-case study exactly as the code computes it now", () => {
    expect(JSON.stringify(authoredStudy(content, cases)), stale).toBe(JSON.stringify(results.authored));
  });
});

describe("the generated report", () => {
  it("is the committed file, so no number in it is typed by hand", () => {
    expect(readFileSync(resolve(root, "docs/evaluation/synthetic.md"), "utf8")).toBe(md);
  });

  it("says what it is not before the first table, and labels every table as synthetic", () => {
    const captions = md.split("\n").filter((line) => line.startsWith("**Table "));
    expect(captions.length).toBeGreaterThan(15);
    for (const caption of captions) expect(caption).toMatch(/synthetic/);
    expect(md.indexOf("## What this is not")).toBeGreaterThan(0);
    expect(md.indexOf("## What this is not")).toBeLessThan(md.indexOf("**Table 1 "));
    expect(md).toContain("No learner took part");
    expect(md).toContain(results.fingerprint);
  });

  it("uses no em dash or en dash, and does not call the model trained or validated", () => {
    expect(md).not.toMatch(/[\u2013\u2014]/);
    expect(md).not.toMatch(/\b(trained|validated)\b/i);
  });
});
