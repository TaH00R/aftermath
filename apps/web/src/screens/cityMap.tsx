// The city as a drawn plan: the reservoir, four districts and the conduits that join them at the Nexus.
// A picture only (aria-hidden): every screen that shows it says the same in words beside it.
// Each district is drawn from a few parts; a share of them comes back on as its milestones are done.
import type { DistrictId } from "@aftermath/contracts";
import { beforeFinale, finaleSolved, milestones, planFor, recoveryOf, type Recovery, type Session } from "../game/session.js";
import { DISTRICTS } from "./places.js";
import "./city.css";

/** "closed": no crisis is authored for the district in this version. */
export type DistrictState = Recovery | "closed";

export interface DistrictStatus {
  state: DistrictState;
  done: number;
  total: number;
}

export function districtStatus(session: Session, id: DistrictId): DistrictStatus {
  if (id === "nexus") return beforeFinale(session).length > 0 ? { state: "closed", done: 0, total: 1 } : { state: recoveryOf(session, id), done: Number(finaleSolved(session)), total: 1 };
  if (!planFor(id)) return { state: "closed", done: 0, total: 0 };
  const m = milestones(session, id);
  return { state: recoveryOf(session, id), done: m.filter((x) => x.done).length, total: m.length };
}

const rect = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}Z`;
const ring = (cx: number, cy: number, r: number): string => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const hexagon = (cx: number, cy: number, r: number): string =>
  `M${[0, 1, 2, 3, 4, 5].map((i) => `${(cx + r * Math.cos((Math.PI / 3) * i)).toFixed(1)} ${(cy + r * Math.sin((Math.PI / 3) * i)).toFixed(1)}`).join("L")}Z`;
const terrace = (y: number): string => `M40 ${y + 10}Q155 ${y - 6} 270 ${y + 10}V${y + 28}Q155 ${y + 12} 40 ${y + 28}Z`;

/** Seedlings on a terrace: the band's middle line follows the same curve as its edges. */
const sprouts = (y: number): string =>
  [64, 94, 124, 154, 184, 214, 244]
    .map((x) => {
      const mid = y + 19 - 8 * (1 - ((x - 155) / 115) ** 2);
      const b = (mid + 5).toFixed(1);
      return `M${x} ${b}v-8m0 4c-2.5 0-4.5-1.5-4.5-4 2.5 0 4.5 1.5 4.5 4m0-2c2.5 0 4.5-1.5 4.5-4-2.5 0-4.5 1.5-4.5 4`;
    })
    .join("");

/** Geometry in the 640 x 490 sheet. `parts` light up in order; `crack` is drawn while the district is damaged. */
const PLAN: Record<DistrictId, { parts: string[]; crack: string; label: [number, number]; growth?: string }> = {
  fields: { parts: [0, 1, 2, 3].map((i) => terrace(126 + i * 28)), growth: [0, 1, 2, 3].map((i) => sprouts(126 + i * 28)).join(""), crack: "M92 128l18 22-12 16 26 24-8 22 14 18", label: [40, 262] },
  foundry: {
    parts: [rect(40, 318, 96, 72), rect(150, 318, 72, 72), ring(250, 336, 16), "M40 410h182M60 402v16M100 402v16M140 402v16M180 402v16M220 402v16"],
    crack: "M70 312l16 30-14 20 22 38",
    label: [40, 456],
  },
  exchange: {
    parts: ["M354 94L476 44 598 94", rect(360, 98, 232, 128), rect(378, 116, 60, 42), rect(446, 116, 60, 42), rect(514, 116, 60, 42), rect(378, 168, 60, 42), rect(446, 168, 60, 42), rect(514, 168, 60, 42)],
    crack: "M410 60l20 40-16 26 30 34-10 30",
    label: [354, 262],
  },
  nexus: { parts: [ring(486, 372, 66), hexagon(486, 372, 38), ring(486, 372, 9)], crack: "M444 318l22 28-14 22 26 30-8 26", label: [354, 456] },
};

/** Conduits into the Nexus. Each one runs again when the district it comes from is restored. */
const LINKS: readonly { from: DistrictId; d: string }[] = [
  { from: "fields", d: "M270 184H318V346H420" },
  { from: "foundry", d: "M266 372H420" },
  { from: "exchange", d: "M486 226V306" },
];

const STATE_WORDS: Record<DistrictState, string> = { damaged: "▲ Damaged", stabilizing: "◆ Stabilizing", restored: "● Restored", closed: "○ Not open" };

function lit(s: DistrictStatus, parts: number): number {
  if (s.state === "restored") return parts;
  if (s.state !== "stabilizing") return 0;
  return Math.min(parts - 1, Math.max(1, Math.round((s.done / s.total) * parts)));
}

export function CityMap({ session, className }: { session: Session; className?: string }) {
  const status = Object.fromEntries(DISTRICTS.map((d) => [d.id, districtStatus(session, d.id)])) as Record<DistrictId, DistrictStatus>;
  return (
    <svg className={className ? `city-map ${className}` : "city-map"} viewBox="0 0 640 490" aria-hidden="true" focusable="false">
      <path className="city-map__ticks" d="M8 24V8h16M616 8h16v16M632 466v16h-16M24 482H8v-16" />
      <g className="city-map__north">
        <path d="M612 46l-8 -22-8 22 8-6z" />
        <text x="604" y="62">N</text>
      </g>
      <g className="city-map__reservoir">
        <path className="city-map__water" d="M48 42C90 26 200 24 246 46 270 58 262 92 232 104 180 120 92 118 58 100 34 88 30 56 48 42Z" />
        <path className="city-map__level" d="M66 92h150M92 102h96" />
        <text x="62" y="70">Reservoir</text>
      </g>
      <path className="city-map__link" data-state={status.fields.state} d="M152 112V128" />
      {LINKS.map((l) => (
        <path key={l.from} className="city-map__link" data-state={status[l.from].state} d={l.d} />
      ))}
      {DISTRICTS.map((d) => {
        const plan = PLAN[d.id];
        const s = status[d.id];
        const on = lit(s, plan.parts.length);
        return (
          <g key={d.id} className="city-map__district" data-district={d.id} data-state={s.state}>
            {plan.parts.map((p, i) => (
              <path key={i} className="city-map__part" data-lit={i < on || undefined} d={p} />
            ))}
            {s.state === "damaged" && <path className="city-map__crack" d={plan.crack} />}
            {s.state === "restored" && plan.growth && <path className="city-map__growth" d={plan.growth} />}
            <text className="city-map__name" x={plan.label[0]} y={plan.label[1]}>
              {d.name.toUpperCase()}
            </text>
            {s.state === "restored" && (
              <g transform={`translate(${plan.label[0] + d.name.length * 15 + 8} ${plan.label[1] - 13}) scale(0.5)`}>
                <path className="city-map__leaf" d="M0 28v-8A20 20 0 0 1 20 0h8v8A20 20 0 0 1 8 28z" />
              </g>
            )}
            <text className="city-map__state" x={plan.label[0]} y={plan.label[1] + 20}>
              {STATE_WORDS[s.state].toUpperCase()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
