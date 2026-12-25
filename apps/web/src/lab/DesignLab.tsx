// The design lab: a bar at the foot of the page for looking at the same game in different designs.
// One slider steps through the designs. "Compare" splits the screen between two of them, with a slider
// for where the seam is. "Tune" opens three more sliders that adjust whichever design is showing.
// Nothing here touches the game's state.
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { DESIGNS, designIndex } from "../designs/index.js";
import { Button, IconButton, KeyHint } from "../ui/kit/index.js";
import { RANGES, TUNE_DEFAULTS, useLab, type LabState } from "./store.js";

const last = DESIGNS.length - 1;

function DesignSlider({ side, inputRef }: { side: "a" | "b"; inputRef?: RefObject<HTMLInputElement | null> }) {
  const id = useId();
  const compare = useLab((l) => l.compare);
  const index = useLab((l) => designIndex(l[side]));
  const set = useLab((l) => l.set);
  const choose = (i: number): void => {
    const design = DESIGNS[i];
    if (design) set(side === "a" ? { a: design.id } : { b: design.id });
  };
  const design = DESIGNS[index];
  return (
    <div className="lab__design" data-side={side}>
      <label className="lab__label" htmlFor={id}>
        {compare ? `Design ${side.toUpperCase()}` : "Design"}
      </label>
      <div className="lab__slider" style={{ "--stops": DESIGNS.length } as CSSProperties}>
        <input
          ref={inputRef}
          id={id}
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(e) => choose(Number(e.currentTarget.value))}
          aria-valuetext={`${design?.name}, ${index + 1} of ${DESIGNS.length}`}
        />
        {/* The names under the track are a picture of the slider's stops. A press on one is a pointer shortcut for moving the slider there. */}
        <div className="lab__stops" aria-hidden="true">
          {DESIGNS.map((d, i) => (
            <span key={d.id} className="lab__stop" data-on={i === index || undefined} onClick={() => choose(i)}>
              <i />
              <span className="lab__stop-number">{i + 1}</span>
              <span className="lab__stop-name">{d.name}</span>
            </span>
          ))}
        </div>
      </div>
      <output className="lab__reading" htmlFor={id}>
        {design?.name}
      </output>
    </div>
  );
}

type RangeKey = keyof typeof RANGES;

function Range({ name, label, reading, spoken }: { name: RangeKey; label: string; reading: (value: number) => string; spoken?: (value: number) => string }) {
  const id = useId();
  const value = useLab((l) => l[name]);
  const set = useLab((l) => l.set);
  return (
    <div className="lab__range" data-name={name}>
      <label className="lab__label" htmlFor={id}>
        {label}
      </label>
      <input id={id} type="range" {...RANGES[name]} value={value} onChange={(e) => set({ [name]: Number(e.currentTarget.value) } as Partial<LabState>)} aria-valuetext={(spoken ?? reading)(value)} />
      <output className="lab__reading" htmlFor={id}>
        {reading(value)}
      </output>
    </div>
  );
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

export function DesignLab() {
  const lab = useLab();
  const bar = useRef<HTMLElement>(null);
  const firstSlider = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const tuneId = useId();
  const design = DESIGNS[designIndex(lab.a)];

  // The page keeps clear of the bar: its height is the page's bottom padding and scroll padding.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    // Height plus the gap under it: minimised, the button floats a little above the edge.
    const measure = (): void => root.style.setProperty("--lab-h", `${Math.ceil(el.getBoundingClientRect().height + (parseFloat(getComputedStyle(el).bottom) || 0))}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => {
      observer.disconnect();
      root.style.removeProperty("--lab-h");
    };
  }, [lab.bar]);

  // Opening or minimising replaces the control that was pressed, so focus goes to what took its place.
  const shown = useRef(lab.bar);
  useEffect(() => {
    if (shown.current !== lab.bar) (lab.bar === "open" ? firstSlider : opener).current?.focus();
    shown.current = lab.bar;
  }, [lab.bar]);

  // Keys work wherever focus is, including inside a dialog, where the bar itself cannot be reached.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const { a, compare, set } = useLab.getState();
      if (event.code === "Period" || event.code === "Comma") {
        const next = DESIGNS[(designIndex(a) + (event.code === "Period" ? 1 : last)) % DESIGNS.length];
        if (next) set({ a: next.id });
      } else if (event.code === "Slash") set({ compare: !compare });
      else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (lab.bar === "min") {
    return (
      <aside className="lab lab--min" aria-label="Design lab" ref={bar}>
        <Button ref={opener} className="lab__opener" onClick={() => lab.set({ bar: "open" })}>
          Design lab
          <span className="lab__opener-name">{design?.name}</span>
        </Button>
      </aside>
    );
  }

  const tuned = lab.density !== TUNE_DEFAULTS.density || lab.round !== TUNE_DEFAULTS.round || lab.hue !== TUNE_DEFAULTS.hue;
  return (
    <aside className="lab" aria-label="Design lab" ref={bar} data-compare={lab.compare || undefined}>
      <div className="lab__row">
        <p className="lab__title">
          <i aria-hidden="true" />
          Design lab
        </p>
        <DesignSlider side="a" inputRef={firstSlider} />
        {lab.compare && (
          <>
            <Range name="split" label="Split" reading={(v) => `${v} / ${100 - v}`} spoken={(v) => `${v} percent design A, ${100 - v} percent design B`} />
            <DesignSlider side="b" />
          </>
        )}
        {!lab.compare && <p className="lab__note">{design?.note}</p>}
        <div className="lab__actions">
          <Button aria-pressed={lab.compare} onClick={() => lab.set({ compare: !lab.compare })}>
            Compare
          </Button>
          {lab.compare && <Button onClick={() => lab.set({ a: lab.b, b: lab.a })}>Swap</Button>}
          <Button aria-expanded={lab.tune} aria-controls={tuneId} onClick={() => lab.set({ tune: !lab.tune })}>
            Tune{tuned && <span className="lab__dot" aria-hidden="true" />}
          </Button>
          <IconButton icon="minus" label="Minimise the design lab" onClick={() => lab.set({ bar: "min" })} />
        </div>
      </div>
      {lab.tune && (
        <div className="lab__row lab__row--tune" id={tuneId} role="group" aria-label="Tune the design">
          <Range name="density" label="Density" reading={(v) => `${v}%`} />
          <Range name="round" label="Corners" reading={(v) => `${v}%`} />
          <Range name="hue" label="Accent hue" reading={(v) => `${signed(v)}°`} spoken={(v) => `${signed(v)} degrees`} />
          <Button aria-disabled={!tuned || undefined} onClick={() => lab.set({ ...TUNE_DEFAULTS })}>
            Reset tuning
          </Button>
          <p className="lab__keys">
            <KeyHint keys={["Alt", "."]} /> next design <KeyHint keys={["Alt", ","]} /> previous <KeyHint keys={["Alt", "/"]} /> compare
          </p>
        </div>
      )}
    </aside>
  );
}
