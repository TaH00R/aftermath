import { describe, expect, it } from "vitest";
import { buildPlace, PLACES, pointsOf, type PlaceId } from "./citySite.js";
import { describeScene, type District, type Shown } from "./worldModel.js";

const ids = Object.keys(PLACES) as PlaceId[];
const size = (id: PlaceId, shown: Shown) => {
  const b = buildPlace(id, shown);
  return [b.solid, b.glow, b.water].map((g) => g?.getAttribute("position").count ?? 0);
};

describe("the city", () => {
  it("keeps its places apart", () => {
    for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) expect(Math.max(Math.abs(PLACES[a].x - PLACES[b].x), Math.abs(PLACES[a].z - PLACES[b].z)), `${a} and ${b}`).toBeGreaterThan(PLACES[a].half + PLACES[b].half);
  });
  it.each(["fields", "foundry", "exchange"] as const)("%s looks different in each state, and lights nothing while damaged", (id) => {
    const [damaged, stabilizing, restored] = (["damaged", "stabilizing", "restored"] as const).map((s) => size(id, s));
    expect(damaged![1]).toBe(0);
    expect(stabilizing![1]).toBeGreaterThan(0);
    expect(restored![1]).toBeGreaterThan(stabilizing![1]!);
    expect(new Set([damaged, stabilizing, restored].map((x) => x![0])).size).toBe(3);
  });
  it("frames one place, or all of them", () => {
    expect(pointsOf(["station"])).toHaveLength(5);
    expect(pointsOf([])).toHaveLength(5 * ids.length);
  });
  it("says the state of every district, and calls one without a crisis dormant", () => {
    const d = (id: District["id"], available: boolean, recovery: District["recovery"]): District => ({ id, label: id, available, recovery });
    const words = describeScene([d("fields", true, "restored"), d("foundry", true, "damaged"), d("nexus", false, "damaged")], null);
    expect(words).toMatch(/fields \([^)]*\) is restored/);
    expect(words).toMatch(/foundry \([^)]*\) is damaged/);
    expect(words).toMatch(/nexus \([^)]*\) is dormant/);
  });
});
