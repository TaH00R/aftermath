import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLACES } from "./citySite.js";
import { cityModels } from "./places.js";

const file = readFileSync(new URL("../../public/assets/models.glb", import.meta.url));
const packed = new Set((JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string }[] }).nodes.map((n) => n.name));

describe("city models", () => {
  it("places only models that are in the pack, near their own district", () => {
    for (const id of ["fields", "foundry", "exchange", "nexus", "station"] as const) {
      for (const shown of ["dormant", "damaged", "stabilizing", "restored"] as const) {
        for (const p of cityModels(id, shown)) {
          expect(packed, p.m).toContain(p.m);
          expect(Math.hypot(p.x - PLACES[id].x, p.z - PLACES[id].z)).toBeLessThan(PLACES[id].half + 6);
        }
      }
    }
  });
  it("leaves no ruin standing in a restored district", () => {
    for (const id of ["fields", "foundry", "exchange", "nexus"] as const) expect(cityModels(id, "restored").filter((p) => p.m === "ruin" || p.m === "scaffold")).toEqual([]);
  });
});
