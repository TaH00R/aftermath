import { describe, expect, it } from "vitest";
import { abstention, brier, calibration, countBy, expectedCalibrationError, logLoss, mean, median, stepsSummary, tally, topK, type Scored } from "../src/metrics.js";

// Five made-up cases over three explanations. Every expected number below is worked out by hand.
const rows: Scored[] = [
  { truth: "a", ranked: [{ id: "a", p: 0.7 }, { id: "b", p: 0.2 }, { id: "c", p: 0.1 }], abstain: false }, // named, right
  { truth: "b", ranked: [{ id: "a", p: 0.5 }, { id: "b", p: 0.3 }, { id: "c", p: 0.2 }], abstain: true }, // abstained, truth second
  { truth: "c", ranked: [{ id: "a", p: 0.6 }, { id: "b", p: 0.3 }, { id: "c", p: 0.1 }], abstain: false }, // named, wrong
  { truth: null, ranked: [{ id: "a", p: 0.4 }, { id: "b", p: 0.35 }, { id: "c", p: 0.25 }], abstain: true }, // ambiguous, abstained
  { truth: null, ranked: [{ id: "b", p: 0.8 }, { id: "a", p: 0.1 }, { id: "c", p: 0.1 }], abstain: false }, // ambiguous, named anyway
];

describe("small helpers", () => {
  it("tally, mean, median and countBy", () => {
    expect(tally(1, 4)).toEqual({ k: 1, n: 4, rate: 0.25 });
    expect(tally(0, 0).rate).toBeNull();
    expect(mean([1, 2, 6])).toBe(3);
    expect(mean([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(countBy(["a", "b", "a"], (x) => x)).toEqual({ a: 2, b: 1 });
  });
});

describe("leading explanation against the authored truth", () => {
  it("top-k counts only cases with an authored explanation and ignores abstention", () => {
    expect(topK(rows, 1)).toEqual({ k: 1, n: 3, rate: 1 / 3 });
    expect(topK(rows, 2)).toEqual({ k: 2, n: 3, rate: 2 / 3 });
    expect(topK(rows, 3)).toEqual({ k: 3, n: 3, rate: 1 });
    expect(topK(rows.slice(3), 1)).toEqual({ k: 0, n: 0, rate: null });
  });
});

describe("abstention", () => {
  it("splits abstaining when it should from abstaining when it should not", () => {
    const a = abstention(rows);
    expect(a.abstained).toEqual({ k: 2, n: 5, rate: 0.4 });
    expect(a.whenAmbiguous).toEqual({ k: 1, n: 2, rate: 0.5 }); // should abstain: did so once in two
    expect(a.whenKnown).toEqual({ k: 1, n: 3, rate: 1 / 3 }); // should not: did so once in three
    expect(a.namedRight).toEqual({ k: 1, n: 3, rate: 1 / 3 });
    expect(a.namedWrong).toEqual({ k: 1, n: 3, rate: 1 / 3 });
    expect(a.rightWhenNamed).toEqual({ k: 1, n: 2, rate: 0.5 });
  });
});

describe("probability scores", () => {
  it("Brier: (0.14 + 0.78 + 1.26) / 3", () => {
    // a: .3^2 + .2^2 + .1^2 = .14;  b: .5^2 + .7^2 + .2^2 = .78;  c: .6^2 + .3^2 + .9^2 = 1.26
    expect(brier(rows)).toBeCloseTo(2.18 / 3, 12);
    expect(brier([{ truth: "a", ranked: [{ id: "a", p: 1 }, { id: "b", p: 0 }], abstain: false }])).toBe(0);
    expect(brier([{ truth: "b", ranked: [{ id: "a", p: 1 }, { id: "b", p: 0 }], abstain: false }])).toBe(2);
    expect(brier(rows.slice(3))).toBeNull();
  });
  it("log loss: -(ln 0.7 + ln 0.3 + ln 0.1) / 3 = 1.2877442804", () => {
    expect(logLoss(rows)).toBeCloseTo(1.2877442804, 9);
    expect(logLoss([rows[0]!])).toBeCloseTo(0.3566749439, 9);
    // An explanation the posterior gives no probability to is floored at 1e-12: -ln(1e-12) = 27.6310211159.
    expect(logLoss([{ truth: "z", ranked: [{ id: "a", p: 1 }], abstain: false }])).toBeCloseTo(27.6310211159, 9);
  });
});

describe("calibration", () => {
  it("buckets by leading probability and reports confidence and accuracy", () => {
    // Known cases lead with .7 (right), .5 (wrong) and .6 (wrong): all three fall in [0.5, 0.75).
    const buckets = calibration(rows, [0, 0.5, 0.75, 1]);
    expect(buckets.map((b) => b.n)).toEqual([0, 3, 0]);
    expect(buckets[1]!.confidence).toBeCloseTo(0.6, 12);
    expect(buckets[1]!.accuracy).toBeCloseTo(1 / 3, 12);
    expect(buckets[0]).toMatchObject({ confidence: null, accuracy: null });
    expect(expectedCalibrationError(buckets)).toBeCloseTo(0.6 - 1 / 3, 12);
  });
  it("hides a bucket that has fewer cases than the minimum", () => {
    const buckets = calibration(rows, [0, 0.5, 0.75, 1], 4);
    expect(buckets[1]).toMatchObject({ n: 3, confidence: null, accuracy: null });
    expect(expectedCalibrationError(buckets)).toBeNull();
  });
  it("puts a lower edge in its bucket and a probability of exactly 1 in the last one", () => {
    const sure: Scored = { truth: "a", ranked: [{ id: "a", p: 1 }], abstain: false };
    const half: Scored = { truth: "a", ranked: [{ id: "b", p: 0.5 }, { id: "a", p: 0.5 }], abstain: true };
    const buckets = calibration([sure, half], [0, 0.5, 1]);
    expect(buckets.map((b) => b.n)).toEqual([0, 2]);
    expect(buckets[1]).toMatchObject({ confidence: 0.75, accuracy: 0.5 });
  });
  it("expected calibration error weights buckets by size: (3 * 0.2667 + 1 * 0) / 4 = 0.2", () => {
    const buckets = [
      { lo: 0.5, hi: 0.75, n: 3, confidence: 0.6, accuracy: 1 / 3 },
      { lo: 0.75, hi: 1, n: 1, confidence: 1, accuracy: 1 },
    ];
    expect(expectedCalibrationError(buckets)).toBeCloseTo(0.2, 12);
  });
});

describe("steps until a recommendation addresses the target", () => {
  it("summarises reached and never reached", () => {
    expect(stepsSummary([1, 1, 2, null, 6])).toEqual({ n: 5, atFirst: 2, reached: 4, never: 1, median: 1.5, mean: 2.5, max: 6 });
    expect(stepsSummary([])).toEqual({ n: 0, atFirst: 0, reached: 0, never: 0, median: null, mean: null, max: null });
    expect(stepsSummary([null])).toMatchObject({ n: 1, reached: 0, never: 1, median: null });
  });
});
