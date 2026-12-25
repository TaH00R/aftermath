import type { ReactElement, SVGProps } from "react";
import type { Entity } from "@aftermath/simulation";
import "../../styles/index.js";
import "./icons.css";

/*
 * The kit's icons: one 20-unit grid, one stroke weight, square ends. An icon never carries meaning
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
