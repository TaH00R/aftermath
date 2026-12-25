// The Harvest district as a schematic, drawn from the engine's state: the reservoir and its level, the
// compost store, the channels, and the terraces stepping down the hill, each as wide as its water demand.
// It is a picture (aria-hidden): every number in it is also written in the plan beside it.
// While planning it draws only inputs and givens. Crops and runoff appear once the season has started.
import type { HarvestState } from "@aftermath/simulation";
import { useId } from "react";
import type { SceneProps } from "./index.js";

const W = 600;
const TANK = { x: 16, y: 30, w: 80, h: 108 };
const MAIN = 56; // the x of the main channel, straight down from the reservoir
const X0 = 92; // where the first terrace starts
const SPAN = W - X0 - 40; // the width all the terraces share, in proportion to their water demand
const TOP = 196; // the surface of the first terrace
const GAP = 76; // the drop from one terrace to the next
const WATER_H = 12;
const NUTRIENT_H = 9;
const STORE = { x: 262, y: 50, columns: 5, pip: 15, row: 15 };

const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A plant whose height and leaves follow the share of its terrace's full harvest grown so far. */
function Crop({ x, ground, grown }: { x: number; ground: number; grown: number }) {
  const h = 6 + 42 * grown;
  const top = ground - h;
  const leaf = 0.45 + 0.55 * grown;
  const at = (k: number) => ground - h * k;
  return (
    <g className="hs-crop">
      <path className="hs-crop__stem" d={`M${x} ${ground}V${top}`} />
      {grown > 0 && (
        <>
          <path className="hs-crop__leaf" d={`M${x} ${at(0.45)}q${7 * leaf} ${-7 * leaf} ${13 * leaf} ${-3 * leaf}q${-6 * leaf} ${5 * leaf} ${-13 * leaf} ${3 * leaf}z`} />
          <path className="hs-crop__leaf" d={`M${x} ${at(0.72)}q${-7 * leaf} ${-7 * leaf} ${-13 * leaf} ${-3 * leaf}q${6 * leaf} ${5 * leaf} ${13 * leaf} ${3 * leaf}z`} />
          <circle className="hs-crop__head" cx={x} cy={top} r={1.5 + 2.5 * grown} />
        </>
      )}
    </g>
  );
}

/** What the marks mean, as text under the drawing so it stays readable at any width. Hidden with the drawing. */
function Key({ planning }: { planning: boolean }) {
  const rows: [string, string][] = [
    ["water", planning ? "Water assigned" : "Water used"],
    ["met", "Need met"],
    ["over", "Past the need"],
    ["soil", "Nutrients in the soil"],
    ["compost", "Compost added"],
    ["need", "What it needs"],
  ];
  return (
    <ul className="hs-key" aria-hidden="true">
      {rows.map(([kind, words]) => (
        <li key={kind}>
          <span className="hs-key__swatch" data-kind={kind} />
          {words}
        </li>
      ))}
    </ul>
  );
}

export function HarvestScene({ state: base }: SceneProps) {
  const hatch = `hs-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const state = base as HarvestState;
  const { reservoir, compost, fields } = state;
  const planning = state.status === "planning";
  const totalDemand = fields.reduce((a, f) => a + f.waterDemand, 0);
  const s = SPAN / totalDemand; // pixels per litre, the same for every terrace and gauge
  const assigned = fields.reduce((a, f) => a + f.waterAllocated, 0);
  const H = TOP + (fields.length - 1) * GAP + 66;

  // Terraces step down to the right: each starts where the one above it ends.
  let x = X0;
  const rows = fields.map((f, i) => {
    const row = { f, x, w: f.waterDemand * s, ground: TOP + i * GAP };
    x += row.w;
    return row;
  });
  const hill = [`M${X0 - 8} ${TOP}`, ...rows.flatMap((r, i) => [`H${r.x + r.w}`, `V${i < rows.length - 1 ? rows[i + 1]!.ground : H - 4}`]), `H${X0 - 8}Z`].join("");

  // The reservoir. While planning, the water the plan has assigned has left the free level and shows as an outline.
  const per = TANK.h / reservoir.capacity;
  const free = planning ? Math.max(0, reservoir.volume - assigned) : reservoir.volume;
  const freeH = free * per;
  const outlineH = planning ? Math.min(assigned, reservoir.volume) * per : 0;
  const bottom = TANK.y + TANK.h;
  const bore = (litres: number, of: number) => (litres > 0 ? 2 + 5 * Math.min(1, litres / of) : 0);
  const maxDemand = Math.max(...fields.map((f) => f.waterDemand));
  const lastBranch = rows.at(-1)!.ground - 8;

  const pipe = (d: string, water: number, key: string) => (
    <g key={key}>
      <path className="hs-pipe" d={d} />
      <path className="hs-pipe__bore" d={d} />
      {water > 0 && <path className="hs-pipe__water" d={d} style={{ strokeWidth: water }} />}
    </g>
  );

  return (
    <>
      <svg className="hs" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false" data-status={state.status}>
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect className="hs-hatch__ground" width="6" height="6" />
            <line className="hs-hatch__line" x1="0" y1="0" x2="0" y2="6" />
          </pattern>
        </defs>

        {/* Ground: the hill the terraces are cut into. */}
        <path className="hs-hill" d={hill} />

        {/* Channels first, so the tank and the terraces sit on them. The bore fills with the water the plan sends. */}
        {pipe(`M${MAIN} ${bottom}V${lastBranch}`, bore(assigned, reservoir.initial), "main")}
        {rows.map((r) => pipe(`M${MAIN} ${r.ground - 8}H${r.x + 4}`, bore(r.f.waterAllocated, maxDemand), `to-${r.f.id}`))}
        {rows.map((r) => (
          <path key={`out-${r.f.id}`} className="hs-outlet" d={`M${r.x + 2} ${r.ground - 14}v12l8 -6z`} />
        ))}

        {/* Reservoir */}
        <text className="hs-caption" x={TANK.x} y={TANK.y - 10}>
          RESERVOIR
        </text>
        <rect className="hs-tank" x={TANK.x} y={TANK.y} width={TANK.w} height={TANK.h} />
        {freeH > 0 && <rect className="hs-water" x={TANK.x + 3} y={bottom - freeH} width={TANK.w - 6} height={Math.max(0, freeH - 3)} />}
        {outlineH > 0 && <rect className="hs-assigned" x={TANK.x + 4} y={bottom - freeH - outlineH + 1} width={TANK.w - 8} height={Math.max(0, outlineH - 3)} />}
        {Array.from({ length: 11 }, (_, k) => {
          const y = bottom - (TANK.h * k) / 10;
          return <line key={k} className={k % 5 === 0 ? "hs-tick hs-tick--major" : "hs-tick"} x1={TANK.x + TANK.w} x2={TANK.x + TANK.w + (k % 5 === 0 ? 10 : 6)} y1={y} y2={y} />;
        })}
        <text className="hs-figure" x={TANK.x + TANK.w + 18} y={Math.max(TANK.y + 14, Math.min(bottom - 12, bottom - freeH + 6))}>
          {free.toLocaleString("en-GB")} L{planning ? " free" : ""}
        </text>

        {/* Compost store: one block per unit; a block still in the store is filled. */}
        <text className="hs-caption" x={STORE.x} y={STORE.y - 10}>
          COMPOST
        </text>
        {Array.from({ length: compost.initial }, (_, k) => (
          <rect
            key={k}
            className={k < compost.available ? "hs-pip hs-pip--full" : "hs-pip"}
            x={STORE.x + (k % STORE.columns) * STORE.row}
            y={STORE.y + Math.floor(k / STORE.columns) * 13}
            width={STORE.pip - 4}
            height={9}
          />
        ))}

        {rows.map(({ f, x: fx, w, ground }) => {
          const water = planning ? f.waterAllocated : f.waterUsed;
          const over = planning ? Math.max(0, f.waterAllocated - f.waterDemand) : f.runoff;
          const filled = Math.min(water, f.waterDemand) * s;
          const room = W - 6 - (fx + w);
          const overW = clampTo(over * s, 0, room);
          const u = w / f.nutrientNeed;
          const soil = Math.min(f.nutrientBase, f.nutrientNeed) * u;
          const added = clampTo(f.compostAllocated * u, 0, w - soil);
          const extra = clampTo((f.nutrientBase + f.compostAllocated - f.nutrientNeed) * u, 0, room);
          const plants = Math.max(2, Math.round(w / 20));
          const grown = planning ? 0 : f.progress / f.potentialYield;
          const wy = ground + 10;
          const ny = ground + 27;
          return (
            <g key={f.id} className="hs-terrace" data-field={f.id}>
              <rect className="hs-soil" x={fx} y={ground - 5} width={w} height={5} />
              <path className="hs-ground" d={`M${fx} ${ground}h${w}`} />
              {Array.from({ length: plants }, (_, k) => {
                const px = fx + ((k + 0.5) * w) / plants;
                return planning ? <circle key={k} className="hs-seed" cx={px} cy={ground - 8} r={2} /> : <Crop key={k} x={px} ground={ground - 5} grown={grown} />;
              })}

              {/* Water against demand, on the litre scale every terrace shares. */}
              <rect className="hs-track" x={fx + 1} y={wy} width={w - 2} height={WATER_H} />
              {filled > 0 && <rect className={water >= f.waterDemand ? "hs-fill hs-fill--met" : "hs-fill"} x={fx + 1} y={wy} width={Math.max(0, filled - 2)} height={WATER_H} />}
              {overW > 0 && <rect className="hs-over" style={{ fill: `url(#${hatch})` }} x={fx + w} y={wy} width={overW} height={WATER_H} />}
              {!planning && f.runoff > 0 && (
                <g className="hs-runoff">
                  {[0, 1, 2].map((k) => (
                    <path key={k} d={`M${fx + w + Math.min(overW, 36) * (0.2 + 0.32 * k)} ${wy + WATER_H + 5 + k * 6}q-4 6 0 9q4 -3 0 -9z`} />
                  ))}
                </g>
              )}
              <path className="hs-target" d={`M${fx + w} ${wy - 5}v${WATER_H + 10}`} />

              {/* Nutrients against need: soil, then compost, then what is missing. One segment per five units. */}
              <rect className="hs-track" x={fx + 1} y={ny} width={w - 2} height={NUTRIENT_H} />
              <rect className="hs-nutrient" x={fx + 1} y={ny} width={Math.max(0, soil - 1)} height={NUTRIENT_H} />
              {added > 0 && <rect className="hs-compost" x={fx + soil} y={ny} width={Math.max(0, added - (soil + added >= w ? 1 : 0))} height={NUTRIENT_H} />}
              {extra > 0 && <rect className="hs-over" style={{ fill: `url(#${hatch})` }} x={fx + w} y={ny} width={extra} height={NUTRIENT_H} />}
              {Array.from({ length: Math.ceil(f.nutrientNeed / 5) - 1 }, (_, k) => (
                <path key={k} className="hs-seg" d={`M${fx + (k + 1) * 5 * u} ${ny}v${NUTRIENT_H}`} />
              ))}
              <path className="hs-target" d={`M${fx + w} ${ny - 3}v${NUTRIENT_H + 6}`} />

              <text className="hs-letter" x={fx + 6} y={ground + 56}>
                {f.id}
              </text>
              <text className="hs-caption" x={fx + 24} y={ground + 55}>
                {f.crop.toUpperCase()}
              </text>
            </g>
          );
        })}
      </svg>
      <Key planning={planning} />
    </>
  );
}
