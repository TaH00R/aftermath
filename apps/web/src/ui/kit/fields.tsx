import { useEffect, useId, useRef, useState, type ChangeEvent, type ComponentProps, type CSSProperties, type KeyboardEvent, type ReactNode, type WheelEvent } from "react";
import "../../styles/index.js";
import "./fields.css";
import { announce } from "./feedback.js";
import { Icon, Scale } from "./icons.js";
import { Unit } from "./layout.js";
import { clamp, cx, formatNumber } from "./util.js";

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  className?: string;
  children: ReactNode;
}

/** The shell every field shares: label, hint, control, then the problem in words with its symbol. */
function Field({ id, label, hint, error, className, children }: FieldProps) {
  // A new problem is also spoken once, politely, with the field's name.
  useEffect(() => {
    if (error) announce(`${label}: ${error}`);
  }, [label, error]);
  return (
    <div className={cx("k-field", className)}>
      <label className="k-field__label" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="k-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p className="k-field__error" id={`${id}-error`}>
          <Icon name="critical" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

const ids = (...parts: (string | false | null | undefined)[]): string | undefined => cx(...parts) || undefined;

export interface TextFieldProps extends Omit<ComponentProps<"input">, "type"> {
  label: string;
  /** Help that is always visible, read with the label. */
  hint?: string;
  /** What is wrong and how to fix it. Its presence marks the field invalid. */
  error?: string;
}

/**
 * One line of text.
 * <TextField label="Name this plan" value={name} onChange={(e) => setName(e.target.value)} />
 */
export function TextField({ label, hint, error, id: given, className, ...rest }: TextFieldProps) {
  const auto = useId();
  const id = given ?? auto;
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <input {...rest} id={id} type="text" className="k-input" aria-invalid={error ? true : undefined} aria-describedby={ids(hint && `${id}-hint`, error && `${id}-error`)} />
    </Field>
  );
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps<T extends string> {
  label: string;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Choose one from a list that is long, or grows, or is a side matter on a full screen. Native
 * select. For a few options the learner should weigh against each other, use ChoiceList.
 * <SelectField label="Compare with" options={runs} value={other} onChange={setOther} />
 */
export function SelectField<T extends string>({ label, options, value, onChange, hint, error, disabled, id: given, className }: SelectFieldProps<T>) {
  const auto = useId();
  const id = given ?? auto;
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      <span className="k-select">
        <select id={id} className="k-input" value={value} disabled={disabled} onChange={(event) => onChange(event.currentTarget.value as T)} aria-invalid={error ? true : undefined} aria-describedby={ids(hint && `${id}-hint`, error && `${id}-error`)}>
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevron" />
      </span>
    </Field>
  );
}

export interface NumberBounds {
  min?: number;
  max?: number;
  /** What the buttons and the arrow keys move by. Default 1. A typed number does not have to be a multiple of it. */
  step?: number;
  /** What a typed number must be a multiple of, counting from `min` or from zero. Default 1: whole numbers. "any" takes any number. */
  multipleOf?: number | "any";
}

/** What is wrong with a number, in words, or null. A screen can use it to check a plan before sending it. */
export function numberProblem(value: number | null, { min, max, multipleOf = 1 }: NumberBounds, unit = ""): string | null {
  if (value === null) return null;
  const suffix = unit && ` ${unit}`;
  if (min !== undefined && value < min) return `The least you can enter is ${formatNumber(min)}${suffix}.`;
  if (max !== undefined && value > max) return `The most you can enter is ${formatNumber(max)}${suffix}.`;
  if (multipleOf === "any") return null;
  const base = min ?? 0;
  const steps = (value - base) / multipleOf;
  if (Math.abs(steps - Math.round(steps)) < 1e-9) return null;
  return multipleOf === 1 && Number.isInteger(base) ? "Enter a whole number." : `Enter a number in steps of ${formatNumber(multipleOf)}, counting from ${formatNumber(base)}.`;
}

/**
 * The next value one step up or down. It lands on a multiple of the step (333 goes up to 340 with
 * a step of 10) and never passes a bound. From empty it starts at zero or the nearest bound.
 */
export function stepNumber(value: number | null, direction: 1 | -1, { min, max, step = 1 }: NumberBounds): number {
  const lo = min ?? -Infinity;
  const hi = max ?? Infinity;
  if (value === null) return clamp(0, lo, hi);
  const base = min ?? 0;
  const steps = (value - base) / step;
  const next = direction > 0 ? Math.floor(steps + 1e-9) + 1 : Math.ceil(steps - 1e-9) - 1;
  return clamp(Number((base + next * step).toFixed(10)), lo, hi);
}

interface NumberInputOptions extends NumberBounds {
  value: number | null;
  onChange: (value: number | null) => void;
  onCommit?: (value: number | null) => void;
  unit?: string;
  /** Keep an empty or out-of-range entry in the box without sending it (RangeField, whose value is never out of range). */
  hold?: boolean;
}

/** The behaviour of every number box: native input, arrow keys, bounds, and the problem in words. */
function useNumberInput({ value, onChange, onCommit, min, max, step = 1, multipleOf = 1, unit, hold = false }: NumberInputOptions) {
  const [held, setHeld] = useState<string | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [flagged, setFlagged] = useState(false);
  const bounds = { min, max, step, multipleOf };
  const whole = multipleOf !== "any" && Number.isInteger(multipleOf) && Number.isInteger(min ?? 0);
  const entered = held === null ? value : held === "" ? null : Number(held);
  const problem = unreadable ? "Enter a number." : numberProblem(entered, bounds, unit);
  /*
   * A problem is not shown while the learner is still typing: "-" and "5" are on the way to "-5"
   * and "500". It shows when they finish the edit (Enter, or leaving the box) and stays, changing
   * with what they type, until the entry is one the field takes. The slider's box is the exception:
   * an entry it cannot take is dropped on leaving, so there the reason shows at once.
   */
  const shown = hold || flagged ? problem : null;

  /*
   * A finished edit is reported once, through onCommit. `committed` is the value as of the last
   * report. While the learner is editing it stays put; a value that changes for any other reason
   * (the screen resets the plan) moves it, so that change is never reported as the learner's.
   */
  const committed = useRef(value);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) committed.current = value;
  }, [value]);
  const commit = (next: number | null): void => {
    editing.current = false;
    if (next === committed.current) return;
    committed.current = next;
    onCommit?.(next);
  };

  const send = (next: number | null): void => {
    setHeld(null);
    if (next === value) return;
    editing.current = true;
    onChange(next);
  };
  /** False when a step that way would not move the value that way: it is at, or already past, the bound. */
  const canStep = (direction: 1 | -1): boolean => value === null || (stepNumber(value, direction, bounds) - value) * direction > 0;
  /** One step. A press of a step button is a finished edit; an arrow key is part of one that ends at Enter or on leaving the box. */
  const stepBy = (direction: 1 | -1, finished = false): void => {
    if (!canStep(direction)) return;
    const next = stepNumber(value, direction, bounds);
    setUnreadable(false);
    setFlagged(false);
    send(next);
    if (finished) commit(next);
  };
  /** Enter, or leaving the box. An entry the field refuses is not reported: its problem shows, and the edit finishes when it is fixed. */
  const finish = (): void => {
    setFlagged(problem !== null);
    if (problem === null) commit(value);
    else editing.current = false;
  };

  const input = {
    type: "number",
    // A keypad only where no minus sign can be needed: phone keypads do not have one.
    inputMode: min !== undefined && min >= 0 ? (whole ? "numeric" : "decimal") : undefined,
    min,
    max,
    step: multipleOf,
    value: held ?? value ?? "",
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const raw = event.currentTarget.value;
      const next = raw === "" ? null : Number(raw);
      const bad = event.currentTarget.validity.badInput;
      const taken = !bad && numberProblem(next, bounds) === null;
      setUnreadable(bad);
      if (taken) setFlagged(false);
      if (hold && (next === null || !taken)) setHeld(raw);
      else send(next);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") finish();
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      stepBy(event.key === "ArrowUp" ? 1 : -1);
    },
    onBlur: () => {
      setHeld(null);
      finish();
    },
    // A wheel turned over a focused number box would change the learner's plan without their meaning to.
    onWheel: (event: WheelEvent<HTMLInputElement>) => event.currentTarget.blur(),
  } satisfies ComponentProps<"input">;

  return { input, problem: shown, stepBy, canStep };
}

interface NumberBoxProps {
  id: string;
  input: ComponentProps<"input">;
  unit?: string;
  unitLabel?: string;
  invalid: boolean;
  describedBy?: string;
  disabled?: boolean;
  label?: string;
}

/** The well a number is typed into, with its unit inside the same box. */
function NumberBox({ id, input, unit, unitLabel, invalid, describedBy, disabled, label }: NumberBoxProps) {
  return (
    <span className="k-number" style={{ "--unit-ch": unit?.length ?? 0 } as CSSProperties}>
      <input {...input} id={id} className="k-input" disabled={disabled} aria-label={label} aria-invalid={invalid || undefined} aria-describedby={ids(describedBy, unit && `${id}-unit`)} />
      {unit && <Unit className="k-number__unit" id={`${id}-unit`} unit={unit} unitLabel={unitLabel} />}
    </span>
  );
}

export interface NumberFieldProps extends NumberBounds {
  label: string;
  /** null when the box is empty. A number outside the bounds is still passed to onChange; the problem shows under the box once the learner finishes the edit. */
  value: number | null;
  /** Every change, as it happens: each keystroke, each step. Keep the value in state here. */
  onChange: (value: number | null) => void;
  /**
   * A finished edit, once: on Enter and on leaving the box when the value differs from the last one
   * reported, and at once after a press of a step button. An entry the field refuses (outside the
   * bounds, off the step, not a number) is not reported. Send the engine its action from here.
   */
  onCommit?: (value: number | null) => void;
  /** Shown inside the box after the number: "L". */
  unit?: string;
  /** The unit as spoken: "litres". */
  unitLabel?: string;
  hint?: string;
  /** A problem found outside the field, such as the engine refusing the plan. Shown in place of the field's own check. */
  error?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * A number the learner types, with its unit. For a prediction or any amount without a natural step.
 * Whole numbers unless `multipleOf` says otherwise: multipleOf="any" takes decimals.
 * <NumberField label="Total harvest" unit="kg" unitLabel="kilograms" min={0} value={guess} onChange={setGuess} />
 */
export function NumberField(props: NumberFieldProps) {
  const { label, hint, error, unit, unitLabel, disabled, className } = props;
  const auto = useId();
  const id = props.id ?? auto;
  const { input, problem } = useNumberInput(props);
  const shown = error ?? problem;
  return (
    <Field id={id} label={label} hint={hint} error={shown} className={cx("k-field--number", className)}>
      <NumberBox id={id} input={input} unit={unit} unitLabel={unitLabel} invalid={Boolean(shown)} disabled={disabled} describedBy={ids(hint && `${id}-hint`, shown && `${id}-error`)} />
    </Field>
  );
}

/**
 * A number with decrease and increase buttons, for an amount the learner adjusts. The buttons and
 * the arrow keys move by `step`; any whole number can still be typed. The buttons stop at the
 * bounds; a typed number outside them stays as typed, with the reason under the box, because the
 * plan is the learner's and is never changed silently.
 * <Stepper label="Water for Terrace A" unit="L" unitLabel="litres" min={0} max={1000} step={10} value={water} onChange={setWater} onCommit={sendToEngine} />
 */
export function Stepper(props: NumberFieldProps) {
  const { label, hint, error, unit, unitLabel, disabled, className } = props;
  const auto = useId();
  const id = props.id ?? auto;
  const { input, problem, stepBy, canStep } = useNumberInput(props);
  const shown = error ?? problem;
  const stepButton = (direction: 1 | -1) => {
    const stopped = !canStep(direction);
    return (
      <button
        type="button"
        className="k-stepper__button"
        aria-label={`${direction > 0 ? "Increase" : "Decrease"} ${label}`}
        disabled={disabled}
        // At a bound the button stays focusable and says it is unavailable, so focus is never lost.
        aria-disabled={stopped || undefined}
        onClick={() => stepBy(direction, true)}
      >
        <Icon name={direction > 0 ? "plus" : "minus"} />
      </button>
    );
  };
  return (
    <Field id={id} label={label} hint={hint} error={shown} className={cx("k-field--number", className)}>
      <div className="k-stepper">
        {stepButton(-1)}
        <NumberBox id={id} input={input} unit={unit} unitLabel={unitLabel} invalid={Boolean(shown)} disabled={disabled} describedBy={ids(hint && `${id}-hint`, shown && `${id}-error`)} />
        {stepButton(1)}
      </div>
    </Field>
  );
}

export interface RangeFieldProps extends Required<Pick<NumberBounds, "min" | "max">> {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  unit?: string;
  unitLabel?: string;
  hint?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * A native slider with a number box beside it, for exploring a quantity. The box is the way to an
 * exact value without dragging. The value never leaves the range: an entry outside it is not taken,
 * and the box says why.
 * <RangeField label="Water for the test bed" unit="L" min={0} max={500} step={10} value={water} onChange={setWater} />
 */
export function RangeField({ label, value, onChange, min, max, step = 1, unit, unitLabel, hint, disabled, id: given, className }: RangeFieldProps) {
  const auto = useId();
  const id = given ?? auto;
  // The typed number must be one the slider can hold, so here it has to be a multiple of the step.
  const typed = useNumberInput({ value, min, max, step, multipleOf: step, unit, hold: true, onChange: (next) => next !== null && onChange(next) });
  const spoken = unitLabel ?? unit;
  return (
    <Field id={id} label={label} hint={hint} error={typed.problem} className={cx("k-range", className)}>
      <div className="k-range__row">
        <div className="k-range__slider">
          <input
            id={id}
            className="k-range__input"
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(Number(event.currentTarget.value))}
            aria-valuetext={spoken ? `${formatNumber(value)} ${spoken}` : undefined}
            aria-describedby={hint && `${id}-hint`}
            style={{ "--at": clamp((value - min) / (max - min), 0, 1) } as CSSProperties}
          />
          <Scale />
          <div className="k-scale-ends" aria-hidden="true">
            <span>{formatNumber(min)}</span>
            <span>{formatNumber(max)}</span>
          </div>
        </div>
        <NumberBox id={`${id}-typed`} label={`${label}, typed`} input={typed.input} unit={unit} unitLabel={unitLabel} invalid={typed.problem !== null} disabled={disabled} describedBy={ids(typed.problem && `${id}-error`)} />
      </div>
    </Field>
  );
}
