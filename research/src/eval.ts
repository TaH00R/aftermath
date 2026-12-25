// pnpm eval: run the whole synthetic evaluation and write research/results/synthetic-eval.json.
// Everything in the file is reproducible byte for byte except the "timing" block at the end.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { timing } from "./engineering.js";
import { evaluate, load, type Results } from "./evaluate.js";

const root = resolve(import.meta.dirname, "../..");
const { content, cases } = load(root);
const results: Results = { ...evaluate(content, cases), timing: timing(content) };
const dir = join(root, "research/results");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "synthetic-eval.json"), `${JSON.stringify(results, null, 2)}\n`);

const a = results.authored;
console.log(`synthetic evaluation written to research/results/synthetic-eval.json (fingerprint ${results.fingerprint})`);
console.log(`  ${a.counts.cases} authored cases, ${results.simulated.learners} simulated learners, ${results.engineering.plans} seeded plans; no learner took part`);
console.log(`  authored cases: top-1 ${a.overall.top1.k}/${a.overall.top1.n}, top-2 ${a.overall.top2.k}/${a.overall.top2.n}, abstained ${a.overall.whenAmbiguous.k}/${a.overall.whenAmbiguous.n} ambiguous and ${a.overall.whenKnown.k}/${a.overall.whenKnown.n} others`);
