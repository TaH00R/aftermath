import type { BktParams } from "@aftermath/contracts";

/**
 * Bayesian knowledge tracing (Corbett & Anderson, 1995).
 * Parameters are authored per concept, not fitted; see docs/intelligence.md.
 */

const EPS = 1e-9;
export const P_MIN = 0.001;
export const P_MAX = 0.999;
/** Assisted correct answers are weaker evidence: guess rises halfway towards 1. */
export const ASSISTED_GUESS_BOOST = 0.5;

export const clampP = (p: number) => Math.min(P_MAX, Math.max(P_MIN, p));

/** P(known | response) before the learning transition. */
export function bktPosterior(p: number, correct: boolean, slip: number, guess: number): number {
  const num = correct ? p * (1 - slip) : p * slip;
  const alt = correct ? (1 - p) * guess : (1 - p) * (1 - guess);
  return num / Math.max(num + alt, EPS);
}

/** Full update: posterior given evidence, then p' = post + (1 - post) * transit. */
export function bktUpdate(p: number, correct: boolean, params: BktParams, assisted = false): number {
  const guess = assisted ? params.guess + (1 - params.guess) * ASSISTED_GUESS_BOOST : params.guess;
  const post = bktPosterior(clampP(p), correct, params.slip, guess);
  return clampP(post + (1 - post) * params.transit);
}

/** Probability the next independent response is correct. */
export const predictCorrect = (p: number, params: BktParams) => p * (1 - params.slip) + (1 - p) * params.guess;
