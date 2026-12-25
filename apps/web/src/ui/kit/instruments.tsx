import type { CSSProperties } from "react";
import "../../styles/index.js";
import "./instruments.css";
import { Icon, Scale } from "./icons.js";
import { Unit } from "./layout.js";
import { clamp, formatNumber } from "./util.js";

/*
 * Every instrument states its numbers in text. The bar under them is a picture of the same numbers
 * and is hidden from assistive technology. The native <meter> element is not used: screen readers
 * read it as a bare number or a percentage without the unit, and it cannot show a target.
 */

const percent = (fraction: number): string => `${clamp(fraction, 0, 1) * 100}%`;

export interface MeterProps {
  label: string;
  value: number;
  /** The top of the scale. Use the same one for bars that are meant to be compared. */
  max: number;
  min?: number;
  unit?: string;
  unitLabel?: string;
}

/**
 * How much of something there is, on a scale: "Reservoir, 640 of 1,000 L".
 * <Meter label="Reservoir" value={640} max={1000} unit="L" unitLabel="litres" />
 */
export function Meter({ label, value, max, min = 0, unit, unitLabel }: MeterProps) {
  return (
    <div className="k-meter">
      <p className="k-meter__head">
        <span className="k-meter__label">{label}</span>{" "}
        <span className="k-meter__reading">
          <b>{formatNumber(value)}</b> of {formatNumber(max)}
          {unit && <> <Unit unit={unit} unitLabel={unitLabel} /></>}
        </span>
      </p>
      <div className="k-meter__graphic" aria-hidden="true">
        <div className="k-meter__track">
          <div className="k-meter__fill" style={{ inlineSize: percent((value - min) / (max - min)) }} />
        </div>
        <Scale />
        <div className="k-scale-ends">
          <span>{formatNumber(min)}</span>
          <span>{formatNumber(max)}</span>
        </div>
      </div>
    </div>
  );
}

export interface TargetMeterProps {
  label: string;
  value: number;
  /** What the value is measured against: a need, a goal, a limit. */
  target: number;
  /** The top of the scale. Give it room above the target, so an amount over it can be seen. */
  max: number;
  unit?: string;
  unitLabel?: string;
  /** The word after the target in the reading. Default "needed": "334 of 500 L needed". */
  targetWord?: string;
}

/**
 * A value against a target, with the difference in words: short, met, or over. It does not judge:
 * over a need is not better than meeting it, so the part above the target is hatched, not filled.
 * <TargetMeter label="Lowland C water" value={334} target={500} max={1000} unit="L" unitLabel="litres" />
 */
export function TargetMeter({ label, value, target, max, unit, unitLabel, targetWord = "needed" }: TargetMeterProps) {
  const difference = value - target;
  const at = clamp(target / max, 0, 1);
  const amount = (
    <>
      {formatNumber(Math.abs(difference))}
      {unit && <> <Unit unit={unit} unitLabel={unitLabel} /></>}
    </>
  );
  return (
    <div className="k-meter">
      <p className="k-meter__head">
        <span className="k-meter__label">{label}</span>{" "}
        <span className="k-meter__reading">
          <b>{formatNumber(value)}</b> of {formatNumber(target)}
          {unit && <> <Unit unit={unit} unitLabel={unitLabel} /></>} {targetWord}
        </span>
      </p>
      <p className="k-meter__state" data-state={difference < 0 ? "short" : difference > 0 ? "over" : "met"}>
        {difference === 0 ? (
          <>
            <Icon name="check" /> Met exactly
          </>
        ) : (
          <>
            {amount} {difference < 0 ? "short" : "over"}
          </>
        )}
      </p>
      <div className="k-meter__graphic" aria-hidden="true">
        <div className="k-meter__track">
          <div className="k-meter__fill" data-met={difference >= 0 || undefined} style={{ inlineSize: percent(Math.min(value, target) / max) }} />
          {difference > 0 && <div className="k-meter__surplus" style={{ insetInlineStart: percent(at), inlineSize: percent((Math.min(value, max) - target) / max) }} />}
        </div>
        <div className="k-meter__target" style={{ insetInlineStart: percent(at) }} />
        <Scale />
        <div className="k-scale-ends">
          <span>{at >= 0.12 && "0"}</span>
          <span className="k-meter__target-label" data-edge={at < 0.12 ? "start" : at > 0.88 ? "end" : undefined} style={{ "--at": percent(at) } as CSSProperties}>
            {formatNumber(target)}
          </span>
          <span>{at <= 0.88 && formatNumber(max)}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The plain-language band for a probability. The words describe the number and nothing else:
 * whether the engine names a cause is its own decision, shown in its own sentence.
 * Bounds: under 10%, under 33%, up to 66%, up to 90%, above.
 */
export function probabilityBand(p: number): "Very unlikely" | "Unlikely" | "About even" | "Likely" | "Very likely" {
  return p < 0.1 ? "Very unlikely" : p < 0.33 ? "Unlikely" : p <= 0.66 ? "About even" : p <= 0.9 ? "Likely" : "Very likely";
}

/** A probability as a rounded percent that never claims certainty: "about 72%", "under 1%", "over 99%". */
export function roundedPercent(p: number): string {
  const rounded = Math.round(clamp(p, 0, 1) * 100);
  return p > 0 && rounded < 1 ? "under 1%" : p < 1 && rounded > 99 ? "over 99%" : `about ${rounded}%`;
}

export interface ProbabilityBarProps {
  /** The explanation the probability belongs to. It is an explanation of one task, never a description of a person. */
  explanation: string;
  /** From 0 to 1. */
  p: number;
  /** The explanation in a plain sentence. */
  description?: string;
}

/**
 * How strongly the model currently holds one explanation, as a rounded percent and a band in words.
 * It is the model's estimate about one task. Never use it to score, rank or label a learner.
 * <ProbabilityBar explanation="Equal shares seem fair" p={0.72} />
 */
export function ProbabilityBar({ explanation, p, description }: ProbabilityBarProps) {
  return (
    <div className="k-meter" data-kind="probability">
      <p className="k-meter__head">
        <span className="k-meter__label">{explanation}</span>{" "}
        <span className="k-meter__reading">
          <b>{roundedPercent(p)}</b>
          <span className="k-meter__band">{probabilityBand(p)}</span>
        </span>
      </p>
      {description && <p className="k-meter__note">{description}</p>}
      <div className="k-meter__graphic" aria-hidden="true">
        <div className="k-meter__track">
          <div className="k-meter__fill" style={{ inlineSize: percent(p) }} />
        </div>
        <Scale divisions={4} major={2} />
      </div>
    </div>
  );
}

export interface ReadoutProps {
  label: string;
  /** A number is written with English separators. A string is shown as it is: a fingerprint, "3 of 10". */
  value: number | string;
  unit?: string;
  unitLabel?: string;
  size?: "md" | "lg";
}

/**
 * One figure the learner reads off, in its window: label, number, unit.
 * <Readout label="Harvest" value={1668} unit="kg" unitLabel="kilograms" />
 */
export function Readout({ label, value, unit, unitLabel, size = "md" }: ReadoutProps) {
  return (
    <div className="k-readout" data-size={size}>
      <span className="k-readout__label">{label}</span>{" "}
      <span className="k-readout__window">
        <span className="k-readout__figure">{typeof value === "number" ? formatNumber(value) : value}</span>
        {unit && <> <Unit className="k-readout__unit" unit={unit} unitLabel={unitLabel} /></>}
      </span>
    </div>
  );
}
