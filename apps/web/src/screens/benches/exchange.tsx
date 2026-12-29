// The three Exchange benches. Each one is a small manipulable model with one idea in it, opened only after
// the learner has predicted its result, and each can be reset. Every number is written in text.
import type { LabSpec } from "@aftermath/contracts";
import { useState } from "react";
import { Button, RangeField, Readout, StatusTag, Stepper, formatNumber } from "../../ui/kit/index.js";
import type { Bench } from "./index.js";
import { Apparatus } from "./Apparatus.js";
import "./benches.css";

const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
/** Credits to at most two decimals: a percent of a price need not be a whole number. */
const money = (x: number): string => formatNumber(Math.round(x * 100) / 100);
const whole = (n: number | null, max = Infinity): n is number => n !== null && Number.isInteger(n) && n >= 0 && n <= max;

function Reset({ onClick, children }: { onClick(): void; children: string }) {
  return (
    <div className="bench__tools">
      <Button icon="reset" onClick={onClick}>
        {children}
      </Button>
    </div>
  );
}

/** A price cut by one percent, then raised by another, each taken of the price it is applied to. */
function PercentChange({ params }: { params: LabSpec["params"] }) {
  const startPrice = Number(params.start);
  const unit = String(params.unit ?? "credits");
  const start = { cut: Number(params.cutPct), rise: Number(params.risePct) };
  const [v, setV] = useState(start);
  const low = (startPrice * (100 - v.cut)) / 100;
  const end = (low * (100 + v.rise)) / 100;
  const back = low > 0 ? ((startPrice - low) / low) * 100 : null;
  return (
    <div className="bench bench--percent">
      <Apparatus max={Math.max(startPrice, end)} columns={[{ label: "Start", value: startPrice, words: money(startPrice) }, { label: "After the cut", value: low, words: money(low), need: startPrice }, { label: "After the rise", value: end, words: money(end), need: startPrice, mark: end === startPrice ? "ok" : "warning" }]} />
      <div className="bench__controls">
        <RangeField label="Cut" unit="%" unitLabel="percent" min={0} max={90} step={5} value={v.cut} onChange={(n) => setV((x) => ({ ...x, cut: n }))} />
        <RangeField label="Rise after the cut" unit="%" unitLabel="percent" min={0} max={200} step={5} value={v.rise} onChange={(n) => setV((x) => ({ ...x, rise: n }))} />
      </div>
      <div className="bench__readings">
        <Readout label="Starting price" value={money(startPrice)} unit={unit} />
        <Readout label="After the cut" value={money(low)} unit={unit} />
        <Readout label="After the rise" value={money(end)} unit={unit} size="lg" />
      </div>
      <p className="bench__result" role="status">
        <strong>
          The price ends at {money(end)} {unit}.
        </strong>{" "}
        The cut is {v.cut}% of {money(startPrice)}, which is {money(startPrice - low)}. The rise is {v.rise}% of {money(low)}, which is {money(end - low)}.
        {back !== null && back > 0 ? ` Getting back to ${money(startPrice)} takes a rise of ${money(back)}% of the lower price.` : ""}
      </p>
      <Reset onClick={() => setV(start)}>Reset the prices</Reset>
    </div>
  );
}

/** A stall sells the smaller of what is wanted and what is on its shelf, at each of the authored prices. */
function SupplyDemand({ params }: { params: LabSpec["params"] }) {
  const startStock = Number(params.stock);
  const prices = nums(params.prices);
  const wanted = nums(params.wanted);
  const unit = String(params.unit ?? "items");
  const [stock, setStock] = useState(startStock);
  const [typed, setTyped] = useState<number | null>(startStock);
  const rows = prices.map((p, i) => {
    const w = wanted[i] ?? 0;
    const sold = Math.min(w, stock);
    return { p, w, sold, takings: sold * p, without: w - sold, left: stock - sold };
  });
  return (
    <div className="bench bench--supply">
      <Apparatus max={Math.max(stock, ...wanted)} columns={rows.map((r) => ({ label: `At ${r.p}`, value: r.sold, words: `${r.sold} sold of ${r.w} wanted`, need: r.w, mark: r.without === 0 ? "ok" : "warning" }))} />
      <div className="bench__controls">
        <Stepper
          label="On the shelf"
          unit={unit}
          min={0}
          max={200}
          value={typed}
          onChange={(n) => {
            setTyped(n);
            if (whole(n, 200)) setStock(n);
          }}
        />
      </div>
      <table className="depletion__table">
        <caption>What the stall sells at each price</caption>
        <thead>
          <tr>
            <th scope="col">Price (credits)</th>
            <th scope="col">Wanted</th>
            <th scope="col">Sold</th>
            <th scope="col">Takings (credits)</th>
            <th scope="col">Left over</th>
            <th scope="col">Went without</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.p}>
              <th scope="row">{formatNumber(r.p)}</th>
              <td>{formatNumber(r.w)}</td>
              <td>{formatNumber(r.sold)}</td>
              <td>{formatNumber(r.takings)}</td>
              <td>{formatNumber(r.left)}</td>
              <td>{formatNumber(r.without)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="bench__result" role="status">
        {rows.map((r) => `At ${r.p} credits, ${r.w} ${unit} are wanted and ${r.sold} are sold, for ${formatNumber(r.takings)} credits.`).join(" ")}
      </p>
      <Reset
        onClick={() => {
          setStock(startStock);
          setTyped(startStock);
        }}
      >
        Reset the shelf
      </Reset>
    </div>
  );
}

/** One budget, two goods: what each plan costs and what it gains. Everything made is sold. */
function BudgetTradeoff({ params }: { params: LabSpec["params"] }) {
  const budget = Number(params.budget);
  const labels = strs(params.labels);
  const costs = nums(params.costs);
  const prices = nums(params.prices);
  const zero = costs.map(() => 0);
  const [made, setMade] = useState(zero);
  const [typed, setTyped] = useState<(number | null)[]>(zero);
  const cost = made.reduce((a, k, i) => a + k * (costs[i] ?? 0), 0);
  const profit = made.reduce((a, k, i) => a + k * ((prices[i] ?? 0) - (costs[i] ?? 0)), 0);
  const over = cost > budget;
  return (
    <div className="bench bench--budget">
      <Apparatus max={Math.max(budget, cost, profit)} columns={[{ label: "Cost", value: cost, words: `${cost} credits`, need: budget, mark: over ? "critical" : "ok" }, ...(over ? [] : [{ label: "Profit", value: profit, words: `${profit} credits` }])]} />
      <div className="bench__controls">
        {costs.map((c, i) => {
          const label = labels[i] ?? `Good ${i + 1}`;
          return (
            <Stepper
              key={label}
              label={`${label}s to make`}
              hint={`Costs ${c} credits, sells for ${prices[i] ?? 0} credits.`}
              min={0}
              max={999}
              value={typed[i] ?? null}
              onChange={(n) => {
                setTyped((xs) => xs.map((x, j) => (j === i ? n : x)));
                if (whole(n, 999)) setMade((xs) => xs.map((x, j) => (j === i ? n : x)));
              }}
            />
          );
        })}
      </div>
      <div className="bench__readings">
        <Readout label="Cost of the plan" value={cost} unit="credits" />
        <Readout label="Budget" value={budget} unit="credits" />
        <Readout label="Profit" value={over ? "none" : String(profit)} unit={over ? undefined : "credits"} size="lg" />
      </div>
      <p className="bench__result" role="status">
        <StatusTag status={over ? "critical" : "ok"}>{over ? "Over budget" : "Within budget"}</StatusTag>{" "}
        {over
          ? `The plan costs ${formatNumber(cost)} credits, ${formatNumber(cost - budget)} more than the budget. It cannot be made.`
          : `The plan costs ${formatNumber(cost)} of ${formatNumber(budget)} credits and gains ${formatNumber(profit)} credits.`}
      </p>
      <Reset
        onClick={() => {
          setMade(zero);
          setTyped(zero);
        }}
      >
        Reset the plan
      </Reset>
    </div>
  );
}

export const exchangeBenches: Partial<Record<LabSpec["type"], Bench>> = {
  "percent-change": PercentChange,
  "supply-demand": SupplyDemand,
  "budget-tradeoff": BudgetTradeoff,
};
