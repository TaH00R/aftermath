// The three Foundry benches. Each one is a small manipulable model with one idea in it, opened only after
// the learner has predicted its result, and each can be reset. Every number is written in text.
import type { LabSpec } from "@aftermath/contracts";
import { useState } from "react";
import { Button, RangeField, Readout, SelectField, StatusTag, formatNumber } from "../../ui/kit/index.js";
import type { Bench } from "./index.js";
import { Apparatus } from "./Apparatus.js";
import "./benches.css";

const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
/** Hours to at most two decimals: a store need not last a whole number of hours. */
const two = (x: number): string => formatNumber(Math.round(x * 100) / 100);

function Reset({ onClick, children }: { onClick(): void; children: string }) {
  return (
    <div className="bench__tools">
      <Button icon="reset" onClick={onClick}>
        {children}
      </Button>
    </div>
  );
}

/** A store of energy and a steady draw: hours = kWh / kW, and the draw a store can keep up for the interval = kWh / hours. */
function PowerEnergy({ params }: { params: LabSpec["params"] }) {
  const store = Number(params.storeKwh);
  const hours = Number(params.intervalHours);
  const choices = nums(params.drawChoicesKw);
  const start = Number(params.drawKw);
  const [draw, setDraw] = useState(start);
  const lasts = store / draw;
  const need = draw * hours;
  return (
    <div className="bench bench--energy">
      <Apparatus max={Math.max(store, need)} columns={[{ label: "In store", value: store, words: `${store} kWh` }, { label: `Needed for ${hours} h`, value: need, words: `${formatNumber(need)} kWh`, need: store, mark: need > store ? "critical" : "ok" }]} />
      <div className="bench__controls">
        <SelectField
          label="Power drawn"
          options={choices.map((kw) => ({ value: String(kw), label: `${kw} kW` }))}
          value={String(draw)}
          onChange={(v) => setDraw(Number(v))}
        />
      </div>
      <div className="bench__readings">
        <Readout label="Store" value={store} unit="kWh" />
        <Readout label="Draw" value={draw} unit="kW" />
        <Readout label="The store lasts" value={two(lasts)} unit="hours" size="lg" />
      </div>
      <p className="bench__result" role="status">
        <strong>
          At {draw} kW, the {store} kWh store lasts {two(lasts)} hours.
        </strong>{" "}
        {store} kWh divided by {draw} kW is {two(lasts)} hours. Keeping {draw} kW for {hours} hours takes {formatNumber(need)} kWh,{" "}
        {need > store ? `which is ${formatNumber(need - store)} kWh more than the store holds.` : `which the store holds.`} The most this store can keep up for {hours} hours is{" "}
        {two(store / hours)} kW.
      </p>
      <Reset onClick={() => setDraw(start)}>Reset the draw</Reset>
    </div>
  );
}

/** Boxes in a row pass power along. Everything after the broken link is dark. */
function DependencyTrace({ params }: { params: LabSpec["params"] }) {
  const nodes = strs(params.nodes);
  const start = Number(params.brokenLink);
  // Link k joins box k-1 to box k; 0 means no link is broken.
  const [broken, setBroken] = useState(start);
  const lit = nodes.map((_, i) => broken === 0 || i < broken);
  return (
    <div className="bench bench--trace">
      <Apparatus max={1} columns={nodes.map((n, i) => ({ label: n, value: lit[i] ? 1 : 0, words: lit[i] ? "lit" : "dark", mark: lit[i] ? "ok" : "critical" }))} />
      <div className="bench__controls">
        <SelectField
          label="Broken link"
          options={[{ value: "0", label: "None" }, ...nodes.slice(1).map((n, i) => ({ value: String(i + 1), label: `${nodes[i]} to ${n}` }))]}
          value={String(broken)}
          onChange={(v) => setBroken(Number(v))}
        />
      </div>
      <ol className="bench__readings">
        {nodes.map((n, i) => (
          <li key={n}>
            {n} <StatusTag status={lit[i] ? "ok" : "critical"}>{lit[i] ? "● Lit" : "▲ Dark"}</StatusTag>
          </li>
        ))}
      </ol>
      <p className="bench__result" role="status">
        {broken === 0
          ? `No link is broken, so all ${nodes.length} boxes are lit.`
          : `The link from ${nodes[broken - 1]} to ${nodes[broken]} is broken. ${nodes[broken - 1]} is the last lit box and ${nodes[broken]} is the first dark one, so ${nodes.length - broken} of ${nodes.length} boxes are dark. Work on anything after the break changes nothing.`}
      </p>
      <Reset onClick={() => setBroken(start)}>Reset the row</Reset>
    </div>
  );
}

/** Lines in a row: what reaches the end is the smallest of the generator and every line. */
function Bottleneck({ params }: { params: LabSpec["params"] }) {
  const startCaps = nums(params.capacitiesKw);
  const startGen = Number(params.generatorKw);
  const raised = Number(params.raisedGeneratorKw);
  const labels = strs(params.labels);
  const [gen, setGen] = useState(startGen);
  const [caps, setCaps] = useState(startCaps);
  const end = Math.min(gen, ...caps);
  const narrow = caps.indexOf(Math.min(...caps));
  const label = (i: number) => labels[i] ?? `Line ${i + 1}`;
  return (
    <div className="bench bench--bottleneck">
      <Apparatus max={Math.max(gen, ...caps)} columns={[{ label: "Generator", value: gen, words: `${gen} kW` }, ...caps.map((c, i) => ({ label: label(i), value: Math.min(end, c), words: `carries ${Math.min(end, c)} of ${c} kW`, need: c, ...(i === narrow && c === end && { mark: "warning" as const }) })), { label: "The end", value: end, words: `${end} kW`, mark: "ok" as const }]} />
      <div className="bench__controls">
        <RangeField label="Generator" unit="kW" unitLabel="kilowatts" min={0} max={Math.max(150, raised)} step={5} value={gen} onChange={setGen} />
        {caps.map((c, i) => (
          <RangeField
            key={label(i)}
            label={`${label(i)} can carry`}
            unit="kW"
            unitLabel="kilowatts"
            min={0}
            max={150}
            step={5}
            value={c}
            onChange={(n) => setCaps((xs) => xs.map((x, j) => (j === i ? n : x)))}
          />
        ))}
      </div>
      <div className="bench__readings">
        <Readout label="Generator" value={gen} unit="kW" />
        <Readout label={`Smallest line (${label(narrow)})`} value={caps[narrow] ?? 0} unit="kW" />
        <Readout label="Reaches the end" value={end} unit="kW" size="lg" />
      </div>
      <p className="bench__result" role="status">
        <strong>{end} kW reaches the end.</strong>{" "}
        {gen <= Math.min(...caps)
          ? `The generator gives ${gen} kW and every line can carry that much.`
          : `${label(narrow)} can carry ${caps[narrow]} kW, the least of the ${caps.length} lines, so it sets the limit. More generation changes nothing until that line is helped.`}
      </p>
      <Reset
        onClick={() => {
          setGen(startGen);
          setCaps(startCaps);
        }}
      >
        Reset the lines
      </Reset>
    </div>
  );
}

export const foundryBenches: Partial<Record<LabSpec["type"], Bench>> = {
  "power-energy": PowerEnergy,
  "dependency-trace": DependencyTrace,
  bottleneck: Bottleneck,
};
