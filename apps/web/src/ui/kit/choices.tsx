import { useEffect, useId, type ComponentProps } from "react";
import "../../styles/index.js";
import "./fields.css"; // the legend, hint and error share the field shell's classes
import "./choices.css";
import { announce } from "./feedback.js";
import { Icon } from "./icons.js";
import { cx } from "./util.js";

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** A second line that explains the option. */
  description?: string;
  disabled?: boolean;
}

export interface ChoiceListProps<T extends string> {
  /** The question. Rendered as the group's legend. */
  legend: string;
  options: readonly Choice<T>[];
  /** null until the learner chooses: no option is ever chosen for them. */
  value: T | null;
  onChange: (value: T) => void;
  hint?: string;
  error?: string;
  /** Every option out of service at once. One option: `disabled` on that option. */
  disabled?: boolean;
  /** The form name of the group. Generated when left out. */
  name?: string;
  className?: string;
}

/**
 * Choose one of a few options, each a full-width row. Native radio buttons: Tab enters the group,
 * the arrow keys move between options and choose as they go.
 * <ChoiceList legend="How sure are you?" options={levels} value={confidence} onChange={setConfidence} />
 */
export function ChoiceList<T extends string>({ legend, options, value, onChange, hint, error, disabled, name, className }: ChoiceListProps<T>) {
  const id = useId();
  useEffect(() => {
    if (error) announce(`${legend}: ${error}`);
  }, [legend, error]);
  return (
    <fieldset className={cx("k-choices", className)} disabled={disabled} aria-describedby={cx(hint && `${id}-hint`, error && `${id}-error`) || undefined}>
      <legend className="k-field__label">{legend}</legend>
      {hint && (
        <p className="k-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div className="k-choices__list">
        {options.map((option, i) => (
          <label key={option.value} className="k-choice" data-kind="radio">
            <input
              className="k-choice__input"
              type="radio"
              name={name ?? id}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              aria-labelledby={`${id}-${i}-label`}
              aria-describedby={option.description ? `${id}-${i}-description` : undefined}
            />
            <span className="k-choice__mark" aria-hidden="true" />
            <span className="k-choice__text">
              <span id={`${id}-${i}-label`}>{option.label}</span>
              {option.description && (
                <span className="k-choice__description" id={`${id}-${i}-description`}>
                  {option.description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p className="k-field__error" id={`${id}-error`}>
          <Icon name="critical" />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}

interface ToggleProps extends Omit<ComponentProps<"input">, "type" | "checked" | "onChange" | "children"> {
  label: string;
  /** A second line that explains what the option does. */
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Toggle({ kind, label, description, checked, onChange, className, ...rest }: ToggleProps & { kind: "check" | "switch" }) {
  const id = useId();
  return (
    <label className={cx("k-choice", className)} data-kind={kind}>
      <input
        {...rest}
        className="k-choice__input"
        type="checkbox"
        role={kind === "switch" ? "switch" : undefined}
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-description` : undefined}
      />
      <span className="k-choice__mark" aria-hidden="true">
        {kind === "check" ? <Icon name="check" /> : <i />}
      </span>
      <span className="k-choice__text">
        <span id={`${id}-label`}>{label}</span>
        {description && (
          <span className="k-choice__description" id={`${id}-description`}>
            {description}
          </span>
        )}
      </span>
      {kind === "switch" && (
        <span className="k-choice__state" aria-hidden="true">
          {checked ? "On" : "Off"}
        </span>
      )}
    </label>
  );
}

export type CheckFieldProps = ToggleProps;

/**
 * A yes-or-no answer that is part of something the learner sends later. Native checkbox.
 * <CheckField label="Show the worked example first" checked={worked} onChange={setWorked} />
 */
export function CheckField(props: CheckFieldProps) {
  return <Toggle {...props} kind="check" />;
}

export type SwitchProps = ToggleProps;

/**
 * A setting that takes effect the moment it changes. The state is drawn and written out: On or Off.
 * <Switch label="Reduce motion" checked={prefs.reducedMotion} onChange={(on) => setPrefs({ reducedMotion: on })} />
 */
export function Switch(props: SwitchProps) {
  return <Toggle {...props} kind="switch" />;
}
