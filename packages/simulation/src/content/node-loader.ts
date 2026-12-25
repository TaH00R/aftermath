// Node-only content loading: reads /content, validates against the JSON Schemas, then semantically.
// Browser code imports the JSON through the bundler instead and never touches this file.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { Cause, ContentBundle } from "@aftermath/contracts";
import { validateCauses } from "../objects.js";
import { resolveBundle, type RawBundle } from "./resolve.js";
import { validateContent } from "./validate.js";

const FOLDERS = ["concepts", "scenarios", "misconceptions", "interventions", "assessments"] as const;
const SCHEMA_FOR: Record<(typeof FOLDERS)[number], string> = {
  concepts: "concept",
  scenarios: "scenario",
  misconceptions: "misconception",
  interventions: "intervention",
  assessments: "assessment",
};

function readFolder(dir: string): { items: Record<string, unknown>[]; errors: string[] } {
  const items: Record<string, unknown>[] = [];
  const errors: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(join(dir, file), "utf8"));
      if (!Array.isArray(parsed)) errors.push(`${file}: expected a JSON array`);
      else items.push(...(parsed as Record<string, unknown>[]));
    } catch (e) {
      errors.push(`${file}: ${(e as Error).message}`);
    }
  }
  return { items, errors };
}

export interface LoadedContent {
  bundle: ContentBundle;
  errors: string[];
}

/** Every schema file, registered under its $id. */
function schemasIn(contentDir: string): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
  const schemaDir = join(contentDir, "schemas");
  for (const file of readdirSync(schemaDir).filter((f) => f.endsWith(".schema.json"))) {
    ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, file), "utf8")) as object);
  }
  return ajv;
}

/**
 * The causes a learner can claim. They are loaded beside the bundle, not in it: the learning model does not read
 * them, so the Python port and its fixtures do not either.
 */
export function loadCauses(contentDir: string, bundle: ContentBundle): { causes: Cause[]; errors: string[] } {
  const { items, errors: read } = readFolder(join(contentDir, "causes"));
  const errors = read.map((e) => `causes/${e}`);
  const validate = schemasIn(contentDir).getSchema("https://aftermath.local/schemas/cause.schema.json");
  if (!validate) return { causes: [], errors: [...errors, "missing schema for causes"] };
  for (const item of items) {
    if (!validate(item)) for (const err of validate.errors ?? []) errors.push(`causes ${String(item.id)}: ${err.instancePath || "/"} ${err.message ?? "invalid"}`);
  }
  const causes = items as unknown as Cause[];
  return { causes, errors: errors.length ? errors : validateCauses(causes, bundle.scenarios) };
}

export function loadContent(contentDir: string): LoadedContent {
  const errors: string[] = [];
  const raw = {} as Record<(typeof FOLDERS)[number], Record<string, unknown>[]>;
  for (const folder of FOLDERS) {
    const r = readFolder(join(contentDir, folder));
    raw[folder] = r.items;
    errors.push(...r.errors.map((e) => `${folder}/${e}`));
  }
  let bundle: ContentBundle;
  try {
    bundle = resolveBundle(raw as unknown as RawBundle);
  } catch (e) {
    return { bundle: { concepts: [], scenarios: [], misconceptions: [], interventions: [], assessments: [] }, errors: [...errors, (e as Error).message] };
  }

  const ajv = schemasIn(contentDir);
  for (const folder of FOLDERS) {
    const validate = ajv.getSchema(`https://aftermath.local/schemas/${SCHEMA_FOR[folder]}.schema.json`);
    if (!validate) {
      errors.push(`missing schema for ${folder}`);
      continue;
    }
    for (const item of bundle[folder] as unknown as Record<string, unknown>[]) {
      if (!validate(item))
        for (const err of validate.errors ?? []) errors.push(`${folder} ${String(item.id)}: ${err.instancePath || "/"} ${err.message ?? "invalid"}`);
    }
  }
  // Semantic checks assume the shapes are right, so run them only on schema-valid content.
  if (errors.length === 0) errors.push(...validateContent(bundle));
  return { bundle, errors };
}
