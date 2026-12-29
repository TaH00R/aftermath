import type { ReactElement, SVGProps } from "react";
import type { Entity } from "@aftermath/simulation";
import "../../styles/index.js";
import "./icons.css";

/*
 * The kit's icons: one 20-unit grid, one stroke weight, round ends. An icon never carries meaning
 * by itself. It sits next to a word, or inside an IconButton that has a label.
 */
const ICONS = {
  check: <path d="M4 10.5 8.5 15 16 6" />,
  plus: <path d="M10 4v12M4 10h12" />,
  minus: <path d="M4 10h12" />,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  chevron: <path d="M7.5 4.5 13 10l-5.5 5.5" />,
  run: <path d="M6.5 4.5v11l9-5.5z" />,
  step: <path d="M5 4.5v11l7.5-5.5zM15.5 4.5v11" />,
  pause: <path d="M7 4.5v11M13 4.5v11" />,
  reset: <path d="M5 10a5.25 5.25 0 1 0 1.6-3.8M4.5 3.5v3.25h3.25" />,
  settings: (
    <>
      <path d="M3.5 6.5h5M12.5 6.5h4M3.5 13.5h3M10.5 13.5h6" />
      <rect x="8.5" y="4.5" width="4" height="4" />
      <rect x="6.5" y="11.5" width="4" height="4" />
    </>
  ),
  // Circle, diamond and triangle repeat the engine's status shapes (see StatusSymbol below).
  note: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9.5v4.5M10 6.25v.5" />
    </>
  ),
  caution: (
    <>
      <path d="M10 2.5 17.5 10 10 17.5 2.5 10z" />
      <path d="M10 6.5v4.5M10 13.25v.5" />
    </>
  ),
  critical: (
    <>
      <path d="M10 3.25 17.75 16.5H2.25z" />
      <path d="M10 8.25v4M10 14.25v.5" />
    </>
  ),
  goal: <path d="M5 17.5V3M5 3.5h9.5l-2.5 3.5 2.5 3.5H5" />,
  build: <path d="M3.5 8.5v-2a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v2M8 8.5v3M8 11.5h4.5v6h-9v-6zM16 3.5v6M13.5 6.5h5" />,
  predict: (
    <>
      <circle cx="10" cy="8" r="5.5" />
      <path d="M7.5 7.5a3 3 0 0 1 2.5-2M5 17.5h10M7 13.5 6 17.5M13 13.5l1 4" />
    </>
  ),
  hint: <path d="M7.5 14.5h5M8.5 17.5h3M7 11.8a5 5 0 1 1 6 0c-.6.5-.5 1.2-.5 2.7h-5c0-1.5.1-2.2-.500-2.700z" />,
  flow: (
    <>
      <circle cx="4.5" cy="10" r="2" />
      <circle cx="15.5" cy="4.5" r="2" />
      <circle cx="15.5" cy="15.5" r="2" />
      <path d="M6.5 9 13.5 5.500M6.5 11l7 3.5" />
    </>
  ),
  lab: <path d="M8 3v5.500L3.5 16a1 1 0 0 0 .9 1.500h11.200a1 1 0 0 0 .9-1.500L12 8.500V3M6.5 3h7M6 12.500h8" />,
  rewind: <path d="M9.5 5 4 10l5.5 5zM16.5 5 11 10l5.5 5z" />,
  results: <path d="M6 3h8v5a4 4 0 0 1-8 0zM6 4.500H3.500v1.500a3 3 0 0 0 3 3M14 4.500h2.500v1.500a3 3 0 0 1-3 3M10 12v3M6.5 17.500h7" />,
  book: <path d="M10 5.500C8 4 5.5 3.7 3 4v11.500c2.5-.3 5 0 7 1.5 2-1.5 4.5-1.8 7-1.500V4c-2.5-.3-5 0-7 1.500zM10 5.500V17" />,
  city: <path d="M3 17.500V9l4-2.500V17.500M7 17.500V3.500h6v14M13 17.500V8h4v9.500M2 17.500h16M9.5 6.500h1M9.5 9.500h1M9.5 12.500h1" />,
  person: (
    <>
      <circle cx="10" cy="6.5" r="3.5" />
      <path d="M3.5 17.500a6.5 6.5 0 0 1 13 0" />
    </>
  ),
  turnLeft: <path d="M4.5 9.500a6 6 0 1 1 1.7 4.700M4 5v4.500h4.5" />,
  turnRight: <path d="M15.5 9.500a6 6 0 1 0-1.7 4.700M16 5v4.500h-4.5" />,
  lock: <path d="M5 9h10v8H5zM7 9V6.500a3 3 0 0 1 6 0V9" />,
  star: <path d="m10 2.8 2.2 4.6 5 .7-3.6 3.5.9 5L10 14.2 5.5 16.600l.9-5L2.8 8.100l5-.7z" />,
  sound: <path d="M3.5 8v4H6l4 3.500v-11L6 8zM13 7.500a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10" />,
  model: (
    <>
      <rect x="3" y="3" width="14" height="14" />
      <path d="M6 8.75c1.3-1.4 2.7-1.4 4 0s2.7 1.4 4 0M6 12.25c1.3-1.4 2.7-1.4 4 0s2.7 1.4 4 0" />
    </>
  ),
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof ICONS;

/** <Icon name="check" /> Always decoration: hidden from assistive technology. */
export function Icon({ name, className, ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg {...rest} className={className ? `k-icon ${className}` : "k-icon"} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

/*
 * The engine writes a status as a shape and a word ("▲ Low"). These are the same four shapes, so
 * the picture and the text renderer agree: circle ok, diamond warning, triangle critical, open
 * dashed circle inactive.
 */
const SYMBOLS: Record<Entity["status"], ReactElement> = {
  ok: <circle cx="10" cy="10" r="7" />,
  warning: <path d="M10 2 18 10 10 18 2 10z" />,
  critical: <path d="M10 2.5 18.5 17H1.5z" />,
  inactive: <circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.2 3.08" />,
};

export function StatusSymbol({ status }: { status: Entity["status"] }) {
  return (
    <svg className="k-symbol" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      {SYMBOLS[status]}
    </svg>
  );
}

/**
 * The graduated line: tick marks under a bar, a longer one at every `major` division.
 * Every quantity in the kit sits on one, so a bar is always read against a scale.
 */
export function Scale({ divisions = 10, major = 5 }: { divisions?: number; major?: number }) {
  return (
    <svg className="k-scale" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {Array.from({ length: divisions + 1 }, (_, i) => (
        <line key={i} x1={(i / divisions) * 100} x2={(i / divisions) * 100} y1={0} y2={i % major === 0 ? 8 : 5} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
