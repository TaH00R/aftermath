// The finale: the four parts of one city. Its settings can be changed between weeks, so the controls stay while it runs.
import { CITY, LINKS, nexus, spareKw, type Entity, type NexusState } from "@aftermath/simulation";
import { Button, DataTable, Disclosure, Meter, StatusTag } from "../../ui/kit/index.js";
import { announce } from "../ui.js";
import { Amount, InWords } from "./harvest.js";
import type { Board, BoardProps } from "./index.js";

function Part({ entity, state, act, onInvalid }: { entity: Entity; state: NexusState; act: BoardProps["act"]; onInvalid: BoardProps["onInvalid"] }) {
  const free = spareKw(state);
  const open = state.status !== "complete";
  const share = (to: "pump" | "market", name: string) => (kw: number) => {
    const refused = act({ type: "share", to, kw });
    const now = to === "pump" ? state.pumpKw : state.marketKw;
    if (!refused) announce(`The ${name} gets ${kw} kW. ${free + now - kw} kW is not used.`);
    return refused;
  };
  return (
    <section aria-labelledby={`part-${entity.id}`}>
      <header className="harvest__field-head">
        <h3 id={`part-${entity.id}`} className="harvest__name">
          {entity.label}
        </h3>
        <StatusTag status={entity.status}>{entity.statusText}</StatusTag>
      </header>
      {open && entity.id === "fields" && (
        <Amount id="share-pump" label="Power for the pump" hint={`Each kW lifts ${CITY.litresPerKw} L a week. The food comes a week later, 2 kg for each litre.`} unit="kW" unitLabel="kilowatts" step={5} top={CITY.pumpMaxKw} most={state.pumpKw + free} value={state.pumpKw} onInvalid={onInvalid} send={share("pump", "pump")} />
      )}
      {open && entity.id === "exchange" && (
        <Amount id="share-market" label="Power for the market" hint={`Each kW sells up to ${CITY.soldKgPerKw} kg of spare food a week, ${CITY.kgPerCredit} kg for 1 credit.`} unit="kW" unitLabel="kilowatts" step={5} top={CITY.marketMaxKw} most={state.marketKw + free} value={state.marketKw} onInvalid={onInvalid} send={share("market", "market")} />
      )}
      {open && entity.id === "foundry" && (
        <Amount
          id="repairs" label="Lines to repair each week" hint={`${CITY.lineCredits} credits each, when there are enough. Each adds ${CITY.lineKw} kW from the next week. At most ${CITY.linesPerWeek} a week.`} unit="lines" step={1} top={CITY.linesPerWeek} value={state.lines} onInvalid={onInvalid}
          send={(lines) => {
            const refused = act({ type: "repairs", lines });
            if (!refused) announce(`${lines} lines a week, while the credits last.`);
            return refused;
          }}
        />
      )}
      <dl className="harvest__facts">
        {entity.facts.map((x) => (
          <div key={x.label}>
            <dt>{x.label}</dt>
            <dd>{x.value}</dd>
          </div>
        ))}
      </dl>
      <InWords entity={entity} state={state} act={act} />
    </section>
  );
}

const Power = ({ state }: { state: NexusState }) => <Meter label="Power still to share" value={spareKw(state)} max={state.powerKw} unit="kW" unitLabel="kilowatts" />;

/** Every week that has run, and the rules that join the districts. The scene's lines show the same links. */
function Record({ state }: { state: NexusState }) {
  return (
    <>
      {state.weeks.length > 0 && (
        <DataTable
          caption="Week by week"
          rowHeader="Week"
          columns={[
            { key: "pumped", header: "Pumped", numeric: true },
            { key: "food", header: "Food in", numeric: true },
            { key: "sold", header: "Sold", numeric: true },
            { key: "lines", header: "Lines repaired", numeric: true },
            { key: "hungry", header: "Short", numeric: true },
          ]}
          rows={state.weeks.map((w, i) => ({ key: String(i), header: `Week ${i + 1}`, cells: { pumped: `${w.pumpedL} L`, food: `${w.arrivedKg} kg`, sold: `${w.soldKg} kg`, lines: `${w.lines}`, hungry: `${w.hungryKg} kg` } }))}
        />
      )}
      <Disclosure summary="How the districts are joined">
        <ul className="crisis__lines">
          {LINKS.map((l) => (
            <li key={l.id}>
              {l.from} to {l.to}: {l.what}. {l.lag}.
            </li>
          ))}
        </ul>
      </Disclosure>
    </>
  );
}

function Plan({ scenario, state: base, act, onInvalid }: BoardProps) {
  const state = base as NexusState;
  return (
    <div className="harvest__plan" data-status={state.status}>
      <div className="harvest__supply">
        <Power state={state} />
      </div>
      <ul className="harvest__fields">
        {nexus.entities(state, scenario).map((e) => (
          <li key={e.id} className="harvest__field">
            <Part entity={e} state={state} act={act} onInvalid={onInvalid} />
          </li>
        ))}
      </ul>
      <Record state={state} />
      {state.status === "planning" && (
        <Button className="harvest__clear" icon="reset" onClick={() => act({ type: "clear" })}>
          Clear the plan
        </Button>
      )}
    </div>
  );
}

function Detail({ id, scenario, state: base, act, onInvalid }: BoardProps & { id: string }) {
  const state = base as NexusState;
  const entity = nexus.entities(state, scenario).find((e) => e.id === id);
  if (!entity) return null;
  return (
    <div className="harvest__plan" data-status={state.status}>
      <Power state={state} />
      <Part key={id} entity={entity} state={state} act={act} onInvalid={onInvalid} />
      <Record state={state} />
    </div>
  );
}

const METRICS: Record<string, string> = { hungryKg: "Food people went without (kg)", powerKw: "Grid power (kW)", foodKg: "Food in store (kg)", waterL: "Water left (L)", credits: "Credits", harvestKg: "Food grown (kg)", soldKg: "Food sold (kg)", linesRepaired: "Lines repaired" };

export const nexusBoard: Board = {
  Plan,
  Detail,
  canClear: true,
  weekly: true,
  stepLabel: () => "Run one week",
  actionWords(a) {
    if (a.type === "share") return `Power for the ${String(a.to)} set to ${String(a.kw)} kW`;
    if (a.type === "repairs") return `Repairs set to ${String(a.lines)} lines a week`;
    if (a.type === "clear") return "Plan cleared";
    if (a.type === "step") return "One week ran";
    return null;
  },
  metricWords: (key) => METRICS[key] ?? null,
};
