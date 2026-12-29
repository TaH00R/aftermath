// The three Fields benches. Each one is a small manipulable model with one idea in it. A bench opens only
// after the learner has predicted its result, and each can be reset. Every drawing is made from the
// bench's own state and is hidden from assistive technology: the same numbers are always in text beside it.
import type { LabSpec } from "@aftermath/contracts";
import { useId, useState } from "react";
import { Button, Heading, RangeField, Readout, StatusTag, Stepper, formatNumber } from "../../ui/kit/index.js";
import type { Bench } from "./index.js";
import { Apparatus } from "./Apparatus.js";
import "./benches.css";

const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
/** An id that is safe inside url(#...). */
const useSvgId = (): string => `b${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
/** A whole number of 0 or more, at most `max`: an entry the bench can draw. */
const takes = (n: number | null, max = Infinity): n is number => n !== null && Number.isInteger(n) && n >= 0 && n <= max;

/** Diagonal hatching for an amount that is not used: blocks that spill, supply above need. */
function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect className="bench__hatch-ground" width="6" height="6" />
        <line className="bench__hatch-line" x1="0" y1="0" x2="0" y2="6" />
      </pattern>
    </defs>
  );
}

const PITCH = 15; // one block's height in the basin drawing, with its gap
const SLAB = 12;

/** One basin as a vessel as deep as its need, with the blocks it holds, the places still empty, and what spills over the rim. */
function Basin({ need, given, rows }: { need: number; given: number; rows: number }) {
  const hatch = useSvgId();
  const base = rows * PITCH + 6;
  const rim = base - need * PITCH - 3;
  const held = Math.min(given, need);
  const slab = (k: number) => base - (k + 1) * PITCH + (PITCH - SLAB);
  return (
    <svg className="ratio__drawing" viewBox={`0 0 84 ${base + 8}`} aria-hidden="true" focusable="false">
      <Hatch id={hatch} />
      <line className="bench__ground" x1="0" x2="84" y1={base + 5} y2={base + 5} />
      {Array.from({ length: need }, (_, k) =>
        k < held ? (
          <rect key={k} className="ratio__block" x="18" y={slab(k)} width="48" height={SLAB} rx="1" />
        ) : (
          <rect key={k} className="ratio__slot" x="18.5" y={slab(k) + 0.5} width="47" height={SLAB - 1} rx="1" />
        ),
      )}
      {Array.from({ length: Math.max(0, given - need) }, (_, k) => (
        <rect key={`s${k}`} className="ratio__spill" x={14 + (k % 2) * 8} y={slab(need + k) - 3} width="48" height={SLAB} rx="1" fill={`url(#${hatch})`} />
      ))}
      {given > need && <path className="ratio__drip" d={`M 12 ${rim + 2} q -6 6 -6 ${base - rim - 6} M 72 ${rim + 2} q 6 6 6 ${base - rim - 6}`} />}
      <path className="ratio__vessel" d={`M 12 ${rim} V ${base + 2} H 72 V ${rim}`} />
    </svg>
  );
}

/** Share a fixed number of blocks between basins with different needs. */
function RatioBlocks({ params }: { params: LabSpec["params"] }) {
  const total = Number(params.total);
  const demands = nums(params.demands);
  const labels = strs(params.labels);
  // Start from the equal split: the plan this lab is about.
  const equal = demands.map((_, i) => Math.floor(total / demands.length) + (i < total % demands.length ? 1 : 0));
  const [given, setGiven] = useState(equal);
  // What is in each box, which may be an entry the bench cannot take yet; the drawing follows `given`.
  const [typed, setTyped] = useState<(number | null)[]>(equal);
  const free = total - sum(given);
  const spilled = sum(given.map((g, i) => Math.max(0, g - (demands[i] ?? 0))));
  const missing = sum(given.map((g, i) => Math.max(0, (demands[i] ?? 0) - g)));
  const rows = Math.max(...demands, ...given) + 1;
  const reset = (): void => {
    setGiven(equal);
    setTyped(equal);
  };
  return (
    <div className="bench bench--ratio">
      <Apparatus max={Math.max(...demands, ...given)} columns={demands.map((need, i) => ({ label: labels[i] ?? `Basin ${i + 1}`, value: given[i] ?? 0, words: `${given[i] ?? 0} of ${need}`, need, mark: given[i] === need ? "ok" : "warning" }))} />
      <div className="bench__supply">
        <p className="bench__count">
          <b>{total}</b> blocks in all. <b>{free}</b> not placed yet.
        </p>
        <span className="ratio__tray" aria-hidden="true">
          {Array.from({ length: total }, (_, k) => (
            <i key={k} data-placed={k >= free || undefined} />
          ))}
        </span>
      </div>
      <ul className="ratio__basins" role="list">
        {demands.map((need, i) => {
          const g = given[i] ?? 0;
          const label = labels[i] ?? `Basin ${i + 1}`;
          const state = g === need ? "full" : g > need ? "spilling" : "short";
          return (
            <li className="ratio__basin" key={label} data-state={state}>
              <div className="ratio__head">
                <Heading className="ratio__name">{label}</Heading>
                <StatusTag status={state === "full" ? "ok" : state === "spilling" ? "warning" : "critical"}>
                  {state === "full" ? "Full" : state === "spilling" ? `${g - need} spilling` : `${need - g} short`}
                </StatusTag>
              </div>
              <Basin need={need} given={g} rows={rows} />
              <p className="ratio__reading">
                Needs <b>{need}</b>, holds <b>{Math.min(g, need)}</b>
                {g > need ? `, ${g - need} over the rim` : ""}.
              </p>
              <Stepper
                className="ratio__control"
                label={`Blocks for ${label}`}
                unit="blocks"
                min={0}
                max={g + free}
                value={typed[i] ?? null}
                onChange={(n) => {
                  setTyped((xs) => xs.map((x, j) => (j === i ? n : x)));
                  if (takes(n, g + free)) setGiven((xs) => xs.map((x, j) => (j === i ? n : x)));
                }}
              />
            </li>
          );
        })}
      </ul>
      <p className="bench__result" role="status">
        {spilled === 0 && missing === 0
          ? "Every basin is full and nothing spills. Each one got the same fraction of what it needs: all of it."
          : `${spilled} ${spilled === 1 ? "block spills" : "blocks spill"} over and ${missing} ${missing === 1 ? "is" : "are"} missing somewhere else.`}
      </p>
      <div className="bench__tools">
        <Button icon="reset" onClick={reset}>
          Reset the blocks
        </Button>
      </div>
    </div>
  );
}

/** Two staves of a barrel, one per supply, and the growth they hold: it can rise only to the lower stave. */
function Barrel({ water, nutrients, growth }: { water: number; nutrients: number; growth: number }) {
  const hatch = useSvgId();
  const base = 190;
  const y = (pct: number): number => base - pct * 1.1; // 150% of need is the top of the drawing
  // Supply above need is not used, so the stave that limits is the lower of the two capped at 100%.
  const [cw, cn] = [Math.min(water, 100), Math.min(nutrients, 100)];
  const lower = cw === cn ? null : cw < cn ? "water" : "nutrients";
  const stave = (side: "water" | "nutrients", x: number, pct: number) => {
    const used = Math.min(pct, 100);
    return (
      <g className="barrel__stave" data-side={side} data-limit={lower === side || undefined}>
        {pct > 100 && <rect className="barrel__excess" x={x} y={y(pct)} width="22" height={y(100) - y(pct)} fill={`url(#${hatch})`} />}
        <rect className="barrel__wood" x={x} y={y(used)} width="22" height={base - y(used)} />
        <text className="bench__figure" x={x + 11} y={y(pct) - 6} textAnchor="middle">
          {pct}%
        </text>
        <text className="bench__label" x={x + 11} y={base + 18} textAnchor="middle">
          {side === "water" ? "Water" : "Nutrients"}
        </text>
        {lower === side && (
          <text className="bench__figure barrel__limit" x={side === "water" ? x : x + 22} y={base + 34} textAnchor={side === "water" ? "start" : "end"}>
            sets the limit
          </text>
        )}
      </g>
    );
  };
  return (
    <svg className="barrel__drawing" viewBox="0 0 240 232" aria-hidden="true" focusable="false">
      <Hatch id={hatch} />
      <line className="bench__ground" x1="0" x2="240" y1={base + 1} y2={base + 1} />
      <line className="barrel__need" x1="20" x2="220" y1={y(100)} y2={y(100)} />
      <text className="bench__label" x="120" y={y(100) - 5} textAnchor="middle">
        full need
      </text>
      <rect className="barrel__growth" data-full={growth === 100 || undefined} x="52" y={y(growth)} width="136" height={base - y(growth)} />
      <text className="bench__figure barrel__reading" x="120" y={base + 18} textAnchor="middle">
        growth {growth}%
      </text>
      {lower && growth < 100 && (
        <path className="barrel__overflow" d={lower === "water" ? `M 30 ${y(growth) + 1} q -10 0 -10 12 V ${base - 2}` : `M 210 ${y(growth) + 1} q 10 0 10 12 V ${base - 2}`} />
      )}
      {stave("water", 30, water)}
      {stave("nutrients", 188, nutrients)}
    </svg>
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
    <div className="bench bench--limit">
      <Apparatus max={150} columns={[{ label: "Water", value: v.water, words: `${v.water}%`, need: 100 }, { label: "Nutrients", value: v.nutrients, words: `${v.nutrients}%`, need: 100 }, { label: "Growth", value: growth, words: `${growth}%`, need: 100, mark: growth === 100 ? "ok" : "warning" }]} />
      <div className="limit__layout">
      <div className="bench__controls">
        <RangeField label="Water supplied" unit="%" unitLabel="percent of need" min={0} max={150} step={10} value={v.water} onChange={(n) => setV((x) => ({ ...x, water: n }))} />
        <RangeField label="Nutrients supplied" unit="%" unitLabel="percent of need" min={0} max={150} step={10} value={v.nutrients} onChange={(n) => setV((x) => ({ ...x, nutrients: n }))} />
      </div>
      <figure className="bench__figure-box">
        <Barrel water={v.water} nutrients={v.nutrients} growth={growth} />
        <figcaption className="bench__caption">
          Each supply is one stave of a barrel. Growth fills the barrel and runs out over the lower stave. Hatching above the line is supply the seedling cannot use.
        </figcaption>
      </figure>
      <div className="bench__readings">
        <Readout label="Full growth reached" value={growth} unit="%" unitLabel="percent" size="lg" />
        <p className="bench__result" role="status">
          <strong>The seedling reaches {growth}% of full growth.</strong> {limit}. {v.water > 100 || v.nutrients > 100 ? "Anything above 100% of need is not used." : ""}
        </p>
      </div>
      </div>
      <div className="bench__tools">
        <Button icon="reset" onClick={() => setV(start)}>
          Reset the bench
        </Button>
      </div>
    </div>
  );
}

/** The reservoir's level at the end of each day as a column per day, with the level it would have without the inflow. */
function LevelChart({ stock, rows, draw }: { stock: number; rows: { d: number; level: number }[]; draw: number | null }) {
  const W = 480;
  const H = 270;
  const left = 50;
  const bottom = 240;
  const top = 14;
  const peak = Math.max(stock, ...rows.map((r) => r.level));
  const max = Math.max(250, Math.ceil(peak / 250) * 250);
  const y = (l: number): number => bottom - (l / max) * (bottom - top);
  const slot = (W - left - 8) / rows.length;
  const x = (d: number): number => left + slot * d + slot / 2;
  const ticks = Array.from({ length: max / 250 + 1 }, (_, k) => k * 250).filter((t) => max <= 2000 || t % 500 === 0);
  const ghost = draw === null ? null : rows.map((r) => `${x(r.d)},${y(Math.max(0, stock - draw * r.d))}`).join(" ");
  const empty = rows.find((r) => r.level === 0 && r.d > 0);
  return (
    <svg className="depletion__drawing" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      {ticks.map((t) => (
        <g key={t}>
          <line className={t === 0 ? "bench__ground" : "bench__grid"} x1={left} x2={W - 4} y1={y(t)} y2={y(t)} />
          <text className="bench__label" x={left - 6} y={y(t) + 4} textAnchor="end">
            {formatNumber(t)}
          </text>
        </g>
      ))}
      {rows.map((r) => (
        <g key={r.d}>
          <rect className="depletion__bar" data-start={r.d === 0 || undefined} x={x(r.d) - slot * 0.32} y={y(r.level)} width={slot * 0.64} height={Math.max(0, bottom - y(r.level))} />
          {(rows.length <= 11 || r.d % 2 === 0) && (
            <text className="bench__label" x={x(r.d)} y={bottom + 16} textAnchor="middle">
              {r.d}
            </text>
          )}
        </g>
      ))}
      {ghost && <polyline className="depletion__ghost" points={ghost} />}
      {empty && (
        <g className="depletion__empty">
          <path d={`M ${x(empty.d)} ${bottom - 4} l -5 -9 h 10 z`} />
          <text className="bench__figure" x={x(empty.d)} y={bottom - 18} textAnchor="middle">
            empty
          </text>
        </g>
      )}
      <text className="bench__label" x={left} y={H - 2}>
        day
      </text>
      <text className="bench__label" x="4" y="10">
        L
      </text>
    </svg>
  );
}

/** A stock with a daily draw and a daily inflow: only the net flow changes it. */
function Depletion({ params }: { params: LabSpec["params"] }) {
  const stock = Number(params.stock);
  const start = { draw: Number(params.draw), inflow: Number(params.inflow) };
  const [v, setV] = useState(start);
  const [typed, setTyped] = useState<{ draw: number | null; inflow: number | null }>(start);
  const net = v.draw - v.inflow;
  const days = net > 0 ? Math.ceil(stock / net) : null;
  const shown = Math.min(days ?? 10, 12);
  const rows = Array.from({ length: shown + 1 }, (_, d) => ({ d, level: Math.max(0, stock - net * d) }));
  const without = v.inflow > 0 && v.draw > 0 ? Math.ceil(stock / v.draw) : null;
  const field = (key: "draw" | "inflow", label: string) => (
    <Stepper
      label={label}
      unit="L"
      unitLabel="litres"
      min={0}
      step={10}
      value={typed[key]}
      onChange={(n) => {
        setTyped((x) => ({ ...x, [key]: n }));
        if (takes(n)) setV((x) => ({ ...x, [key]: n }));
      }}
    />
  );
  return (
    <div className="bench bench--depletion">
      <Apparatus max={Math.max(stock, ...rows.map((r) => r.level))} columns={rows.filter((r) => r.d % Math.ceil(rows.length / 6) === 0 || r.d === rows.length - 1).map((r) => ({ label: `Day ${r.d}`, value: r.level, words: `${formatNumber(r.level)} L`, ...(r.level === 0 && { mark: "critical" as const }) }))} />
      <div className="bench__controls">
        {field("draw", "Drawn each day")}
        {field("inflow", "Flowing in each day")}
      </div>
      <div className="bench__readings depletion__readings">
        <Readout label="Starts with" value={stock} unit="L" unitLabel="litres" />
        <Readout label="Net change each day" value={net > 0 ? `−${formatNumber(net)}` : net < 0 ? `+${formatNumber(-net)}` : "0"} unit="L" unitLabel="litres" />
        <Readout label="Empty after" value={days === null ? "never" : String(days)} unit={days === null ? undefined : days === 1 ? "day" : "days"} />
      </div>
      <p className="bench__result" role="status">
        <strong>{days === null ? "The level does not fall." : `It is empty after ${days} ${days === 1 ? "day" : "days"}.`}</strong>{" "}
        {net > 0 ? `Each day the level falls by ${v.draw} − ${v.inflow} = ${net} L.` : net === 0 ? "As much flows in as is drawn, so the level stays where it is." : "More flows in than is drawn, so the level cannot fall."}
        {without !== null && days !== null ? ` Without the inflow it would be empty after ${without} ${without === 1 ? "day" : "days"}.` : ""}
      </p>
      <div className="depletion__body">
        <figure className="bench__figure-box">
          <LevelChart stock={stock} rows={rows} draw={v.inflow > 0 ? v.draw : null} />
          <figcaption className="bench__caption">
            One column per day: the litres left at the end of it.{v.inflow > 0 ? " The dashed line is the level without the inflow." : ""}
            {days !== null && days > shown ? ` The first ${shown} days are shown.` : ""}
          </figcaption>
        </figure>
        {/* A plain two-column table: it stays a table at every width, where the kit's DataTable would stack. */}
        <table className="depletion__table">
          <caption>Water in the reservoir at the end of each day</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Litres left</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.d} data-empty={r.level === 0 || undefined}>
                <th scope="row">{r.d}</th>
                <td>{formatNumber(r.level)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bench__tools">
        <Button
          icon="reset"
          onClick={() => {
            setV(start);
            setTyped(start);
          }}
        >
          Reset the reservoir
        </Button>
      </div>
    </div>
  );
}

export const fieldsBenches: Partial<Record<LabSpec["type"], Bench>> = {
  "ratio-blocks": RatioBlocks,
  "limiting-factor": LimitingFactor,
  depletion: Depletion,
};
