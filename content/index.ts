// Bundler entry for authored content (browser builds import this; Node tooling reads the folders directly).
// Every JSON file must be listed here: a test compares this bundle with what is on disk.
import assessmentsFields from "./assessments/fields.json";
import conceptsFields from "./concepts/fields.json";
import interventionsFields from "./interventions/fields.json";
import misconceptionsFields from "./misconceptions/fields.json";
import scenariosHarvest from "./scenarios/harvest.json";

/** Unresolved content: pass to resolveBundle() from @aftermath/simulation before use. */
export const rawContent = {
  concepts: [...conceptsFields],
  scenarios: [...scenariosHarvest],
  misconceptions: [...misconceptionsFields],
  interventions: [...interventionsFields],
  assessments: [...assessmentsFields],
};
