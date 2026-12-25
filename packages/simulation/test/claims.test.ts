import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyObservation, causesFor, claimObservation, claimOutcome, diagnose, flowsOf, judgeClaim, learnerFromLog, objectsOf, replay, moduleFor, runObservations, type BaseState, type Measured } from "../src/index.js";
import { loadCauses, loadContent } from "../src/content/node-loader.js";

const dir = resolve(import.meta.dirname, "../../../content");
const content = loadContent(dir).bundle;
const harvest = content.scenarios.find((s) => s.id === "harvest")!;
const fields = causesFor(loadCauses(dir, content).causes, harvest, "field");
const plan = (water: number[], compost: number[], run = false): BaseState =>
  replay(moduleFor(harvest), harvest, [
    ...["A", "B", "C"].flatMap((fieldId, i) => [{ type: "allocate", fieldId, liters: water[i] }, { type: "compost", fieldId, units: compost[i] }]),
    ...(run ? [{ type: "run" }] : []),
  ]).state;
const read = (state: BaseState, objectId: string, ...labels: string[]): Measured[] =>
  objectsOf(harvest, state).find((o) => o.id === objectId)!.facts.filter((f) => labels.includes(f.label)).map((f) => ({ objectId, ...f }));
const EQUAL = plan([333, 333, 334], [5, 5, 5]);

describe("judging a claim by its readings", () => {
  const judge = (cause: string, id: string, cited: Measured[]) => judgeClaim(fields, `harvest.${cause}`, id, cited);
  it("a claim without readings is a guess", () => expect(judge("water-short", "C", []).support).toBe("guess"));
  it("says which reading is missing", () => expect(judge("water-short", "C", read(EQUAL, "C", "Water allocated"))).toMatchObject({ support: "incomplete", missing: ["Water demand"] }));
  it("supported: C gets 334 L of 500 L, and nutrients are named as untested", () => {
    const j = judge("water-short", "C", read(EQUAL, "C", "Water allocated", "Water demand"));
    expect(j).toMatchObject({ support: "supported", finding: "Water allocated is 334 L and Water demand is 500 L, so the first is smaller." });
    expect(j.open.map((c) => c.id)).toContain("harvest.nutrients-short");
  });
  it("unsupported: A gets more than it needs", () => expect(judge("water-short", "A", read(EQUAL, "A", "Water allocated", "Water demand")).support).toBe("unsupported"));
  it("ambiguous: B is short of water and of nutrients, and the readings cannot decide", () => {
    const state = plan([200, 200, 500], [0, 5, 0]);
    const j = judge("water-short", "B", read(state, "B", "Water allocated", "Water demand", "Nutrients"));
    expect(j.support).toBe("ambiguous");
    expect(j.rivals.map((c) => c.id)).toEqual(["harvest.nutrients-short"]);
  });
  it("a smallest share needs another object to compare with, and an equal share is not smaller", () => {
    expect(judge("smaller-share", "A", read(EQUAL, "A", "Water allocated")).support).toBe("incomplete");
    expect(judge("smaller-share", "A", [...read(EQUAL, "A", "Water allocated"), ...read(EQUAL, "B", "Water allocated")]).support).toBe("unsupported");
  });
  it("uses only what was cited: an old reading gives the old answer", () => {
    const old = read(plan([200, 300, 100], [0, 0, 0]), "C", "Water allocated", "Water demand");
    expect(judge("water-short", "C", old).finding).toContain("100 L");
  });
});

describe("claims as evidence", () => {
  it("several claims count as the weakest, and none is not evidence", () => {
    expect(claimOutcome(["supported", "ambiguous"])).toBe("ambiguous");
    expect(claimOutcome(["supported", "incomplete", "unsupported"])).toBe("guess");
    expect(claimOutcome([])).toBeNull();
    expect(claimObservation(content, harvest, [], "x", { seq: 1 })).toBeNull();
  });
  it("moves the barrier hypotheses and never mastery", () => {
    const o = claimObservation(content, harvest, ["supported"], "harvest#1", { seq: 1 })!;
    const s = applyObservation(content, learnerFromLog(content, []), o);
    expect(s.mastery).toEqual({});
    expect(s.hypotheses.harvest!.evidence).toHaveLength(1);
  });
  it("Archive still abstains on an ambiguous season when the claim is ambiguous too", () => {
    const state = replay(moduleFor(harvest), harvest, [
      { type: "allocate", fieldId: "A", liters: 100 }, { type: "allocate", fieldId: "B", liters: 500 }, { type: "allocate", fieldId: "C", liters: 400 },
      { type: "predict", metric: "totalYield", value: 2000 }, { type: "run" },
    ]).state;
    const log = runObservations(content, harvest, state, "harvest#1", { seq: 1 });
    const claim = claimObservation(content, harvest, ["ambiguous"], "harvest#1", { seq: 50 })!;
    for (const l of [log, [...log, claim]]) {
      const h = learnerFromLog(content, l).hypotheses.harvest!;
      expect(diagnose(harvest.diagnostics, "harvest", h.posterior, h.evidence.length).abstain).toBe(true);
    }
  });
});

describe("Basin", () => {
  const water = (readings: Measured[], state = EQUAL) => flowsOf(harvest, state, readings).filter((f) => f.what === "Water").map((f) => [f.known, f.amount]);
  it("knows nothing before anything is read", () => expect(flowsOf(harvest, EQUAL, []).every((f) => f.known === "uncertain" && f.amount === null)).toBe(true));
  it("works out the third flow from the total and the other two", () => {
    const r = [...read(EQUAL, "reservoir", "Allocated"), ...read(EQUAL, "A", "Water allocated"), ...read(EQUAL, "B", "Water allocated")];
    expect(water(r)).toEqual([["observed", "333 L"], ["observed", "333 L"], ["inferred", "334 L"]]);
  });
  it("forgets a reading that the plan has overtaken", () => expect(water(read(EQUAL, "A", "Water allocated"), plan([100, 0, 0], [0, 0, 0]))[0]).toEqual(["uncertain", null]));
  it("shows the harvest only once it was read after growing", () => {
    const done = plan([200, 300, 500], [0, 15, 0], true);
    expect(flowsOf(harvest, done, read(done, "A", "Harvest")).find((f) => f.id === "harvest/A")).toMatchObject({ known: "observed", amount: "400 kg" });
  });
});

describe("claims along the Foundry network", () => {
  const night = content.scenarios.find((s) => s.id === "blackout")!;
  const loads = causesFor(loadCauses(dir, content).causes, night, "load");
  const planned = (...actions: unknown[]): BaseState => replay(moduleFor(night), night, actions).state;
  const facts = (state: BaseState, id: string, ...labels: string[]): Measured[] => objectsOf(night, state).find((o) => o.id === id)!.facts.filter((f) => labels.includes(f.label)).map((f) => ({ objectId: id, ...f }));
  const judge = (cause: string, id: string, cited: Measured[]) => judgeClaim(loads, `blackout.${cause}`, id, cited, night);
  const start = planned();

  it("a failed line on the way supports a cut; the diesel line, which is only one of two sources, does not", () => {
    expect(judge("cut-off", "clinic", facts(start, "L2", "Condition"))).toMatchObject({ support: "supported", finding: "North to Mill line is on the way to Clinic, and its Condition is failed." });
    expect(judge("cut-off", "clinic", facts(start, "L4", "Switch")).support).toBe("incomplete");
    expect(judge("cut-off", "workshop", facts(start, "L2", "Condition")).support).toBe("unsupported");
  });
  it("a bridged line is not a cut", () => expect(judge("cut-off", "pump", facts(planned({ type: "bridge", lineId: "L2" }), "L2", "Condition", "Switch")).support).toBe("unsupported"));
  it("a line is too small only when the loads beyond it ask for more than it takes", () => {
    const both = [...facts(start, "L3", "Built for"), ...facts(start, "clinic", "Demand"), ...facts(start, "homes", "Demand")];
    expect(judge("narrow-line", "homes", both)).toMatchObject({ support: "supported", finding: "Mill to South line can take 40 kW, and the loads you read beyond it ask for 45 kW." });
    expect(judge("narrow-line", "homes", both.slice(0, 2)).missing).toContain("Demand of Homes");
  });
  it("a store runs out when rate times hours is more than it holds", () => {
    const at = (kw: number) => judge("store-empty", "clinic", [...facts(planned({ type: "dispatch", generatorId: "G2", kw }), "G2", "Store", "Dispatch"), ...facts(start, "G1", "Store")]).support;
    expect(at(40)).toBe("supported");
    expect(at(20)).toBe("unsupported");
  });
  it("ambiguous: the readings show both a cut line and too little generation", () => {
    const cited = [...facts(start, "L2", "Condition"), ...["G1", "G2"].flatMap((g) => facts(start, g, "Dispatch")), ...["clinic", "pump", "homes", "workshop"].flatMap((l) => facts(start, l, "Demand"))];
    expect(judge("short-supply", "clinic", cited)).toMatchObject({ support: "ambiguous", rivals: [{ id: "blackout.cut-off" }] });
  });
  it("Basin works out a line from the loads it feeds, and nothing before the run", () => {
    expect(flowsOf(night, start, facts(start, "L3", "Built for")).every((f) => f.known === "uncertain")).toBe(true);
    const done = planned({ type: "bridge", lineId: "L2" }, { type: "shed", loadId: "homes" }, { type: "run" });
    const flows = flowsOf(night, done, [...facts(done, "clinic", "Power"), ...facts(done, "homes", "Power")]);
    expect(flows.find((f) => f.id === "power/L3")).toMatchObject({ known: "inferred", amount: "15 kW" });
    expect(flows.find((f) => f.id === "power/clinic")).toMatchObject({ known: "observed", amount: "15 kW" });
    expect(flows.find((f) => f.id === "power/L2")!.known).toBe("uncertain");
  });
});

describe("claims about goods in Exchange", () => {
  const shop = content.scenarios.find((s) => s.id === "exchange")!;
  const goods = causesFor(loadCauses(dir, content).causes, shop, "good");
  const planned = (...actions: unknown[]): BaseState => replay(moduleFor(shop), shop, actions).state;
  const facts = (state: BaseState, id: string, ...labels: string[]): Measured[] => objectsOf(shop, state).find((o) => o.id === id)!.facts.filter((f) => labels.includes(f.label)).map((f) => ({ objectId: id, ...f }));
  const judge = (cause: string, id: string, cited: Measured[]) => judgeClaim(goods, `exchange.${cause}`, id, cited, shop);
  const start = planned();

  it("too few: the order against what buyers want on the days it is there", () => {
    const with_ = (units: number) => judge("too-few", "bread", facts(planned({ type: "produce", goodId: "bread", units }), "bread", "Order", "Wanted each day"));
    // 15 a day for the two opening days and 10 a day for four more: 70.
    expect(with_(60)).toMatchObject({ support: "supported", finding: "From day 1 there are 60 loaves to sell, and at the demand you read buyers want 70 by day 6." });
    expect(with_(70).support).toBe("unsupported");
  });
  it("late: only when buyers come before the first delivery and the stock does not cover them", () => {
    expect(judge("late", "blankets", facts(start, "blankets", "On the shelf from", "Wanted each day")).support).toBe("supported");
    expect(judge("late", "bread", facts(start, "bread", "On the shelf from", "Wanted each day")).support).toBe("unsupported");
  });
  it("no gain: below cost at the opening price, or the least gain for a credit among the goods that were read", () => {
    expect(judge("no-gain", "blankets", facts(start, "blankets", "Opening price", "Cost to make"))).toMatchObject({ support: "supported", finding: "Opening price is 80 credits, and one blanket costs 90 to make, so each sale loses money." });
    const list = (id: string) => facts(start, id, "List price", "Cost to make");
    expect(judge("no-gain", "blankets", list("blankets")).missing).toEqual(["List price and Cost to make of another good"]);
    expect(judge("no-gain", "blankets", [...list("blankets"), ...list("bread")]).support).toBe("supported");
    expect(judge("no-gain", "bread", [...list("bread"), ...list("blankets")]).support).toBe("unsupported");
  });
  it("price too high cannot be checked before the market opens, and says so without working out the price", () => {
    const j = judge("price-high", "bread", facts(planned({ type: "reprice", percent: 50 }), "bread", "List price"));
    expect(j).toMatchObject({ support: "incomplete", finding: null, missing: ["Price after the opening, which can be read once the market has opened"] });
    const run = planned({ type: "reprice", percent: 50 }, { type: "run" });
    expect(judge("price-high", "bread", facts(run, "bread", "List price", "Price after the opening")).support).toBe("supported");
  });
  it("Basin adds up the sales into takings, and knows no sale before the market opens", () => {
    expect(flowsOf(shop, start, facts(start, "bread", "Order")).filter((f) => f.known !== "uncertain").map((f) => f.id)).toEqual(["cost/bread"]);
    const done = planned({ type: "produce", goodId: "bread", units: 60 }, { type: "run" });
    const flow = flowsOf(shop, done, ["bread", "candles", "blankets"].flatMap((id) => facts(done, id, "Sold"))).find((f) => f.id === "takings")!;
    expect(flow).toMatchObject({ known: "inferred", amount: `${done.kind === "exchange" ? (done as unknown as { goods: { revenue: number }[] }).goods.reduce((a, g) => a + g.revenue, 0) : 0} credits` });
  });
});
