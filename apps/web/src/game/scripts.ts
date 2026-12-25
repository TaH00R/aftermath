// Scripted learners. They are written by hand to exercise the loop in tests and in the demo.
// They are not people and nothing they do is data about anyone.
export interface ScriptedLearner {
  id: string;
  /** One line shown wherever the script is used, so it is never mistaken for a real learner. */
  label: string;
  /** The first Harvest season this learner plays, as engine actions. */
  firstSeason: unknown[];
  /** What they say made it hard, if anything (self.clarity outcome). */
  says?: string;
}

const water = (a: number, b: number, c: number): unknown[] => [
  { type: "allocate", fieldId: "A", liters: a },
  { type: "allocate", fieldId: "B", liters: b },
  { type: "allocate", fieldId: "C", liters: c },
];
const compost = (a: number, b: number, c: number): unknown[] =>
  [["A", a], ["B", b], ["C", c]].filter(([, n]) => n !== 0).map(([fieldId, units]) => ({ type: "compost", fieldId, units }));
const predict = (value: number): unknown => ({ type: "predict", metric: "totalYield", value });

export const SCRIPTED_LEARNERS: ScriptedLearner[] = [
  {
    id: "equal-shares",
    label: "Scripted learner: shares everything equally because that seems fair.",
    firstSeason: [...water(333, 333, 334), ...compost(5, 5, 5), predict(1900), { type: "run" }],
  },
  {
    id: "water-only",
    label: "Scripted learner: shares the water by need, ignores the poor soil and expects a full harvest.",
    firstSeason: [...water(200, 300, 500), predict(2000), { type: "run" }],
  },
  {
    id: "extra-water",
    label: "Scripted learner: pours extra water on the poor soil to make up for it.",
    firstSeason: [...water(200, 500, 300), predict(1900), { type: "run" }],
  },
  {
    id: "unclear-briefing",
    label: "Scripted learner: misread the briefing and used a tenth of the water.",
    firstSeason: [...water(20, 30, 50), { type: "run" }],
    says: "instructions-unclear",
  },
  {
    id: "awkward-controls",
    label: "Scripted learner: knew the plan, mistyped one amount and said the controls were hard.",
    firstSeason: [...water(200, 300, 50), ...compost(0, 15, 0), { type: "run" }],
    says: "controls-hard",
  },
  {
    id: "sound",
    label: "Scripted learner: shares by need and composts the terrace that is short.",
    firstSeason: [...water(200, 300, 500), ...compost(0, 15, 0), predict(2000), { type: "run" }],
  },
  {
    id: "ambiguous",
    label: "Scripted learner: a near miss with no prediction, which could mean several things.",
    firstSeason: [...water(150, 300, 500), ...compost(0, 15, 0), { type: "run" }],
  },
];
