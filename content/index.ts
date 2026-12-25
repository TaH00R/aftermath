// Bundler entry for authored content (browser builds import this; Node tooling reads the folders directly).
// Every JSON file must be listed here: a test compares this bundle with what is on disk.
import assessmentsExchange from "./assessments/exchange.json";
import assessmentsFields from "./assessments/fields.json";
import assessmentsFoundry from "./assessments/foundry.json";
import conceptsExchange from "./concepts/exchange.json";
import conceptsFields from "./concepts/fields.json";
import conceptsFoundry from "./concepts/foundry.json";
import interventionsExchange from "./interventions/exchange.json";
import interventionsFields from "./interventions/fields.json";
import interventionsFoundry from "./interventions/foundry.json";
import misconceptionsExchange from "./misconceptions/exchange.json";
import misconceptionsFields from "./misconceptions/fields.json";
import misconceptionsFoundry from "./misconceptions/foundry.json";
import scenariosExchange from "./scenarios/exchange.json";
import scenariosFoundry from "./scenarios/foundry.json";
import scenariosHarvest from "./scenarios/harvest.json";

/** Unresolved content: pass to resolveBundle() from @aftermath/simulation before use. */
export const rawContent = {
  concepts: [...conceptsExchange, ...conceptsFields, ...conceptsFoundry],
  scenarios: [...scenariosExchange, ...scenariosFoundry, ...scenariosHarvest],
  misconceptions: [...misconceptionsExchange, ...misconceptionsFields, ...misconceptionsFoundry],
  interventions: [...interventionsExchange, ...interventionsFields, ...interventionsFoundry],
  assessments: [...assessmentsExchange, ...assessmentsFields, ...assessmentsFoundry],
};
