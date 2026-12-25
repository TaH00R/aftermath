// From Fabric Kit (https://fabrickit.org), MIT License, Copyright (c) 2026 Aditya Sur. See ../../lib/fabricui/LICENSE.
// Changed for Aftermath: the slider is a native <input type="range"> under the drawn one (see the engine).
import * as React from "react";
import { ensureGooFilters } from "@/lib/fabricui/goo";
import { GooSliderEngine } from "@/lib/fabricui/goo-slider-engine";
import "./goo-slider.css";

export type GooSliderProps = {
  /** The value (controlled). Leave out to let the slider keep its own. */
  value?: number;
  /** The starting value when uncontrolled. */
  defaultValue?: number;
  min?: number;
  max?: number;
  /** Called with each new whole-number value as it changes. */
  onValueChange?: (value: number) => void;
  /** The accessible name, when no visible label points at it. */
  label?: string;
  /** The id of the visible label. */
  labelledBy?: string;
  /** The value in words, for assistive technology ("200 litres"). */
  valueText?: (value: number) => string;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Goo Slider. Press the knob and a drop of goo pulls up out of it with the
 * value, trails a beat behind as you drag, and drips back in when you let go.
 * Everything moves on springs. Keyboard: arrows ±1 (Shift ±10), Page Up/Down,
 * Home/End.
 */
export function GooSlider({
  value,
  defaultValue = 50,
  min = 0,
  max = 100,
  onValueChange,
  label,
  labelledBy,
  valueText,
  className,
  style,
}: GooSliderProps) {
  const root = React.useRef<HTMLDivElement>(null);
  const track = React.useRef<HTMLDivElement>(null);
  const fill = React.useRef<HTMLDivElement>(null);
  const knob = React.useRef<HTMLDivElement>(null);
  const drop = React.useRef<HTMLDivElement>(null);
  const num = React.useRef<HTMLDivElement>(null);
  const handle = React.useRef<HTMLSpanElement>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const engine = React.useRef<GooSliderEngine | null>(null);
  // the latest callback, for the engine to call
  const onChange = React.useRef(onValueChange);
  React.useEffect(() => { onChange.current = onValueChange; });
  const [start] = React.useState(value ?? defaultValue);
  // the last value the slider itself reported: a parent catching up to it isn't a change from code
  const reported = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    ensureGooFilters();
    const e = new GooSliderEngine(
      { root: root.current!, track: track.current!, fill: fill.current!, knob: knob.current!, drop: drop.current!, num: num.current!, handle: handle.current!, input: input.current! },
      { min, max, value: start, onChange: (v: number) => { reported.current = v; onChange.current?.(v); } },
    );
    engine.current = e;
    root.current!.setAttribute("data-ready", "");   // the engine draws from here on
    return () => e.destroy();
    // the engine is made once; later changes go through set() / setRange()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => { engine.current?.setRange(min, max); }, [min, max]);
  React.useEffect(() => {
    if (value === undefined || !engine.current || value === reported.current) return;
    if (value !== engine.current.value) engine.current.set(value, { silent: true });
  }, [value]);

  const shown = value ?? start;
  return (
    <div
      ref={root}
      className={["fui-gs", className].filter(Boolean).join(" ")}
      // where the value sits (0 – 1), so the first paint, before the engine runs, is already right
      style={{ "--p": (Math.min(max, Math.max(min, start)) - min) / (max - min || 1), ...style } as React.CSSProperties}
    >
      <div ref={track} className="fui-gs__track" />
      <div ref={fill} className="fui-gs__fill" />
      <div className="fui-gs__goo" aria-hidden="true">
        <div ref={drop} className="fui-gs__drop" />
        <div ref={knob} className="fui-gs__knob" />
      </div>
      <div ref={num} className="fui-gs__num" aria-hidden="true">{start}</div>
      {/* the real control: it has the focus, the keys and the value. The engine writes to it. */}
      <input
        ref={input}
        className="fui-gs__input"
        type="range"
        min={min}
        max={max}
        step={1}
        defaultValue={start}
        aria-label={labelledBy ? undefined : label ?? "Value"}
        aria-labelledby={labelledBy}
        aria-valuetext={valueText?.(shown)}
      />
      <span ref={handle} className="fui-gs__handle" aria-hidden="true" />
    </div>
  );
}
