// What the Foundry scene draws, as plain numbers, and the same thing in words. No three.js here.
// While planning it holds the givens and the learner's switches only: no power, no light, no energy.
import type { Scenario } from "@aftermath/contracts";
import { usableKw, type BlackoutState } from "@aftermath/simulation";

export interface GridView {
  generators: { id: string; capacity: number; dispatch: number; output: number; /** What is left in the store as a share of what it held; null without a limit. */ store: number | null }[];
  /** lit: power is there. False for every one while planning. */
  yards: { id: string; lit: boolean }[];
  lines: { id: string; capacity: number; closed: boolean; failed: boolean; /** The spare link lies beside it. */ linked: boolean; /** Power in the line's own duct, and in the spare link's. */ own: number; link: number }[];
  loads: { id: string; on: boolean; lit: boolean }[];
  /** The energy meter: one cell for every `unit` kWh delivered so far, and the cell where the goal is met. */
  meter: { unit: number; cells: number; slots: number; goal: number | null };
}

const goalOf = (scenario: Scenario): number | null => scenario.objectives.find((o) => o.metric === "servedKwh")?.value ?? null;

export function gridView(scenario: Scenario, s: BlackoutState): GridView {
  const ran = s.status !== "planning";
  const most = s.loads.reduce((a, l) => a + l.demandKw, 0) * s.maxTicks * s.hoursPerTick;
  const unit = [10, 20, 50, 100, 200, 500].find((u) => most / u <= 20) ?? Math.ceil(most / 20);
  const goal = goalOf(scenario);
  return {
    generators: s.generators.map((g) => ({ id: g.id, capacity: g.capacityKw, dispatch: g.dispatchKw, output: ran ? g.outputKw : 0, store: g.storeKwh === null ? null : (g.storeLeftKwh ?? 0) / Math.max(1, g.storeKwh) })),
    yards: s.substations.map((x) => ({ id: x.id, lit: ran && x.live })),
    lines: s.lines.map((l) => {
      const flow = ran ? l.flowKw : 0;
      const own = Math.min(flow, l.failed || !l.closed ? 0 : l.capacityKw);
      return { id: l.id, capacity: l.capacityKw, closed: l.closed, failed: l.failed, linked: s.link.lineId === l.id, own, link: flow - own };
    }),
    loads: s.loads.map((l) => ({ id: l.id, on: l.on, lit: ran && l.servedKw > 0 })),
    meter: { unit, cells: s.loads.reduce((a, l) => a + l.energyKwh, 0) / unit, slots: Math.ceil(most / unit), goal: goal === null ? null : goal / unit },
  };
}

export function describeGrid(scenario: Scenario, s: BlackoutState): string {
  const name = (id: string): string => [...s.generators, ...s.substations].find((x) => x.id === id)?.name ?? id;
  const ran = s.status !== "planning";
  const hours = s.tick * s.hoursPerTick;
  const { unit } = gridView(scenario, s).meter;
  const goal = goalOf(scenario);
  const lines = [
    `${scenario.title}, ${!ran ? "before the night runs" : s.status === "complete" ? "after the night" : `after ${hours} of ${s.maxTicks * s.hoursPerTick} hours`}.`,
    `${s.substations.length} yards stand in a row, joined by ducts on the ground. Each duct is as wide as the power its line is built for${ran ? ", and the lit band in it is as wide as the power it carries" : ""}.`,
  ];
  for (const g of s.generators)
    lines.push(`${g.name}: dispatched at ${g.dispatchKw} of ${g.capacityKw} kW${ran ? `, gives ${g.outputKw} kW` : ""}${g.storeKwh === null ? "" : `; its store holds ${g.storeLeftKwh ?? 0} of ${g.storeKwh} kWh`}.`);
  for (const l of s.lines) {
    const link = s.link.lineId === l.id;
    lines.push(`${l.name}, ${name(l.from)} to ${name(l.to)}: built for ${l.capacityKw} kW, ${l.closed ? "closed" : "open"}${l.failed ? ", its duct is broken" : ""}${link ? `, with the spare link of ${s.link.capacityKw} kW beside it` : ""}${ran ? `, carries ${l.flowKw} of a possible ${usableKw(s, l)} kW` : ""}.`);
  }
  for (const l of s.loads) lines.push(`${l.name} at ${name(l.at)}: asks for ${l.demandKw} kW, switched ${l.on ? "on, its flag is up" : "off, its flag is down"}${ran ? `, ${l.servedKw > 0 ? "lit" : "dark"}` : ""}.`);
  if (ran) lines.push(...s.substations.map((x) => `${x.name} is ${x.live ? "live" : "dark"}.`));
  const energy = s.loads.reduce((a, l) => a + l.energyKwh, 0);
  lines.push(`On a rack in front one cell stands for every ${unit} kWh delivered: ${ran ? `${energy} kWh so far` : "it is empty"}${goal === null ? "" : `, and a post marks the goal of ${goal} kWh`}.`);
  if (!ran) lines.push("Nothing has run yet, so no building is lit.");
  lines.push("Rocks, ruins and dead trees around the yards are scenery.");
  return lines.join(" ");
}
