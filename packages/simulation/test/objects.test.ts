import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadCauses } from "../src/content/node-loader.js";
import { transition } from "../src/engine.js";
import { causesFor, objectsOf, validateCauses } from "../src/objects.js";
import { moduleFor } from "../src/registry.js";
import { content } from "./helpers.js";

const { causes, errors } = loadCauses(resolve(import.meta.dirname, "../../../content"), content);

/** The parameters that aim each command at one object. */
const AIM: Record<string, (id: string) => object> = {
  allocate: (fieldId) => ({ fieldId, liters: 1 }),
  compost: (fieldId) => ({ fieldId, units: 1 }),
  dispatch: (generatorId) => ({ generatorId, kw: 1 }),
  openLine: (lineId) => ({ lineId }),
  closeLine: (lineId) => ({ lineId }),
  bridge: (lineId) => ({ lineId }),
  serve: (loadId) => ({ loadId }),
  shed: (loadId) => ({ loadId }),
  produce: (goodId) => ({ goodId, units: 1 }),
  reprice: () => ({ percent: 5 }),
};

describe("the objects of a crisis", () => {
  for (const s of content.scenarios) {
    it(`${s.id}: every command offered for an object is one the engine accepts for it`, () => {
      const mod = moduleFor(s);
      const start = mod.init(s);
      const objects = objectsOf(s, start);
      expect(new Set(objects.map((o) => o.id)).size).toBe(objects.length);
      for (const o of objects) {
        expect(o.label && o.summary && o.facts.length, o.id).toBeTruthy();
        for (const type of o.actions) expect(transition(mod, s, start, { type, ...AIM[type]!(o.id) }).ok, `${type} on ${o.id}`).toBe(true);
      }
      expect(objects.flatMap((o) => o.actions).length).toBeGreaterThan(1);
      const done = transition(mod, s, start, { type: "run" }).state;
      expect(objectsOf(s, done).flatMap((o) => o.actions)).toEqual([]);
    });
  }
});

describe("the causes a learner can claim", () => {
  it("are valid, and give at least two competing causes wherever one can be claimed", () => {
    expect(errors).toEqual([]);
    for (const s of content.scenarios) {
      const kinds = [...new Set(objectsOf(s, moduleFor(s).init(s)).map((o) => o.kind))];
      const counts = kinds.map((k) => causesFor(causes, s, k).length).filter((n) => n > 0);
      expect(counts.length, s.id).toBeGreaterThan(0);
      expect(Math.min(...counts), s.id).toBeGreaterThan(1);
    }
  });

  it("are refused when they name something the crisis does not have", () => {
    const [first] = causes.filter((c) => c.kind === "harvest");
    const check = (patch: object) => validateCauses([...causes, { ...first!, id: "harvest.new", ...patch }], content.scenarios).join();
    expect(check({ id: first!.id })).toMatch(/duplicate id/);
    expect(check({ objectKind: "tractor" })).toMatch(/no object of kind tractor/);
    expect(check({ readings: [{ objectKind: "field", label: "Mood" }] })).toMatch(/no measurement "Mood"/);
    expect(validateCauses([], content.scenarios).join()).toMatch(/no causes are authored/);
  });
});
