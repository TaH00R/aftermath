import { describe, expect, it } from "vitest";
import { BEATS, beatAt, FALLS, LENGTH } from "./fallStory.js";

describe("the intro", () => {
  it("gives every caption time to be read, at 15 characters a second or slower", () => {
    BEATS.forEach((b, i) => expect((BEATS[i + 1]?.from ?? LENGTH) - b.from).toBeGreaterThanOrEqual(b.words.length / 15));
  });
  it("shows each still inside its own part, after that part's district has gone down", () => {
    BEATS.forEach((b, i) => expect(beatAt(b.still)).toBe(i));
    for (const at of Object.values(FALLS)) expect(BEATS[beatAt(at)]!.still).toBeGreaterThan(at + 2.2);
  });
  it("lets the districts fall in the order the captions tell: water, power, market, city", () => {
    expect([FALLS.fields, FALLS.foundry, FALLS.exchange, FALLS.nexus].map(beatAt)).toEqual([1, 2, 3, 4]);
  });
});
