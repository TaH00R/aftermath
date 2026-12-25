// Where the water is on a given frame. A pure function of the frame number: every amount is a share of the
// engine's own result for the plan being shown (story.ts), so the picture cannot end anywhere the engine did not.
import { at, clamp, ease } from '../../../vendor/cinetic/kit/motion';
import { byNeed, equal, limits, T } from '../../story';

const smooth = (t: number): number => t * t * (3 - 2 * t);
/** Inverse of `smooth` on 0..1: how far through a delivery a given share has arrived. */
const unsmooth = (a: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * clamp(a)) / 3);

const RUNS = [
  { plan: equal, open: T.run1, deliver: T.deliver1, grow: T.grow1 },
  { plan: byNeed, open: T.run2, deliver: T.deliver2, grow: T.grow2 },
] as const;

/** Rows of plants on a terrace, back to front. A row grows once the water has reached it. */
export const ROWS = 9;
const rows = Array.from({ length: ROWS }, (_, k) => (k + 0.5) / ROWS);

export const sim = (f: number) => {
  const run = f < T.rollA ? 0 : 1;
  const { plan, open, deliver, grow } = RUNS[run];
  // the first run's water goes back into the reservoir before the second plan is set
  const reset = run === 0 ? at(f, T.reset, T.rollA - T.reset, ease.glide) : 0;
  const back = 1 - reset;
  const leaving = clamp((f - open) / deliver);
  const arriving = clamp((f - open - T.travel) / deliver);
  const released = smooth(leaving) * back;
  const arrived = smooth(arriving) * back;
  // how hard the water is coming in right now, 0..1 (the slope of `smooth`, which peaks at 1.5)
  const rate = reset > 0 ? 0 : 4 * arriving * (1 - arriving);

  const fields = limits.fields.map((field, i) => {
    const share = plan.water[i] ?? 0;
    const result = plan.result.fields[i];
    const delivered = share * arrived;
    const runoff = Math.max(0, delivered - (share - (result?.runoff ?? 0)));
    /** How much of a plant has grown, for a plant standing `d` of the way from the back edge to the front. */
    const grown = (d: number): number => {
      const needs = (d * field.waterDemand) / Math.max(1, share);
      if (needs > 1) return 0;
      return smooth(clamp((f - (open + T.travel + deliver * unsmooth(needs) + 6)) / grow)) * back * back;
    };
    const growing = rows.filter((d) => (d * field.waterDemand) / Math.max(1, share) <= 1);
    return {
      share,
      delivered,
      /** Share of the terrace that has had its water, back edge to front. */
      wet: Math.min(1, delivered / field.waterDemand),
      runoff,
      /** The sheet going over the front edge: how far it has fallen, and how wide it is now. */
      spillDrop: clamp(runoff / 26),
      spillFlow: runoff > 0 ? Math.min(1, rate * 1.6) : 0,
      grown,
      /** Kilograms from this terrace so far: the engine's harvest for it, as its rows come up. */
      harvest: growing.length ? ((result?.harvest ?? 0) * growing.reduce((sum, d) => sum + grown(d), 0)) / growing.length : 0,
    };
  });

  return {
    run,
    plan,
    fields,
    /** Litres still in the reservoir. */
    level: limits.reservoir - plan.water.reduce((sum, share) => sum + share, 0) * released,
    runoff: fields.reduce((sum, field) => sum + field.runoff, 0),
    /** Kilograms in the store so far. */
    harvest: fields.reduce((sum, field) => sum + field.harvest, 0),
    /** A stream's ends along its chute, 0 at the gate and 1 at the terrace, and how wide it runs. */
    stream: reset > 0 ? { tail: 0, head: 1, on: Math.sin(Math.PI * reset) } : { tail: clamp((f - open - deliver) / T.travel), head: clamp((f - open) / T.travel), on: 1 },
    gate: reset > 0 ? Math.sin(Math.PI * reset) : Math.min(at(f, open - 6, 10), 1 - at(f, open + deliver, 12, ease.inOut)),
    water: rate,
    compost: at(f, T.compost, 16),
  };
};

/** The litres written at each gate: the first plan's, then rolling to the second's. */
export const allocation = (f: number, i: number): number => {
  const roll = at(f, [T.rollA, T.rollB, T.rollC][i] ?? T.rollA, 14, ease.out);
  return Math.round((equal.water[i] ?? 0) + ((byNeed.water[i] ?? 0) - (equal.water[i] ?? 0)) * roll);
};
