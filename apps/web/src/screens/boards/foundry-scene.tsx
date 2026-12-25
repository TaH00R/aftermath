// The Foundry district as a one-line diagram, drawn from the engine's state: each yard is a bus bar, top to
// bottom in the order power passes through them. Generators feed a yard from the left, loads hang off it on
// the right, and the lines between yards run down the middle. A failed line has a fault mark, an open line a
// raised switch blade, and the spare link runs beside the line it is placed on.
// It is a picture (aria-hidden): every number in it is also written in the plan beside it.
// While planning it draws only the plan and the givens. Which yards and loads have power appears once the run starts.
import { usableKw, type BlackoutLine, type BlackoutState } from "@aftermath/simulation";
import { useId } from "react";
import type { SceneProps } from "./index.js";
import "./foundry.css";

const W = 600;
const BUS = 250;
const GEN = 34;
const LOAD = 300;
const SLOT = 54;
const GAP = 52;

type Point = [number, number];

/** A line between two points: solid when closed, a raised blade when open, a fault mark when failed, the spare link alongside. */
function Wire({ line, state, a, b, planning }: { line: BlackoutLine; state: BlackoutState; a: Point; b: Point; planning: boolean }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  // The side for the spare link: right of a vertical line, below a horizontal one, away from the labels.
  const [px, py] = [Math.abs(uy), Math.abs(ux)];
  const m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const live = !planning && line.flowKw > 0;
  const cls = `fs-wire${live ? " fs-wire--live" : ""}`;
  const linked = state.link.lineId === line.id;
  return (
    <g data-line={line.id}>
      {line.closed ? (
        <path className={cls} d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} />
      ) : (
        <path className={cls} d={`M${a[0]} ${a[1]}L${m[0] - ux * 8} ${m[1] - uy * 8}l${ux * 14 - px * 9} ${uy * 14 - py * 9}M${m[0] + ux * 8} ${m[1] + uy * 8}L${b[0]} ${b[1]}`} />
      )}
      {line.failed && <path className="fs-fault" d={`M${m[0] - 6} ${m[1] - 6}l12 12M${m[0] + 6} ${m[1] - 6}l-12 12`} />}
      {linked && <path className="fs-link" d={`M${a[0] + px * 9} ${a[1] + py * 9}L${b[0] + px * 9} ${b[1] + py * 9}`} />}
    </g>
  );
}

function Key({ planning }: { planning: boolean }) {
  const rows: [string, string][] = planning
    ? [["on", "Load switched on"], ["off", "Load switched off"], ["fault", "Failed line"], ["link", "Spare link"]]
    : [["met", "Has power"], ["dark", "No power"], ["off", "Load switched off"], ["fault", "Failed line"], ["link", "Spare link"]];
  return (
    <ul className="hs-key" aria-hidden="true">
      {rows.map(([kind, words]) => (
        <li key={kind}>
          <span className="fs-swatch" data-kind={kind} />
          {words}
        </li>
      ))}
    </ul>
  );
}

export function FoundryScene({ state: base }: SceneProps) {
  const hatch = `fs-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const state = base as BlackoutState;
  const planning = state.status === "planning";
  const dark = { fill: `url(#${hatch})` };
  const isYard = (id: string) => state.substations.some((x) => x.id === id);
  const feeds = (yardId: string) => state.generators.filter((g) => state.lines.some((l) => l.from === g.id && l.to === yardId));

  // Rows from top to bottom: one slot for each generator or load at the yard, whichever there are more of.
  let y = GAP;
  const rows = state.substations.map((x) => {
    const gens = feeds(x.id);
    const loads = state.loads.filter((l) => l.at === x.id);
    const top = y;
    const slots = Math.max(1, gens.length, loads.length);
    y += slots * SLOT + GAP;
    return { yard: x, gens, loads, top, bottom: top + slots * SLOT };
  });
  const rowOf = (id: string) => rows.find((r) => r.yard.id === id)!;
  const H = y - GAP + 16;
  const slotY = (top: number, k: number) => top + SLOT / 2 + k * SLOT;

  return (
    <>
      <svg className="hs fs" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" data-status={state.status}>
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect className="fs-hatch__ground" width="6" height="6" />
            <line className="fs-hatch__line" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>

        {state.lines
          .filter((l) => isYard(l.from))
          .map((l) => {
            const from = rowOf(l.from);
            const to = rowOf(l.to);
            // shortcut: a line that skips a yard is drawn beside the bus bars it passes; both authored crises are a plain chain.
            const x = rows.indexOf(to) - rows.indexOf(from) === 1 ? BUS : BUS - 18;
            const cap = usableKw(state, l);
            return (
              <g key={l.id}>
                <Wire line={l} state={state} a={[x, from.bottom]} b={[x, to.top]} planning={planning} />
                <text className="fs-figure" x={x - 14} y={(from.bottom + to.top) / 2 + 4} textAnchor="end">
                  {planning ? `max ${l.capacityKw} kW` : `${l.flowKw} of ${cap} kW`}
                </text>
              </g>
            );
          })}

        {rows.map(({ yard, gens, loads, top, bottom }) => (
          <g key={yard.id} data-yard={yard.id}>
            <text className="hs-caption" x={BUS + 14} y={top - 10}>
              {yard.name.toUpperCase()}
            </text>
            {gens.map((g, k) => {
              const gy = slotY(top, k);
              const line = state.lines.find((l) => l.from === g.id)!;
              const running = planning ? g.dispatchKw > 0 : g.outputKw > 0;
              return (
                <g key={g.id} data-generator={g.id}>
                  <Wire line={line} state={state} a={[GEN + 15, gy]} b={[BUS - 5, gy]} planning={planning} />
                  <circle className={`fs-gen${running ? (planning ? " fs-gen--set" : " fs-gen--live") : ""}`} cx={GEN} cy={gy} r="14" />
                  <path className="fs-gen__wave" d={`M${GEN - 7} ${gy}c2.5-6 4.5-6 7 0s4.5 6 7 0`} />
                  <text className="hs-caption" x={GEN + 22} y={gy - 9}>
                    {g.name.toUpperCase()}
                  </text>
                  <text className="fs-figure" x={GEN + 22} y={gy + 26}>
                    {planning ? `${g.dispatchKw} kW` : `${g.outputKw} kW out`}
                  </text>
                  <text className="fs-figure" x={BUS - 14} y={gy + 26} textAnchor="end">
                    {planning ? `max ${line.capacityKw} kW` : `${line.flowKw} of ${usableKw(state, line)} kW`}
                  </text>
                </g>
              );
            })}
            <rect className="fs-bus" style={!planning && !yard.live ? dark : undefined} data-live={planning ? undefined : yard.live} x={BUS - 5} y={top} width="10" height={bottom - top} />
            {loads.map((l, k) => {
              const ly = slotY(top, k);
              const kind = !l.on ? "off" : planning ? "on" : l.servedKw > 0 ? "met" : "dark";
              return (
                <g key={l.id} data-load={l.id}>
                  <path className="fs-stub" d={`M${BUS + 5} ${ly}H${LOAD}`} />
                  <rect className={`fs-load fs-load--${kind}`} style={kind === "dark" ? dark : undefined} x={LOAD} y={ly - 9} width="18" height="18" />
                  <text className="hs-caption" x={LOAD + 28} y={ly - 2}>
                    {l.name.toUpperCase()}
                  </text>
                  <text className="fs-figure" x={LOAD + 28} y={ly + 14}>
                    {`${l.demandKw} kW · priority ${l.priority}`}
                  </text>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <Key planning={planning} />
    </>
  );
}
