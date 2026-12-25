// Fields. The reservoir, the compost store and the terraces, each terrace with its two amounts.
import { moduleFor, totalAllocated, totalCompost, type HarvestState } from "@aftermath/simulation";
import { Thing } from "../Thing.js";
import { Amount, announce } from "../ui.js";
import type { Board, BoardProps } from "./index.js";

function Plan({ scenario, state: base, act, onInvalid }: BoardProps) {
  const state = base as HarvestState;
  const entities = moduleFor(scenario).entities(state, scenario);
  const planning = state.status === "planning";
  const waterLeft = state.reservoir.initial - totalAllocated(state);
  const compostLeft = state.compost.initial - totalCompost(state);
  return (
    <>
      {planning && (
        <p className="remaining">
          Still to assign: <strong>{waterLeft} L</strong> of {state.reservoir.initial} L of water, <strong>{compostLeft}</strong> of {state.compost.initial} compost units.
        </p>
      )}
      <div className="things">
        {entities.map((e) => {
          const f = state.fields.find((x) => x.id === e.id);
          return (
            <Thing key={e.id} entity={e} state={state} act={act}>
              {f && planning && (
                <>
                  <Amount
                    id={`water-${f.id}`}
                    label={`Water for ${f.name}`}
                    unit="L"
                    step={10}
                    value={f.waterAllocated}
                    onInvalid={onInvalid}
                    onCommit={(liters) => {
                      const refused = act({ type: "allocate", fieldId: f.id, liters });
                      if (!refused) announce(`${f.name} gets ${liters} litres. ${waterLeft + f.waterAllocated - liters} litres still to assign.`);
                      return refused;
                    }}
                  />
                  <Amount
                    id={`compost-${f.id}`}
                    label={`Compost for ${f.name}`}
                    unit="units"
                    step={1}
                    value={f.compostAllocated}
                    onInvalid={onInvalid}
                    onCommit={(units) => {
                      const refused = act({ type: "compost", fieldId: f.id, units });
                      if (!refused) announce(`${f.name} gets ${units} compost units. ${compostLeft + f.compostAllocated - units} units still to assign.`);
                      return refused;
                    }}
                  />
                </>
              )}
            </Thing>
          );
        })}
      </div>
      {planning && (
        <button type="button" className="quiet" onClick={() => act({ type: "clear" })}>
          Clear the plan
        </button>
      )}
    </>
  );
}

const nameOf = (scenario: BoardProps["scenario"], id: unknown): string =>
  (moduleFor(scenario).init(scenario) as HarvestState).fields.find((f) => f.id === id)?.name ?? String(id);

export const harvestBoard: Board = {
  Plan,
  actionWords(a, scenario) {
    if (a.type === "allocate") return `Water for ${nameOf(scenario, a.fieldId)} set to ${String(a.liters)} L`;
    if (a.type === "compost") return `Compost for ${nameOf(scenario, a.fieldId)} set to ${String(a.units)} units`;
    if (a.type === "clear") return "Plan cleared";
    return null;
  },
  metricWords(key, scenario) {
    const field = /^field:(.+):yield$/.exec(key);
    if (field) return `${nameOf(scenario, field[1])} harvest (kg)`;
    const known: Record<string, string> = {
      reservoirRemaining: "Water left in the reservoir (L)",
      waterAllocated: "Water assigned (L)",
      compostUsed: "Compost used (units)",
      minFieldPct: "Lowest terrace, percent of its full harvest",
    };
    return known[key] ?? null;
  },
};
