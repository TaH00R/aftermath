// Small shared pieces for the screens: one live region, a dialog, a number field that commits on
// blur or Enter, a radio group and a status tag. Native elements throughout.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * When the control that had focus is replaced by something else, focus must go to what replaced it,
 * or keyboard and screen reader users are dropped at the top of the page. Put the returned ref on the
 * new element (with tabIndex={-1} if it is not a control).
 */
export function useFocusWhen<T extends HTMLElement>(when: boolean) {
  const ref = useRef<T>(null);
  const was = useRef(when);
  useEffect(() => {
    if (when && !was.current) ref.current?.focus();
    was.current = when;
  }, [when]);
  return ref;
}

let push: ((text: string) => void) | null = null;
/** Tell screen reader users something changed, without moving focus. */
export const announce = (text: string): void => push?.(text);

export function LiveRegion() {
  const [msg, setMsg] = useState({ text: "", n: 0 });
  useEffect(() => {
    push = (text) => setMsg((m) => ({ text, n: m.n + 1 }));
    return () => {
      push = null;
    };
  }, []);
  // The trailing space alternates so the same sentence twice in a row is still announced.
  return (
    <div className="visually-hidden" role="status" aria-live="polite">
      {msg.text}
      {msg.n % 2 ? " " : ""}
    </div>
  );
}

/** A modal on the native dialog element: Escape closes it and focus returns to where it was. */
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose}>
      {open && (
        <>
          <div className="dialog-head">
            <h2 id={id}>{title}</h2>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}

/** A wide table scrolls inside this region, which the keyboard can reach, so the page itself never scrolls sideways. */
export function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="scroll" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

/** Symbol and word together, so a state never depends on colour. */
export function Tag({ tone, children }: { tone: "ok" | "warning" | "critical" | "inactive"; children: ReactNode }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export const Done = ({ done, yes = "Done", no = "Not yet" }: { done: boolean; yes?: string; no?: string }) => (
  <Tag tone={done ? "ok" : "inactive"}>{done ? `● ${yes}` : `○ ${no}`}</Tag>
);

interface AmountProps {
  id: string;
  label: string;
  unit: string;
  value: number;
  /** What the decrease and increase buttons move by. Any whole number can be typed. */
  step: number;
  /** Returns the reason when the amount is refused, or null when it was taken. */
  onCommit(value: number): string | null;
  /** Tells the parent whether this field holds something that was not accepted. */
  onInvalid?(id: string, invalid: boolean): void;
}

/** A whole-number field with decrease and increase buttons. It commits on blur, on Enter and on the buttons. */
export function Amount({ id, label, unit, value, step, onCommit, onInvalid }: AmountProps) {
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(String(value));
    setError(null);
    onInvalid?.(id, false);
    // The engine's value changed (accepted, cleared or reset): show it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const commit = (raw: string): void => {
    const n = Number(raw);
    const problem = raw.trim() === "" || !Number.isInteger(n) || n < 0 ? "Enter a whole number, 0 or more." : n === value ? null : onCommit(n);
    if (problem === null && n !== value) return; // accepted: the effect above shows the new value
    if (problem === null) setDraft(String(value));
    setError(problem);
    onInvalid?.(id, problem !== null);
    if (problem) announce(problem);
  };
  return (
    <div className="amount">
      <label htmlFor={id}>{label}</label>
      <div className="amount-row">
        <button type="button" aria-label={`${label}: ${step} ${unit} less`} onClick={() => commit(String(Math.max(0, value - step)))}>
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={draft}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(draft);
            }
          }}
        />
        <span className="unit">{unit}</span>
        <button type="button" aria-label={`${label}: ${step} ${unit} more`} onClick={() => commit(String(value + step))}>
          +
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="error">
          {error}
        </p>
      )}
    </div>
  );
}

interface ChoicesProps {
  legend: ReactNode;
  options: readonly { id: string; label: string }[];
  value: string | null;
  onChange(id: string): void;
  disabled?: boolean;
}

/** A radio group as large rows. */
export function Choices({ legend, options, value, onChange, disabled }: ChoicesProps) {
  const name = useId();
  return (
    <fieldset className="choices" disabled={disabled}>
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.id}>
          <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * A one-off answer as a row of buttons. Each press is a deliberate act, so moving through the options
 * with the keyboard never records anything (arrowing through radio buttons would).
 */
export function Say({ label, options, said, onSay }: { label: string; options: readonly { id: string; label: string }[]; said: string | null; onSay(id: string): void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="prompt">
        {label}
      </p>
      <div className="actions">
        {options
          .filter((o) => said === null || o.id === said)
          .map((o) => (
            // The pressed button stays where it is, so focus stays with it.
            <button key={o.id} type="button" aria-pressed={said === null ? undefined : true} onClick={() => said === null && onSay(o.id)}>
              {said === null ? o.label : `● ${o.label}`}
            </button>
          ))}
      </div>
      {said !== null && (
        <p className="note" role="status">
          Noted. Archive weighs this with everything else.
        </p>
      )}
    </div>
  );
}
