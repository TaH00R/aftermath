import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { STATE_LABEL, STATE_SYMBOL, type BuildState } from "@aftermath/showcase";
import { Progress } from "@/components/fabricui/progress";

/** True in the text view: nothing is drawn on a canvas. */
export const AsText = createContext(false);

/** 1668 -> "1,668" */
export const fmt = (n: number) => n.toLocaleString("en-GB");
/** 0.412 -> "41%" */
export const pct = (p: number) => `${Math.round(p * 100)}%`;

/** How far a thing is built: the symbol and the word from status.ts, never colour alone. */
export function StateMark({ state, word = true }: { state: BuildState; word?: boolean }) {
  return (
    <>
      <span className="mark" data-state={state} aria-hidden="true">{STATE_SYMBOL[state]}</span>
      {word && <span>{STATE_LABEL[state]}</span>}
    </>
  );
}

/**
 * A dithered bar for a share between 0 and 1. It is decoration: the number is always in the
 * text beside it, so it is hidden from assistive technology and left out of the text view.
 */
export function Meter({ share, ink, size = "md" }: { share: number; ink?: string; size?: "sm" | "md" | "lg" }) {
  if (useContext(AsText)) return null;
  return (
    <Progress
      aria-hidden="true"
      value={Math.max(0, Math.min(1, share)) * 100}
      size={size}
      style={ink ? ({ "--fill": ink } as CSSProperties) : undefined}
    />
  );
}

/** A section below the map: its heading in the margin, its content in the reading column. */
export function Band({ id, heading, children }: { id: string; heading: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-4 gap-x-10 gap-y-4 border-t border-rule py-12 wide:grid-cols-[31rem_minmax(0,1fr)]">
      <h2 id={`${id}-h`} className="text-[1.75rem] leading-tight">{heading}</h2>
      <div className="max-w-[42rem] text-[1.0625rem]">{children}</div>
    </section>
  );
}
