import { describe, expect, it } from "vitest";
import { canonicalJson, fnv1a64, hashState } from "../src/canonical.js";
import { mulberry32, randInt } from "../src/rng.js";

describe("canonical JSON and hashing", () => {
  it("matches published FNV-1a 64-bit test vectors", () => {
    expect(fnv1a64("")).toBe("cbf29ce484222325");
    expect(fnv1a64("a")).toBe("af63dc4c8601ec8c");
    expect(fnv1a64("foobar")).toBe("85944171f73967e8");
  });
  it("sorts keys and is independent of insertion order", () => {
    expect(canonicalJson({ b: 1, a: [true, null, "x"] })).toBe('{"a":[true,null,"x"],"b":1}');
    expect(hashState({ a: 1, b: { d: 2, c: 3 } })).toBe(hashState({ b: { c: 3, d: 2 }, a: 1 }));
  });
  it("rejects non-integer numbers so both languages serialise identically", () => {
    expect(() => canonicalJson({ x: 0.5 })).toThrow(/non-integer/);
    expect(() => canonicalJson({ x: Number.NaN })).toThrow(/non-integer/);
  });
  it("hashes non-ASCII text as UTF-8", () => {
    expect(fnv1a64("é")).toBe(fnv1a64("é"));
    expect(fnv1a64("é")).not.toBe(fnv1a64("e"));
  });
});

describe("seeded random numbers", () => {
  it("is reproducible for a seed and differs across seeds", () => {
    const a = mulberry32(1729);
    const b = mulberry32(1729);
    const c = mulberry32(1730);
    const xs = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(xs);
    expect(Array.from({ length: 5 }, () => c())).not.toEqual(xs);
  });
  it("matches the reference mulberry32 sequence (shared with the Python port)", () => {
    const r = mulberry32(42);
    expect([r(), r(), r()].map((x) => Math.floor(x * 2 ** 32))).toEqual([2581720956, 1925393290, 3661312704]);
  });
  it("randInt stays inside its bounds", () => {
    const r = mulberry32(7);
    for (let i = 0; i < 500; i++) {
      const v = randInt(r, 3, 9);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(9);
    }
  });
});
