// Exchange. The budget still to commit and the price change after the opening, then each good: its givens and
// its order while planning, its state in the engine's words once the market opens. The schematic is in
// exchange-scene.tsx. It reuses the Harvest board's layout classes and its Amount and InWords controls.
import { moduleFor, spent, takings, type Entity, type ExchangeState } from "@aftermath/simulation";
import { Button, Meter, Readout, StatusTag } from "../../ui/kit/index.js";
import { announce } from "../ui.js";
import { ExchangeScene } from "./exchange-scene.js";
import { Amount, InWords } from "./harvest.js";
import type { Board, BoardProps } from "./index.js";

function Facts({ entity }: { entity: Entity }) {
  return (
    <dl className="harvest__facts">
      {entity.facts.map((x) => (
        <div key={x.label}>
          <dt>{x.label}</dt>
          <dd>{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The pieces of the board: the plan shows them all, the scene's panel one at a time. */
function pieces({ scenario, state: base, act, onInvalid }: BoardProps) {
  const state = base as ExchangeState;
  const entities = moduleFor(scenario).entities(state, scenario);
  const planning = state.status === "planning";
  const { budget, market } = state;
  const left = budget.initial - spent(state);
  const profit = takings(state) - spent(state);
  const byId = (id: string) => entities.find((e) => e.id === id)!;
  const marketEntity = byId("market");
  const goodPart = (entity: Entity) => {
    const g = state.goods.find((x) => x.id === entity.id);
    return (
      <section aria-labelledby={`good-${entity.id}`}>
        <header className="harvest__field-head">
          <h3 id={`good-${entity.id}`} className="harvest__name">
            {entity.label}
          </h3>
          <StatusTag status={entity.status}>{entity.statusText}</StatusTag>
        </header>
        <Facts entity={entity} />
        {planning && g && (
          <div className="harvest__controls">
            <Amount
              id={`make-${g.id}`}
              label={`${g.name} to make`}
              hint={`${g.unitCost} credits each. ${left} credits still to commit.`}
              unit={g.units}
              step={1}
              value={g.ordered}
              top={Math.max(1, Math.floor(state.budget.initial / g.unitCost))}
              most={g.ordered + Math.floor(left / g.unitCost)}
              onInvalid={onInvalid}
              send={(units) => {
                const refused = act({ type: "produce", goodId: g.id, units });
                if (!refused) announce(`${units} ${units === 1 ? g.unit : g.units} to make. ${left + (g.ordered - units) * g.unitCost} credits still to commit.`);
                return refused;
              }}
            />
          </div>
        )}
        <InWords entity={entity} state={state} act={act} />
      </section>
    );
  };
  const marketPart = () => (
    <section aria-labelledby="good-market">
      <header className="harvest__field-head">
        <h3 id="good-market" className="harvest__name">
          {marketEntity.label}
        </h3>
        <StatusTag status={marketEntity.status}>{marketEntity.statusText}</StatusTag>
      </header>
      <Facts entity={marketEntity} />
      {planning && (
        <div className="harvest__controls">
          <Amount
            id="reprice"
            label={`Price change from day ${market.openingDays + 1}`}
            hint={`A percent of each opening price. A cut is a negative number, from ${market.minChangePct} to ${market.maxChangePct}.`}
            unit="%"
            unitLabel="percent"
            step={5}
            min={market.minChangePct}
            value={market.changePct}
            top={market.maxChangePct}
            onInvalid={onInvalid}
            send={(percent) => {
              const refused = act({ type: "reprice", percent });
              if (!refused) announce(`Prices change by ${percent}% from day ${market.openingDays + 1}.`);
              return refused;
            }}
          />
        </div>
      )}
      <InWords entity={marketEntity} state={state} act={act} />
    </section>
  );
  const totals = (
    <div className="harvest__supply">
      {planning ? (
        <>
          <Meter label="Budget still to commit" value={left} max={budget.initial} unit="credits" />
          <Readout label="Reserve the council asks for" value={budget.reserve} unit="credits" />
        </>
      ) : (
        <div className="harvest__readouts">
          <Readout label="Takings" value={takings(state)} unit="credits" size="lg" />
          <Readout label={profit >= 0 ? "Profit" : "Loss"} value={Math.abs(profit)} unit="credits" />
          <Readout label="Cash box" value={budget.cash} unit="credits" />
        </div>
      )}
    </div>
  );
  return { state, entities, planning, goodPart, marketPart, totals };
}

function Plan(props: BoardProps) {
  const { state, entities, planning, goodPart, marketPart, totals } = pieces(props);
  return (
    <div className="harvest__plan" data-status={state.status}>
      {totals}
      <ul className="harvest__fields">
        {entities
          .filter((e) => e.id !== "market")
          .map((entity) => (
            <li key={entity.id} className="harvest__field" data-good={entity.id}>
              {goodPart(entity)}
            </li>
          ))}
        <li className="harvest__field" data-good="market">
          {marketPart()}
        </li>
      </ul>
      {planning && (
        <Button className="harvest__clear" icon="reset" onClick={() => props.act({ type: "clear" })}>
          Clear the plan
        </Button>
      )}
    </div>
  );
}

function Detail({ id, ...props }: BoardProps & { id: string }) {
  const { state, entities, goodPart, marketPart, totals } = pieces(props);
  const entity = entities.find((e) => e.id === id);
  return (
    <div className="harvest__plan" data-status={state.status}>
      <div className="harvest__field" data-good={id} key={id}>
        {id === "market" ? marketPart() : entity && goodPart(entity)}
      </div>
      {totals}
    </div>
  );
}

const goodOf = (scenario: BoardProps["scenario"], id: unknown) => (moduleFor(scenario).init(scenario) as ExchangeState).goods.find((g) => g.id === id);

export const exchangeBoard: Board = {
  Scene: ExchangeScene,
  Plan,
  Detail,
  canClear: true,
  stepLabel: () => "Run one market day",
  actionWords(a, scenario) {
    if (a.type === "produce") {
      const g = goodOf(scenario, a.goodId);
      return `${g?.name ?? String(a.goodId)} to make set to ${String(a.units)} ${g?.units ?? ""}`.trim();
    }
    if (a.type === "reprice") return `Price change after the opening set to ${String(a.percent)}%`;
    if (a.type === "clear") return "Plan cleared";
    return null;
  },
  metricWords(key, scenario) {
    const good = /^good:(.+):(price|sold|unmet|left)$/.exec(key);
    if (good) {
      const g = goodOf(scenario, good[1]);
      const name = g?.name ?? good[1];
      const unit = g?.units ?? "items";
      return { price: `${name} price after the opening (credits)`, sold: `${name} sold (${unit})`, unmet: `${name} demand unmet (${unit})`, left: `${name} left (${unit})` }[good[2] as "price"];
    }
    const known: Record<string, string> = {
      revenue: "Takings (credits)",
      cost: "Production cost (credits)",
      profit: "Profit (credits)",
      cash: "Cash box (credits)",
      heldBack: "Held back (credits)",
      sold: "Items sold",
      unmet: "Demand unmet (items)",
      stockLeft: "Items left",
      changePct: "Price change after the opening (%)",
      priceGap: "Distance from list prices (credits)",
    };
    return known[key] ?? null;
  },
};
