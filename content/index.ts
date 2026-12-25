// Bundler entry for authored content (browser builds import this; Node tooling reads the folders directly).
// Every JSON file must be listed here: a test compares this bundle with what is on disk.
import assessmentsExchange from "./assessments/exchange.json";
import assessmentsFields from "./assessments/fields.json";
import conceptsExchange from "./concepts/exchange.json";
import conceptsFields from "./concepts/fields.json";
import interventionsExchange from "./interventions/exchange.json";
import interventionsFields from "./interventions/fields.json";
import misconceptionsExchange from "./misconceptions/exchange.json";
import misconceptionsFields from "./misconceptions/fields.json";
import scenariosExchange from "./scenarios/exchange.json";
import scenariosHarvest from "./scenarios/harvest.json";

/** Unresolved content: pass to resolveBundle() from @aftermath/simulation before use. */
export const rawContent = {
  concepts: [...conceptsExchange, ...conceptsFields],
  scenarios: [...scenariosExchange, ...scenariosHarvest],
  misconceptions: [...misconceptionsExchange, ...misconceptionsFields],
  interventions: [...interventionsExchange, ...interventionsFields],
  assessments: [...assessmentsExchange, ...assessmentsFields],
};
