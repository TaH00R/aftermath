// From Fabric Kit (https://fabrickit.org), MIT License, Copyright (c) 2026 Aditya Sur. See ../../lib/fabricui/LICENSE.
// Changed for Aftermath: only the list is kept (the cards variant and its sliding highlight are removed),
// and the group takes its name from a visible label (aria-labelledby is passed through).
import * as React from "react";
import "./radio.css";

export type RadioOption = {
  value: string;
  label: React.ReactNode;
  /** a dim line under the label */
  hint?: React.ReactNode;
  /** on the right: a price, say */
  meta?: React.ReactNode;
  disabled?: boolean;
};

export type RadioGroupProps = Omit<React.HTMLAttributes<HTMLDivElement>, "onChange" | "defaultValue"> & {
  options: RadioOption[];
  /** The chosen option's value (controlled). */
  value?: string;
  /** The starting choice when uncontrolled. */
  defaultValue?: string;
  /** Called with the new value when the choice changes. */
  onValueChange?: (value: string) => void;
  /** The radios' form name (one is made up if you leave it out). */
  name?: string;
};

/**
 * The dot on its own, a native radio input: white spreads from the centre of
 * the circle, then a dark dot pops in the middle; the old choice draws back
 * to its centre. Takes every <input> prop.
 */
export function Radio({ className, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <span className={["fui fui-radio radio", className].filter(Boolean).join(" ")}>
      <input className="radio__input" type="radio" {...props} />
      <span className="radio__ring"><span className="radio__ink" /></span>
      <span className="radio__dot" />
    </span>
  );
}

/**
 * Radio group. One choice from a few, on native radios (so arrow keys,
 * labels and forms just work), as rows with a line between them.
 */
export function RadioGroup({ options, value, defaultValue, onValueChange, name, className, ...props }: RadioGroupProps) {
  const [own, setOwn] = React.useState(defaultValue);
  const current = value !== undefined ? value : own;
  const auto = React.useId();
  return (
    <div role="radiogroup" className={["fui fui-radio radio-list", className].filter(Boolean).join(" ")} {...props}>
      {options.map(o => (
        <label key={o.value} className="radio-row">
          <Radio
            name={name ?? auto}
            value={o.value}
            disabled={o.disabled}
            checked={current === o.value}
            onChange={() => { if (value === undefined) setOwn(o.value); onValueChange?.(o.value); }}
          />
          <span className="radio-row__text">
            <span className="radio-row__name">{o.label}</span>
            {o.hint != null && <span className="radio-row__hint">{o.hint}</span>}
          </span>
          {o.meta != null && <span className="radio-row__meta">{o.meta}</span>}
        </label>
      ))}
    </div>
  );
}
