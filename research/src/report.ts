// pnpm report: write docs/evaluation/synthetic.md from research/results/synthetic-eval.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Results } from "./evaluate.js";
import { render } from "./render.js";

const root = resolve(import.meta.dirname, "../..");
const results = JSON.parse(readFileSync(join(root, "research/results/synthetic-eval.json"), "utf8")) as Results;
const dir = join(root, "docs/evaluation");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "synthetic.md"), render(results));
console.log(`docs/evaluation/synthetic.md written from results ${results.fingerprint}`);
