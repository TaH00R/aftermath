// The Exchange district as a schematic, drawn from the engine's state: the budget as one bar split into what
// is committed and what is held back, with the reserve marked, and one stall per good with its items as pips.
// It is a picture (aria-hidden): every number in it is also written in the plan beside it.
// While planning it draws only the budget, the stock and the orders. Sales appear once the market opens.
import { spent, type ExchangeState } from "@aftermath/simulation";
import { useId } from "react";
import type { SceneProps } from "./index.js";
import "./exchange.css";

const W = 600;
const BAR = { x: 20, y: 34, w: 560, h: 18 };
const COLS = 8;
const ROWS = 6;
const PIP = 14;

type Pip = "sold" | "shelf" | "order" | "unmet";

function Key({ planning }: { planning: boolean }) {
  const rows: [string, string][] = planning
    ? [["shelf", "In stock"], ["order", "On order"], ["committed", "Budget committed"], ["reserve", "Reserve line"]]
    : [["sold", "Sold"], ["shelf", "On the shelf"], ["order", "Still on order"], ["unmet", "Wanted and not sold"]];
  return (
    <ul className="hs-key" aria-hidden="true">
      {rows.map(([kind, words]) => (
        <li key={kind}>
          <span className="xs-swatch" data-kind={kind} />
          {words}
        </li>
      ))}
    </ul>
  );
}

export function ExchangeScene({ state: base }: SceneProps) {
  const hatch = `xs-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const state = base as ExchangeState;
  const planning = state.status === "planning";
  const { initial, reserve } = state.budget;
  const per = BAR.w / initial;
  const committed = Math.min(initial, spent(state)) * per;
  const reserveX = BAR.x + (initial - reserve) * per;
  const colW = BAR.w / state.goods.length;
  const top = 96;
  const H = top + 52 + ROWS * PIP + 34;

  return (
    <>
      <svg className="hs xs" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" data-status={state.status}>
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect className="xs-hatch__ground" width="6" height="6" />
            <line className="xs-hatch__line" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>
        <text className="hs-caption" x={BAR.x} y={BAR.y - 10}>
          BUDGET
        </text>
        <rect className="xs-track" x={BAR.x} y={BAR.y} width={BAR.w} height={BAR.h} />
        {committed > 0 && <rect className="xs-committed" x={BAR.x} y={BAR.y} width={committed} height={BAR.h} />}
        <path className="xs-reserve" d={`M${reserveX} ${BAR.y - 6}v${BAR.h + 12}`} />

        {state.goods.map((g, i) => {
          // Pips for every item the stall has had: sold, still on the shelf, still on order, and demand not met.
          const parts: [Pip, number][] = planning
            ? [["shelf", g.shelf], ["order", g.pending]]
            : [["sold", g.sold], ["shelf", g.shelf], ["order", g.pending], ["unmet", g.unmet]];
          const total = parts.reduce((a, [, k]) => a + k, 0);
          // shortcut: one pip stands for several items when a stall has more than the grid holds; the exact counts are in the plan.
          const each = Math.max(1, Math.ceil(total / (COLS * ROWS)));
          const pips = parts.flatMap(([kind, k]) => Array.from({ length: Math.ceil(k / each) }, () => kind));
          const x0 = BAR.x + i * colW + (colW - COLS * PIP) / 2;
          const shelfY = top + 40;
          return (
            <g key={g.id} className="xs-stall" data-good={g.id}>
              <path className="xs-awning" d={`M${x0 - 10} ${top + 24}L${x0 + 6} ${top}H${x0 + COLS * PIP - 6}L${x0 + COLS * PIP + 10} ${top + 24}Z`} />
              <path className="xs-post" d={`M${x0 - 4} ${top + 24}V${shelfY + ROWS * PIP + 8}M${x0 + COLS * PIP + 4} ${top + 24}V${shelfY + ROWS * PIP + 8}`} />
              <path className="xs-counter" d={`M${x0 - 10} ${shelfY + ROWS * PIP + 8}h${COLS * PIP + 20}`} />
              {pips.slice(0, COLS * ROWS).map((kind, k) => (
                <rect
                  key={k}
                  className={`xs-pip xs-pip--${kind}`}
                  style={kind === "unmet" ? { fill: `url(#${hatch})` } : undefined}
                  x={x0 + (k % COLS) * PIP + 2}
                  y={shelfY + ROWS * PIP - (Math.floor(k / COLS) + 1) * PIP + 2}
                  width={PIP - 4}
                  height={PIP - 4}
                  rx="1"
                />
              ))}
              <text className="hs-caption" x={x0 - 10} y={H - 8}>
                {g.name.toUpperCase()}
                {each > 1 ? ` · 1 = ${each}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
      <Key planning={planning} />
    </>
  );
}
