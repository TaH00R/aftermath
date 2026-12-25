// Node-only content loading: reads /content, validates against the JSON Schemas, then semantically.
// Browser code imports the JSON through the bundler instead and never touches this file.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ContentBundle } from "@aftermath/contracts";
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

  const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
  const schemaDir = join(contentDir, "schemas");
  for (const file of readdirSync(schemaDir).filter((f) => f.endsWith(".schema.json"))) {
    ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, file), "utf8")) as object);
  }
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
