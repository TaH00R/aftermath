// The three Fields labs. Each one is a small manipulable model with one idea in it. They open only after
// the learner has predicted the result, and each can be reset.
import type { LabSpec } from "@aftermath/contracts";
import { useState } from "react";
import { Amount, Tag } from "./ui.js";

const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** Share a fixed number of blocks between basins with different needs. */
function RatioBlocks({ params }: { params: LabSpec["params"] }) {
  const total = Number(params.total);
  const demands = nums(params.demands);
  const labels = strs(params.labels);
  // Start from the equal split: the plan this lab is about.
  const equal = demands.map((_, i) => Math.floor(total / demands.length) + (i < total % demands.length ? 1 : 0));
  const [given, setGiven] = useState(equal);
  const placed = given.reduce((a, b) => a + b, 0);
  const spilled = given.reduce((a, g, i) => a + Math.max(0, g - (demands[i] ?? 0)), 0);
  const missing = given.reduce((a, g, i) => a + Math.max(0, (demands[i] ?? 0) - g), 0);
  return (
    <>
      <p className="remaining">
        {total} blocks in all. {total - placed} not placed yet.
      </p>
      <div className="things">
        {demands.map((need, i) => {
          const g = given[i] ?? 0;
          const label = labels[i] ?? `Basin ${i + 1}`;
          return (
            <section className="thing" key={label} aria-label={label}>
              <h4>
                {label} <Tag tone={g === need ? "ok" : g > need ? "warning" : "critical"}>{g === need ? "● Full" : g > need ? `◆ ${g - need} spilling` : `▲ ${need - g} short`}</Tag>
              </h4>
              <p>Needs {need} blocks.</p>
              <p className="blocks" aria-hidden="true">
                {"■".repeat(Math.min(g, need))}
                {"□".repeat(Math.max(0, need - g))}
                {g > need ? ` +${"▲".repeat(g - need)}` : ""}
              </p>
              <Amount
                id={`blocks-${i}`}
                label={`Blocks for ${label}`}
                unit="blocks"
                step={1}
                value={g}
                onCommit={(n) => {
                  if (placed - g + n > total) return `Only ${total - placed + g} blocks are left for ${label}.`;
                  setGiven((xs) => xs.map((x, j) => (j === i ? n : x)));
                  return null;
                }}
              />
            </section>
          );
        })}
      </div>
      <p role="status">
        {spilled === 0 && missing === 0
          ? "Every basin is full and nothing spills. Each one got the same fraction of what it needs: all of it."
          : `${spilled} ${spilled === 1 ? "block spills" : "blocks spill"} over and ${missing} ${missing === 1 ? "is" : "are"} missing somewhere else.`}
      </p>
      <button type="button" className="quiet" onClick={() => setGiven(equal)}>
        Reset the blocks
      </button>
    </>
  );
}

function Slider({ id, label, value, onChange }: { id: string; label: string; value: number; onChange(v: number): void }) {
  return (
    <div className="amount">
      <label htmlFor={id}>{label}</label>
      <div className="amount-row">
        <input id={id} type="range" min={0} max={150} step={10} value={value} aria-valuetext={`${value} percent of need`} onChange={(e) => onChange(Number(e.target.value))} />
        <output htmlFor={id}>{value}% of need</output>
      </div>
    </div>
  );
}

/** Two inputs, one seedling: growth follows the scarcer one. */
function LimitingFactor({ params }: { params: LabSpec["params"] }) {
  const start = { water: Number(params.water), nutrients: Number(params.nutrients) };
  const [v, setV] = useState(start);
  const water = Math.min(v.water, 100);
  const nutrients = Math.min(v.nutrients, 100);
  const growth = Math.min(water, nutrients);
  const limit = water === nutrients ? (growth === 100 ? "Nothing limits it" : "Both limit it equally") : water < nutrients ? "Water sets the limit" : "Nutrients set the limit";
  return (
    <>
      <Slider id="lab-water" label="Water supplied" value={v.water} onChange={(water) => setV((x) => ({ ...x, water }))} />
      <Slider id="lab-nutrients" label="Nutrients supplied" value={v.nutrients} onChange={(nutrients) => setV((x) => ({ ...x, nutrients }))} />
      <p role="status">
        <strong>The seedling reaches {growth}% of full growth.</strong> {limit}.{" "}
        {v.water > 100 || v.nutrients > 100 ? "Anything above 100% of need is not used." : ""}
      </p>
      <p className="blocks" aria-hidden="true">
        {"■".repeat(growth / 10)}
        {"□".repeat(10 - growth / 10)}
      </p>
      <button type="button" className="quiet" onClick={() => setV(start)}>
        Reset the bench
      </button>
    </>
  );
}

/** A stock with a daily draw and a daily inflow: only the net flow changes it. */
function Depletion({ params }: { params: LabSpec["params"] }) {
  const stock = Number(params.stock);
  const start = { draw: Number(params.draw), inflow: Number(params.inflow) };
  const [v, setV] = useState(start);
  const net = v.draw - v.inflow;
  const days = net > 0 ? Math.ceil(stock / net) : null;
  const rows = Array.from({ length: Math.min(days ?? 10, 12) + 1 }, (_, d) => ({ d, level: Math.max(0, stock - net * d) }));
  return (
    <>
      <p>The reservoir starts with {stock} L.</p>
      <Amount id="lab-draw" label="Drawn each day" unit="L" step={10} value={v.draw} onCommit={(draw) => (setV((x) => ({ ...x, draw })), null)} />
      <Amount id="lab-inflow" label="Flowing in each day" unit="L" step={10} value={v.inflow} onCommit={(inflow) => (setV((x) => ({ ...x, inflow })), null)} />
      <p role="status">
        <strong>{days === null ? "The level does not fall." : `It is empty after ${days} ${days === 1 ? "day" : "days"}.`}</strong>{" "}
        {net > 0 ? `Each day the level falls by ${v.draw} − ${v.inflow} = ${net} L.` : net === 0 ? "As much flows in as is drawn, so the level stays where it is." : "More flows in than is drawn, so the level cannot fall."}
      </p>
      <table>
        <caption>Water in the reservoir at the end of each day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Litres left</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.d}>
              <th scope="row">{r.d}</th>
              <td>{r.level}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="quiet" onClick={() => setV(start)}>
        Reset the reservoir
      </button>
    </>
  );
}

/** The manipulable part of a lab, or null when no bench is built for its type yet. */
export function LabBench({ lab }: { lab: LabSpec }) {
  if (lab.type === "ratio-blocks") return <RatioBlocks params={lab.params} />;
  if (lab.type === "limiting-factor") return <LimitingFactor params={lab.params} />;
  if (lab.type === "depletion") return <Depletion params={lab.params} />;
  return null;
}
