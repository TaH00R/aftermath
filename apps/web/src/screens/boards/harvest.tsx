// Fields. The water and compost still to assign, then each terrace: its givens and its two amounts while
// planning, its state in the engine's words once the season runs. The schematic is in harvest-scene.tsx.
import { moduleFor, totalAllocated, totalCompost, type BaseState, type Entity, type Field, type HarvestState } from "@aftermath/simulation";
import { useEffect, useState, type CSSProperties } from "react";
import "./amount.css";
import { Button, Disclosure, Meter, Readout, StatusTag, Stepper } from "../../ui/kit/index.js";
import type { Act } from "../Thing.js";
import { announce } from "../ui.js";
import "./harvest.css";
import { HarvestScene } from "./harvest-scene.js";
import type { Board, BoardProps } from "./index.js";

interface AmountProps {
  id: string;
  label: string;
  unit: string;
  unitLabel?: string;
  hint: string;
  value: number;
  step: number;
  /** Lowest amount the box takes. 0 unless said otherwise. */
  min?: number;
  /** The far end of the slider, and the amount that is needed, marked on it. Without a top there is no slider. */
  top?: number;
  need?: number;
  /** The most that can be given now: the slider stops there. */
  most?: number;
  /** Sends the finished edit to the engine. Returns the engine's reason when it is refused, or null. */
  send(value: number): string | null;
  onInvalid(id: string, invalid: boolean): void;
}

/**
 * The kit's Stepper, held to the engine: one action per finished edit, the engine's refusal under the
 * box, and the screen told whenever the box shows an amount the engine does not hold.
 */
export function Amount({ id, label, unit, unitLabel, hint, value, step, min = 0, top, need, most = Infinity, send, onInvalid }: AmountProps) {
  const [draft, setDraft] = useState<number | null>(value);
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    // The engine's value changed (accepted, cleared or reset): show it.
    setDraft(value);
    setError(undefined);
    onInvalid(id, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  // A box that is gone holds nothing: the engine's value stands.
  useEffect(() => () => onInvalid(id, false), [id, onInvalid]);
  const commit = (next: number | null): void => {
    const problem = next === null ? (min === 0 ? "Enter a whole number, 0 or more." : `Enter a whole number, ${min} or more.`) : next === value ? null : send(next);
    setError(problem ?? undefined);
    onInvalid(id, problem !== null);
  };
  const at = (x: number): string => String((x - min) / Math.max(1, (top ?? 0) - min));
  const release = (): void => {
    if (draft !== null && draft !== value) commit(draft);
  };
  const box = (
    <Stepper
      id={id}
      label={label}
      hint={hint}
      unit={unit}
      unitLabel={unitLabel}
      min={min}
      step={step}
      value={draft}
      error={error}
      onChange={(next) => {
        setDraft(next);
        setError(undefined);
        onInvalid(id, next !== value);
      }}
      onCommit={commit}
    />
  );
  if (top === undefined) return box;
  return (
    <div className="amount">
      {box}
      {/* A second way to set the same amount, for a pointer. The box above is the one the keyboard and screen readers use. */}
      <div className="amount__slide" aria-hidden="true" style={{ "--at": at(Math.min(top, draft ?? value)) } as CSSProperties}>
        <input
          type="range"
          tabIndex={-1}
          min={min}
          max={top}
          step={step}
          value={Math.min(top, draft ?? value)}
          onChange={(e) => {
            const next = Math.min(Math.max(min, most), Number(e.target.value));
            setDraft(next);
            setError(undefined);
            onInvalid(id, next !== value);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onKeyUp={release}
          onBlur={release}
        />
        {need !== undefined && need > min && need <= top && <i className="amount__need" style={{ "--at": at(need) } as CSSProperties} />}
      </div>
    </div>
  );
}

/** The engine's description of one object, opened on request. Opening it is recorded, as "Describe" was. */
export function InWords({ entity, state, act }: { entity: Entity; state: BaseState; act: Act }) {
  return (
    <Disclosure
      className="harvest__words"
      summary={`${entity.label} in words`}
      onToggle={(e) => {
        if (e.currentTarget.open && !state.inspected.includes(entity.id)) act({ type: "inspect", target: entity.id });
      }}
    >
      <p>{entity.summary}</p>
    </Disclosure>
  );
}

function FieldPlan({ f, entity, state, act, onInvalid }: { f: Field; entity: Entity; state: HarvestState; act: Act; onInvalid: BoardProps["onInvalid"] }) {
  const waterLeft = state.reservoir.initial - totalAllocated(state);
  const compostLeft = state.compost.initial - totalCompost(state);
  const nutrients = f.nutrientBase + f.compostAllocated;
  return (
    <>
      <div className="harvest__controls">
        <Amount
          id={`water-${f.id}`}
          label={`Water for ${f.name}`}
          hint={`Needs ${f.waterDemand} L for a full harvest.`}
          unit="L"
          unitLabel="litres"
          step={10}
          value={f.waterAllocated}
          top={Math.ceil((f.waterDemand * 1.25) / 10) * 10}
          need={f.waterDemand}
          most={f.waterAllocated + waterLeft}
          onInvalid={onInvalid}
          send={(liters) => {
            const refused = act({ type: "allocate", fieldId: f.id, liters });
            if (!refused) announce(`${f.name} gets ${liters} litres. ${waterLeft + f.waterAllocated - liters} litres still to assign.`);
            return refused;
          }}
        />
        <Amount
          id={`compost-${f.id}`}
          label={`Compost for ${f.name}`}
          hint={`Has ${nutrients} of the ${f.nutrientNeed} nutrient units it needs.`}
          unit="units"
          step={1}
          value={f.compostAllocated}
          top={Math.max(4, Math.ceil((f.nutrientNeed - f.nutrientBase) * 1.25), f.compostAllocated)}
          need={f.nutrientNeed - f.nutrientBase}
          most={f.compostAllocated + compostLeft}
          onInvalid={onInvalid}
          send={(units) => {
            const refused = act({ type: "compost", fieldId: f.id, units });
            if (!refused) announce(`${f.name} gets ${units} compost units. ${compostLeft + f.compostAllocated - units} units still to assign.`);
            return refused;
          }}
        />
      </div>
      <InWords entity={entity} state={state} act={act} />
    </>
  );
}

/** What is left to assign, or what the season has made of it so far. */
function Supply({ state }: { state: HarvestState }) {
  return (
    <div className="harvest__supply">
      {state.status === "planning" ? (
        <>
          <Meter label="Water still to assign" value={state.reservoir.initial - totalAllocated(state)} max={state.reservoir.initial} unit="L" unitLabel="litres" />
          <Meter label="Compost still to assign" value={state.compost.initial - totalCompost(state)} max={state.compost.initial} unit="units" />
        </>
      ) : (
        <>
          <Meter label="Reservoir" value={state.reservoir.volume} max={state.reservoir.capacity} unit="L" unitLabel="litres" />
          <div className="harvest__readouts">
            <Readout label={state.status === "complete" ? "Harvest" : "Grown so far"} value={state.fields.reduce((a, f) => a + f.progress, 0)} unit="kg" unitLabel="kilograms" size="lg" />
            <Readout label="Runoff" value={state.fields.reduce((a, f) => a + f.runoff, 0)} unit="L" unitLabel="litres" />
          </div>
        </>
      )}
    </div>
  );
}

function Facts({ entity }: { entity: Entity }) {
  return (
    <dl className="harvest__facts">
      {entity.facts.map((x) => (
        <div key={x.label}>
          <dt>{x.label}</dt>
          <dd>{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One terrace: its givens and its two amounts while planning, its state in the engine's words afterwards. */
function FieldCard({ f, entity, state, act, onInvalid }: { f: Field; entity: Entity; state: HarvestState; act: Act; onInvalid: BoardProps["onInvalid"] }) {
  const planning = state.status === "planning";
  return (
    <section aria-labelledby={`field-${f.id}`}>
      <header className="harvest__field-head">
        <h3 id={`field-${f.id}`} className="harvest__name">
          {f.name}
        </h3>
        <span className="harvest__crop">{f.crop}</span>
        {planning ? (
          <span className="harvest__potential">
            Full harvest <b>{f.potentialYield} kg</b>
          </span>
        ) : (
          <StatusTag status={entity.status}>{entity.statusText}</StatusTag>
        )}
      </header>
      {planning ? (
        <FieldPlan f={f} entity={entity} state={state} act={act} onInvalid={onInvalid} />
      ) : (
        <>
          <Facts entity={entity} />
          <InWords entity={entity} state={state} act={act} />
        </>
      )}
    </section>
  );
}

function Plan({ scenario, state: base, act, onInvalid }: BoardProps) {
  const state = base as HarvestState;
  const entities = moduleFor(scenario).entities(state, scenario);
  return (
    <div className="harvest__plan" data-status={state.status}>
      <Supply state={state} />
      <ul className="harvest__fields">
        {state.fields.map((f) => (
          <li key={f.id} className="harvest__field" data-field={f.id}>
            <FieldCard f={f} entity={entities.find((e) => e.id === f.id)!} state={state} act={act} onInvalid={onInvalid} />
          </li>
        ))}
      </ul>
      {state.status === "planning" && (
        <Button className="harvest__clear" icon="reset" onClick={() => act({ type: "clear" })}>
          Clear the plan
        </Button>
      )}
    </div>
  );
}

function Detail({ id, scenario, state: base, act, onInvalid }: BoardProps & { id: string }) {
  const state = base as HarvestState;
  const entity = moduleFor(scenario).entities(state, scenario).find((e) => e.id === id);
  const f = state.fields.find((x) => x.id === id);
  if (!entity) return null;
  return (
    <div className="harvest__plan" data-status={state.status}>
      <div className="harvest__field" data-field={id}>
        {f ? (
          <FieldCard key={id} f={f} entity={entity} state={state} act={act} onInvalid={onInvalid} />
        ) : (
          <section aria-labelledby={`object-${id}`}>
            <header className="harvest__field-head">
              <h3 id={`object-${id}`} className="harvest__name">
                {entity.label}
              </h3>
              <StatusTag status={entity.status}>{entity.statusText}</StatusTag>
            </header>
            <Facts entity={entity} />
            <InWords key={id} entity={entity} state={state} act={act} />
          </section>
        )}
      </div>
      <Supply state={state} />
    </div>
  );
}

const nameOf = (scenario: BoardProps["scenario"], id: unknown): string =>
  (moduleFor(scenario).init(scenario) as HarvestState).fields.find((f) => f.id === id)?.name ?? String(id);

export const harvestBoard: Board = {
  Scene: HarvestScene,
  Plan,
  Detail,
  canClear: true,
  actionWords(a, scenario) {
    if (a.type === "allocate") return `Water for ${nameOf(scenario, a.fieldId)} set to ${String(a.liters)} L`;
    if (a.type === "compost") return `Compost for ${nameOf(scenario, a.fieldId)} set to ${String(a.units)} units`;
    if (a.type === "clear") return "Plan cleared";
    return null;
  },
  metricWords(key, scenario) {
    const field = /^field:(.+):yield$/.exec(key);
    if (field) return `${nameOf(scenario, field[1])} harvest (kg)`;
    const known: Record<string, string> = {
      reservoirRemaining: "Water left in the reservoir (L)",
      waterAllocated: "Water assigned (L)",
      compostUsed: "Compost used (units)",
      minFieldPct: "Lowest terrace, percent of its full harvest",
    };
    return known[key] ?? null;
  },
};
