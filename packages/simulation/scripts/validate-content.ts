// pnpm validate:content exits non-zero when authored content is invalid. Runs in CI.
import { resolve } from "node:path";
import { loadCauses, loadContent } from "../src/content/node-loader.js";

const dir = resolve(import.meta.dirname, "../../../content");
const { bundle, errors } = loadContent(dir);
const { causes, errors: causeErrors } = loadCauses(dir, bundle);
errors.push(...causeErrors);
if (errors.length) {
  console.error(`Content invalid (${errors.length} problem${errors.length === 1 ? "" : "s"}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(
  `Content valid: ${bundle.concepts.length} concepts, ${bundle.scenarios.length} scenarios, ${bundle.misconceptions.length} misconceptions, ` +
    `${bundle.interventions.length} interventions, ${bundle.assessments.length} assessments, ${causes.length} causes.`,
);
