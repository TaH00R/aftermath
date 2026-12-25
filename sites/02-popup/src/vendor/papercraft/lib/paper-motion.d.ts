// Types for the parts of paper-motion.js this site uses. The kit itself is unmodified.
export class Spring {
  constructor(opts?: { value?: number; hz?: number; zeta?: number });
  x: number;
  v: number;
  target: number;
  hz: number;
  zeta: number;
  step(dt: number): number;
  set(target: number): void;
  reset(x?: number): this;
  readonly p: number;
  readonly settled: boolean;
}

export class FlapSpring {
  constructor(opts?: { p?: number; size?: number; jitter?: number });
  p: number;
  v: number;
  target: number;
  atRest: boolean;
  step(dt: number): number;
  set(target: 0 | 1): void;
  reset(p?: number): this;
}
