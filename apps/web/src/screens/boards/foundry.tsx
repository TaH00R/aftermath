// Foundry. Each generator with its line, then each yard with the line that feeds it and the loads it supplies,
// then the spare link. While planning it shows only the givens and the plan. The engine's description of the
// first hour is the projection, so its facts, status and words appear only once the run has started.
// The diagram is in foundry-scene.tsx. It reuses the Harvest board's layout classes and its Amount and InWords controls.
import type { Scenario } from "@aftermath/contracts";
import { moduleFor, type BlackoutLine, type BlackoutState, type Entity } from "@aftermath/simulation";
import type { ReactNode } from "react";
import { Readout, SelectField, StatusTag, Switch } from "../../ui/kit/index.js";
import type { Act } from "../Thing.js";
import { announce } from "../ui.js";
import { FoundryScene } from "./foundry-scene.js";
import { Amount, InWords } from "./harvest.js";
import type { Board, BoardProps } from "./index.js";
import "./foundry.css";

type Fact = { label: string; value: string };
type Tag = [Entity["status"], string];

function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="harvest__facts">
      {facts.map((x) => (
        <div key={x.label}>
          <dt>{x.label}</dt>
          <dd>{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One object: the givens and its plan tag while planning, the engine's facts, status and words afterwards. */
function Part({ id, name, level, given, tag, entity, state, act, children }: {
  id: string; name: string; level: 3 | 4; given: Fact[]; tag?: Tag; entity: Entity | undefined; state: BlackoutState; act: Act; children?: ReactNode;
}) {
  const planning = state.status === "planning";
  const H = level === 3 ? "h3" : "h4";
  const shownTag: Tag | undefined = planning ? tag : entity && [entity.status, entity.statusText];
  return (
    <section className={level === 4 ? "foundry__part" : undefined} aria-labelledby={`part-${id}`}>
      <header className={level === 3 ? "harvest__field-head" : "foundry__part-head"}>
        <H id={`part-${id}`} className={level === 3 ? "harvest__name" : "foundry__part-name"}>
          {name}
        </H>
        {shownTag && <StatusTag status={shownTag[0]}>{shownTag[1]}</StatusTag>}
      </header>
      <Facts facts={planning || !entity ? given : entity.facts} />
      {planning && children}
      {!planning && entity && <InWords entity={entity} state={state} act={act} />}
    </section>
  );
}

const lineTag = (l: BlackoutLine): Tag => (l.failed ? ["critical", "▲ Failed"] : l.closed ? ["ok", "● Closed"] : ["inactive", "○ Open"]);

function LineSwitch({ line, act }: { line: BlackoutLine; act: Act }) {
  return (
    <div className="harvest__controls">
      <Switch
        label={`${line.name} closed`}
        description="A closed line can carry power. An open line carries nothing."
        checked={line.closed}
        onChange={(closed) => {
          if (!act({ type: closed ? "closeLine" : "openLine", lineId: line.id })) announce(`${line.name} ${closed ? "closed" : "open"}.`);
        }}
      />
    </div>
  );
}

/** The pieces of the board, each at the heading level its place asks for. */
function pieces({ scenario, state: base, act, onInvalid }: BoardProps) {
  const state = base as BlackoutState;
  const planning = state.status === "planning";
  const entities = planning ? [] : moduleFor(scenario).entities(state, scenario);
  const ent = (id: string) => entities.find((e) => e.id === id);
  const name = (id: string) => [...state.generators, ...state.substations].find((x) => x.id === id)?.name ?? id;
  const hours = state.maxTicks * state.hoursPerTick;
  const lineOf = (from: string) => state.lines.find((l) => l.from === from)!;
  const feedOf = (yardId: string) => state.lines.find((l) => l.to === yardId && state.substations.some((x) => x.id === l.from));
  const dispatched = state.generators.reduce((a, g) => a + g.dispatchKw, 0);
  const switchedOn = state.loads.filter((l) => l.on).reduce((a, l) => a + l.demandKw, 0);
  const served = state.loads.reduce((a, l) => a + l.energyKwh, 0);
  const linked = state.lines.find((l) => l.id === state.link.lineId);
  const lineGiven = (l: BlackoutLine): Fact[] => [
    { label: "From", value: name(l.from) },
    { label: "To", value: name(l.to) },
    { label: "Built for", value: `${l.capacityKw} kW` },
    { label: "Condition", value: l.failed ? "failed" : "intact" },
  ];
  const line = (l: BlackoutLine, level: 3 | 4) => (
    <Part key={l.id} id={l.id} name={l.name} level={level} given={lineGiven(l)} tag={lineTag(l)} entity={ent(l.id)} state={state} act={act}>
      <LineSwitch line={l} act={act} />
    </Part>
  );
  const generator = (g: BlackoutState["generators"][number]) => {
    const line = lineOf(g.id);
    return (
      <Part
        id={g.id}
        name={g.name}
        level={3}
        given={[
          { label: "Capacity", value: `${g.capacityKw} kW` },
          { label: "Store", value: g.storeKwh === null ? "no limit" : `${g.storeKwh} kWh` },
          { label: "Feeds", value: `${name(line.to)} through ${line.name}` },
        ]}
        tag={g.dispatchKw > 0 ? ["ok", "● Dispatched"] : ["inactive", "○ Idle"]}
        entity={ent(g.id)}
        state={state}
        act={act}
      >
        <div className="harvest__controls">
          <Amount
            id={`dispatch-${g.id}`}
            label={`${g.name} dispatch`}
            hint={`Up to ${g.capacityKw} kW. ${g.storeKwh === null ? "Its energy has no limit." : `Its store holds ${g.storeKwh} kWh for ${hours} hours.`}`}
            unit="kW"
            unitLabel="kilowatts"
            step={5}
            value={g.dispatchKw}
            top={g.capacityKw}
            onInvalid={onInvalid}
            send={(kw) => {
              const refused = act({ type: "dispatch", generatorId: g.id, kw });
              if (!refused) announce(`${g.name} dispatched at ${kw} kW.`);
              return refused;
            }}
          />
        </div>
      </Part>
    );
  };
  const yard = (x: BlackoutState["substations"][number]) => {
    const feed = feedOf(x.id);
    const loads = state.loads.filter((l) => l.at === x.id);
    const gens = state.generators.filter((g) => lineOf(g.id).to === x.id).map((g) => g.name);
    return (
      <Part
        id={x.id}
        name={x.name}
        level={3}
        given={[
          { label: "Fed by", value: [...gens, ...(feed ? [`${feed.name} from ${name(feed.from)}`] : [])].join(", ") || "nothing" },
          { label: "Loads", value: loads.map((l) => `${l.name} (${l.demandKw} kW)`).join(", ") || "none" },
        ]}
        entity={ent(x.id)}
        state={state}
        act={act}
      />
    );
  };
  const load = (l: BlackoutState["loads"][number], level: 3 | 4) => (
    <Part
      key={l.id}
      id={l.id}
      name={l.name}
      level={level}
      given={[
        { label: "Demand", value: `${l.demandKw} kW` },
        { label: "Priority", value: `${l.priority}${l.critical ? " (critical)" : ""}` },
      ]}
      tag={l.on ? ["ok", "● On"] : ["inactive", "○ Off"]}
      entity={ent(l.id)}
      state={state}
      act={act}
    >
      <div className="harvest__controls">
        <Switch
          label={`Supply ${l.name}`}
          description={`Priority ${l.priority}. Loads are supplied in priority order, all or nothing.`}
          checked={l.on}
          onChange={(on) => {
            if (!act({ type: on ? "serve" : "shed", loadId: l.id })) announce(`${l.name} switched ${on ? "on" : "off"}.`);
          }}
        />
      </div>
    </Part>
  );
  const link = () => (
    <Part
      id="link"
      name="Spare link"
      level={3}
      given={[
        { label: "Capacity", value: `${state.link.capacityKw} kW` },
        { label: "Placed on", value: linked ? linked.name : "nothing" },
      ]}
      tag={linked ? ["ok", "● Placed"] : ["inactive", "○ Unused"]}
      entity={ent("link")}
      state={state}
      act={act}
    >
      <div className="harvest__controls">
        <SelectField
          id="link-line"
          label="Place the spare link on"
          hint={`It adds ${state.link.capacityKw} kW alongside one line, also a failed one.`}
          options={[{ value: "none", label: "Nothing" }, ...state.lines.map((l) => ({ value: l.id, label: l.name }))]}
          value={state.link.lineId ?? "none"}
          onChange={(lineId) => {
            if (!act({ type: "bridge", lineId })) announce(lineId === "none" ? "The spare link is not placed." : `The spare link is on ${state.lines.find((l) => l.id === lineId)?.name ?? lineId}.`);
          }}
        />
      </div>
    </Part>
  );
  const totals = (
    <div className="harvest__supply">
      <div className="harvest__readouts">
        {planning ? (
          <>
            <Readout label="Generators dispatched" value={dispatched} unit="kW" />
            <Readout label="Loads switched on" value={switchedOn} unit="kW" />
            <Readout label="Interval" value={hours} unit="hours" />
          </>
        ) : (
          <>
            <Readout label="Energy delivered" value={served} unit="kWh" size="lg" />
            <Readout label="Generated and not used" value={state.surplusKwh} unit="kWh" />
            <Readout label="Hours run" value={state.tick * state.hoursPerTick} unit={`of ${hours}`} />
          </>
        )}
      </div>
    </div>
  );
  return { state, lineOf, feedOf, line, generator, yard, load, link, totals };
}

function Plan(props: BoardProps) {
  const { state, lineOf, feedOf, line, generator, yard, load, link, totals } = pieces(props);
  return (
    <div className="harvest__plan" data-status={state.status}>
      {totals}
      <ul className="harvest__fields">
        {state.generators.map((g) => (
          <li key={g.id} className="harvest__field" data-part={g.id}>
            {generator(g)}
            {line(lineOf(g.id), 4)}
          </li>
        ))}
        {state.substations.map((x) => {
          const feed = feedOf(x.id);
          return (
            <li key={x.id} className="harvest__field" data-part={x.id}>
              {yard(x)}
              {feed && line(feed, 4)}
              {state.loads.filter((l) => l.at === x.id).map((l) => load(l, 4))}
            </li>
          );
        })}
        {state.link.capacityKw > 0 && (
          <li className="harvest__field" data-part="link">
            {link()}
          </li>
        )}
      </ul>
    </div>
  );
}

function Detail({ id, ...props }: BoardProps & { id: string }) {
  const { state, line, generator, yard, load, link, totals } = pieces(props);
  const [g, x, l, d] = [state.generators, state.substations, state.lines, state.loads].map((list) => (list as { id: string }[]).find((o) => o.id === id)) as [
    BlackoutState["generators"][number] | undefined, BlackoutState["substations"][number] | undefined, BlackoutLine | undefined, BlackoutState["loads"][number] | undefined,
  ];
  return (
    <div className="harvest__plan" data-status={state.status}>
      <div className="harvest__field" data-part={id} key={id}>
        {g ? generator(g) : x ? yard(x) : l ? line(l, 3) : d ? load(d, 3) : link()}
      </div>
      {totals}
    </div>
  );
}

const startOf = (scenario: Scenario) => moduleFor(scenario).init(scenario) as BlackoutState;
const nameIn = (scenario: Scenario, id: unknown) => {
  const s = startOf(scenario);
  return [...s.generators, ...s.lines, ...s.loads].find((x) => x.id === id)?.name ?? String(id);
};

export const foundryBoard: Board = {
  Scene: FoundryScene,
  Plan,
  Detail,
  run: "night",
  stepLabel: (state) => {
    const hours = (state as BlackoutState).hoursPerTick;
    return hours === 1 ? "Run one hour" : `Run ${hours} hours`;
  },
  actionWords(a, scenario) {
    if (a.type === "dispatch") return `${nameIn(scenario, a.generatorId)} dispatch set to ${String(a.kw)} kW`;
    if (a.type === "closeLine") return `${nameIn(scenario, a.lineId)} closed`;
    if (a.type === "openLine") return `${nameIn(scenario, a.lineId)} opened`;
    if (a.type === "serve") return `${nameIn(scenario, a.loadId)} switched on`;
    if (a.type === "shed") return `${nameIn(scenario, a.loadId)} switched off`;
    if (a.type === "bridge") return a.lineId === "none" ? "Spare link removed" : `Spare link placed on ${nameIn(scenario, a.lineId)}`;
    return null;
  },
  metricWords(key, scenario) {
    const part = /^(gen|load):(.+):(hours|kwh)$/.exec(key);
    if (part) {
      const n = nameIn(scenario, part[2]);
      if (part[1] === "gen") return part[3] === "hours" ? `${n} hours running` : `${n} energy made (kWh)`;
      return part[3] === "hours" ? `${n} hours with power` : `${n} energy received (kWh)`;
    }
    const known: Record<string, string> = {
      servedKwh: "Energy delivered (kWh)",
      generatedKwh: "Energy generated (kWh)",
      surplusKwh: "Generated and not used (kWh)",
      criticalHoursMissed: "Hours a critical load had no power",
      brokenPromiseHours: "Hours a switched-on load had no power",
      storeLeftKwh: "Energy left in stores (kWh)",
      servedKw: "Power delivered at the end (kW)",
      generatedKw: "Power generated at the end (kW)",
      surplusKw: "Power not used at the end (kW)",
      hoursElapsed: "Hours run",
    };
    return known[key] ?? null;
  },
};
