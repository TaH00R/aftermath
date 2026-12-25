// A section drawing of Fields: the reservoir above three terraces. One terrace is planted for each
// milestone done, so the picture shows the same count as the list. Decoration: the caption says it all.
import { useId } from "react";

const TERRACES = [
  { x: 210, w: 160, y: 132 },
  { x: 370, w: 160, y: 180 },
  { x: 530, w: 170, y: 228 },
] as const;
const BASE = 268;
// The reservoir's banks: from (60,60) down to (80,112) on the left, (200,60) to (190,112) on the right.
const bankL = (y: number): number => 60 + ((y - 60) * 20) / 52;
const bankR = (y: number): number => 200 - ((y - 60) * 10) / 52;

/** Marks along a line, one every `gap` units, centred on it. */
const along = (x: number, w: number, gap: number): number[] => {
  const n = Math.floor(w / gap);
  return Array.from({ length: n }, (_, i) => x + (w - (n - 1) * gap) / 2 + i * gap);
};

export function FieldsView({ planted, of }: { planted: number; of: number }) {
  const hatch = `hatch-${useId().replace(/[^\w-]/g, "")}`;
  const share = of > 0 ? planted / of : 0;
  // The reservoir fills with the share done: dry at none, full at all.
  const water = 112 - Math.round(share * 40);
  return (
    <svg className="restored-view" viewBox="10 36 700 256" aria-hidden="true" focusable="false" data-planted={planted}>
      <defs>
        <pattern id={hatch} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" className="restored-view__hatch" />
        </pattern>
      </defs>

      {/* Scale along the foot, like the kit's graduated line. */}
      <line x1="20" y1={BASE + 14} x2="700" y2={BASE + 14} className="restored-view__rule" />
      {Array.from({ length: 18 }, (_, i) => 20 + i * 40).map((x, i) => (
        <line key={x} x1={x} y1={BASE + 14} x2={x} y2={BASE + (i % 5 === 0 ? 22 : 18)} className="restored-view__rule" />
      ))}

      {/* The hill and the reservoir cut into it. */}
      <path d={`M20 ${BASE} V60 H60 L80 112 H190 L200 60 H210 V${BASE} Z`} fill={`url(#${hatch})`} className="restored-view__ground" />
      {share > 0 && <path d={`M${bankL(water)} ${water} H${bankR(water)} L190 112 H80 Z`} className="restored-view__water" />}
      {share > 0 &&
        Array.from({ length: Math.floor((112 - water) / 8) }, (_, i) => water + 6 + i * 8).map((y) => (
          <line key={y} x1={bankL(y) + 6} y1={y} x2={bankR(y) - 6} y2={y} className="restored-view__ripple" />
        ))}
      <path d="M60 60 L80 112 H190 L200 60" className="restored-view__edge" />
      <path d={`M20 60 H60 M200 60 H210`} className="restored-view__edge" />

      {TERRACES.map((t, i) => {
        const wet = i < planted;
        return (
          <g key={t.x} className="restored-view__terrace" data-planted={wet || undefined}>
            <path d={`M${t.x} ${t.y} H${t.x + t.w} V${BASE} H${t.x} Z`} fill={`url(#${hatch})`} className="restored-view__ground" />
            <path d={`M${t.x} ${i === 0 ? 60 : TERRACES[i - 1]!.y} V${t.y} H${t.x + t.w}${i === TERRACES.length - 1 ? ` V${BASE}` : ""}`} className="restored-view__edge" />
            {wet ? (
              <>
                {/* The channel that brings water down to this terrace. */}
                <path d={`M${t.x + (i === 0 ? 12 : 0)} ${t.y - 3} H${t.x + t.w - 4}`} className="restored-view__channel" />
                <rect x={t.x} y={t.y} width={t.w} height="5" className="restored-view__soil" />
                {along(t.x, t.w, 18).map((x) => (
                  <path key={x} d={`M${x} ${t.y} v-20 m0 12 c-5 -1 -8 -4 -8 -9 m8 9 c5 -1 8 -4 8 -9 m-8 -3 c-3 -2 -3 -5 0 -8 c3 3 3 6 0 8`} className="restored-view__crop" />
                ))}
              </>
            ) : (
              along(t.x, t.w, 34).map((x, j) => <path key={x} d={`M${x} ${t.y} l4 7 l-3 4 l5 8`} className="restored-view__crack" data-j={j} />)
            )}
          </g>
        );
      })}
      {/* The outlet from the reservoir to the first terrace. */}
      {planted > 0 && <path d={`M192 ${water + 4} H222 V${TERRACES[0].y - 3}`} className="restored-view__channel" />}
      <line x1="20" y1={BASE} x2="700" y2={BASE} className="restored-view__edge" />
    </svg>
  );
}
