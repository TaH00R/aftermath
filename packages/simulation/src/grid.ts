// The network of a Blackout crisis as a learner can read it off the briefing: what feeds what. It holds no state, so
// judging a claim with it uses the cited readings and the given network, and nothing the season has decided.
import type { CauseTest, Scenario } from "@aftermath/contracts";
import { initBlackout, type BlackoutLine, type BlackoutState } from "./blackout.js";
import { numbers, type CheckResult, type Flow, type Measured } from "./claims.js";

type GridTest = Extract<CauseTest["type"], "cut-off" | "narrow-line" | "store-empty" | "short-supply">;

interface Grid {
  s: BlackoutState;
  name(id: string): string;
  /** Lines between yards on the way to a yard, nearest first. */
  way(yardId: string): BlackoutLine[];
  /** Loads that a line feeds, at its end and beyond. */
  beyond(line: BlackoutLine): string[];
}
function gridOf(scenario: Scenario): Grid {
  const s = initBlackout(scenario);
  const yard = (id: string): boolean => s.substations.some((x) => x.id === id);
  const way = (yardId: string): BlackoutLine[] => {
    const feed = s.lines.find((l) => l.to === yardId && yard(l.from));
    return feed ? [feed, ...way(feed.from)] : [];
  };
  return {
    s,
    way,
    name: (id) => [...s.generators, ...s.substations, ...s.lines, ...s.loads].find((x) => x.id === id)?.name ?? id,
    beyond: (line) => s.loads.filter((l) => l.at === line.to || way(l.at).some((w) => w.id === line.id)).map((l) => l.id),
  };
}

const list = (xs: readonly string[]): string => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Try a cause that runs through the network against the cited readings. `holds` is null when they cannot say. */
export function checkGrid(test: GridTest, loadId: string, cited: readonly Measured[], scenario: Scenario): CheckResult {
  const { s, name, way, beyond } = gridOf(scenario);
  const load = s.loads.find((l) => l.id === loadId);
  if (!load) return { holds: null, finding: null, missing: [] };
  const read = (id: string, ...labels: string[]): string | undefined => [...cited].reverse().find((r) => r.objectId === id && labels.includes(r.label))?.value;
  const kw = (id: string, ...labels: string[]): number | undefined => {
    const v = read(id, ...labels);
    return v === undefined ? undefined : numbers(v)[0];
  };
  const lines = way(load.at);
  const top = lines[lines.length - 1]?.from ?? load.at;
  const yards = [load.at, ...lines.map((l) => l.from)];
  const sources = s.generators.filter((g) => s.lines.some((l) => l.from === g.id && yards.includes(l.to)));
  /** Demand of these loads as cited, without any that were read as switched off, and the ones still unread. */
  const demand = (ids: readonly string[]) => {
    const on = ids.filter((id) => read(id, "Switch") !== "off");
    return { kw: on.reduce((a, id) => a + (kw(id, "Demand") ?? 0), 0), unread: on.filter((id) => kw(id, "Demand") === undefined) };
  };

  if (test === "cut-off") {
    const cut = (l: BlackoutLine): string | null => (read(l.id, "Condition") === "failed" ? `${l.name} is on the way to ${load.name}, and its Condition is failed` : read(l.id, "Switch") === "open" ? `${l.name} is on the way to ${load.name}, and its Switch is open` : null);
    // One generator's line may be open without harm, as long as another one feeds the same yards.
    const feeders = s.lines.filter((l) => sources.some((g) => g.id === l.from));
    const found = lines.map(cut).find((x) => x !== null) ?? (feeders.length > 0 && feeders.every((l) => cut(l)) ? `Every line from a generator to ${name(top)} is failed or open` : null);
    if (found) return { holds: true, finding: `${found}.`, missing: [] };
    const unread = lines.filter((l) => read(l.id, "Condition") === undefined || read(l.id, "Switch") === undefined);
    if (unread.length) return { holds: null, finding: null, missing: ["Condition and Switch of the lines on the way to it"] };
    return lines.length
      ? { holds: false, finding: `The ${lines.length === 1 ? "line" : "lines"} on the way to it, ${list(lines.map((l) => l.name))}, can carry power.`, missing: [] }
      : { holds: false, finding: `No line between yards stands between the generators' yard and ${load.name}.`, missing: [] };
  }

  if (test === "narrow-line") {
    if (lines.length === 0) return { holds: false, finding: `No line between yards stands between the generators' yard and ${load.name}.`, missing: [] };
    let open: string[] = [];
    for (const l of lines) {
      const size = kw(l.id, "Can carry", "Built for");
      const need = demand(beyond(l));
      if (size !== undefined && need.kw > size) return { holds: true, finding: `${l.name} can take ${size} kW, and the loads you read beyond it ask for ${need.kw} kW.`, missing: [] };
      if (size === undefined) open.push(`the size of ${l.name}`);
      open.push(...need.unread.map((id) => `Demand of ${name(id)}`));
    }
    open = [...new Set(open)];
    return open.length ? { holds: null, finding: null, missing: open } : { holds: false, finding: "Every line on the way to it is large enough for the loads beyond it.", missing: [] };
  }

  const hours = s.maxTicks * s.hoursPerTick;
  if (test === "store-empty") {
    const open: string[] = [];
    for (const g of sources) {
      const store = read(g.id, "Store");
      const rate = kw(g.id, "Dispatch");
      const holds = store === undefined ? undefined : store === "no limit" ? Infinity : numbers(store).at(-1)!;
      if (holds !== undefined && rate !== undefined && rate * hours > holds) return { holds: true, finding: `${g.name} at ${rate} kW for ${hours} hours needs ${rate * hours} kWh, and its store holds ${holds} kWh.`, missing: [] };
      if (holds === undefined) open.push(`Store of ${g.name}`);
      if (rate === undefined && holds !== Infinity) open.push(`Dispatch of ${g.name}`);
    }
    return open.length ? { holds: null, finding: null, missing: open } : { holds: false, finding: `No store that feeds it is used up within ${hours} hours at the dispatch you read.`, missing: [] };
  }

  const rates = sources.map((g) => ({ g, rate: kw(g.id, "Dispatch") }));
  const need = demand(s.loads.map((l) => l.id));
  const unread = rates.filter((r) => r.rate === undefined).map((r) => `Dispatch of ${r.g.name}`);
  const made = rates.reduce((a, r) => a + (r.rate ?? 0), 0);
  if (unread.length === 0 && need.kw > made) return { holds: true, finding: `The generators are dispatched at ${made} kW in total, and the loads you read ask for ${need.kw} kW.`, missing: [] };
  const missing = [...unread, ...need.unread.map((id) => `Demand of ${name(id)}`)];
  return missing.length ? { holds: null, finding: null, missing } : { holds: false, finding: `The generators are dispatched at ${made} kW in total, and the loads that are on ask for ${need.kw} kW.`, missing: [] };
}

/** Power along every line and into every load, as far as the readings give it. */
export function gridFlows(scenario: Scenario, planning: boolean, known: (objectId: string, label: string) => string | null): Flow[] {
  const { s, name, beyond } = gridOf(scenario);
  const make = (id: string, from: string, to: string, own: string | null, worked: string | null, how: string): Flow => ({
    id, what: "Power", from, to,
    known: own !== null ? "observed" : worked !== null ? "inferred" : "uncertain",
    amount: own ?? worked,
    basis: own !== null ? `Read at ${name(how)}.` : worked !== null ? "" : planning ? "Nothing has run yet." : `Read ${name(how)} to know.`,
  });
  return [
    ...s.lines.map((l): Flow => {
      const own = known(l.id, "Carries");
      const source = s.generators.find((g) => g.id === l.from);
      const ends = beyond(l).map((id) => known(id, "Power"));
      const worked = source ? known(source.id, "Output") : ends.every((v) => v !== null) ? `${ends.reduce((a, v) => a + numbers(v!)[0]!, 0)} kW` : null;
      const f = make(`power/${l.id}`, l.from, l.to, own, worked, l.id);
      return f.known === "inferred" ? { ...f, basis: source ? `Worked out: all that ${source.name} gives goes through ${l.name}.` : `Worked out: the power that reaches ${list(beyond(l).map(name))} came through ${l.name}.` } : f;
    }),
    ...s.loads.map((l): Flow => make(`power/${l.id}`, l.at, l.id, known(l.id, "Power"), null, l.id)),
  ];
}
