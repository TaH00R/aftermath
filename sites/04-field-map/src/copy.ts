// Every sentence this page shows that the engine does not produce.
// Lines from sites/shared/copy.md are used as written. Lines marked NEW are not in that deck:
// they are written in its voice and listed in README.md so they can be checked.
import type { BuildState } from "@aftermath/showcase";

export const NAME = "Aftermath";

export const OPENING = {
  premise: "A learning game about a city that has stopped working. You bring it back one crisis at a time, and when you get something wrong the game tries to find out why.",
  premiseLong: "The reservoir is low, the grid is dark and the market has run out of stock. Each crisis is a problem with real quantities in it: litres, kilowatts, prices. You look at what is there, say what you think will happen, decide, and watch the result. The city recovers as you show that you understand it.",
  status: "Work in progress. The first crisis runs today. The rest is designed and not yet built.",
  action: "Try the Harvest model",
};

export const SITE = {
  skip: "Skip to content",
  asText: "Show as text",
  asScene: "Show the scene",
  reduceMotion: "Reduce motion",
  noscript: "The instruments on this page need scripts. The text below does not.",   // NEW
  noWebGL: "This browser cannot draw WebGL, so the map and the terrace drawing are left out. Everything they show is here as text.",   // NEW
};

export type PlaceId = "fields" | "station" | "foundry" | "exchange" | "nexus";

export const PLACES: { id: PlaceId; name: string; state: BuildState; line: string; x: number; y: number; side?: "left" }[] = [
  { id: "fields", name: "Fields", state: "in-progress", line: "Harvest. Water, nutrients and land. The engine is built. The playable version is in progress.", x: 416, y: 198, side: "left" },
  // NEW: the station is this site's place for the learner model. Its line is new copy.
  { id: "station", name: "Research station", state: "built", line: "The part of the game that reads your answers. The engine for it is built and tested. Its screens in the game are planned.", x: 112, y: 86 },
  { id: "foundry", name: "Foundry", state: "planned", line: "Blackout. A power grid of generators, substations and loads. Designed, not built.", x: 470, y: 312 },
  { id: "exchange", name: "Exchange", state: "planned", line: "A market with a budget, stock and prices. Designed, not built.", x: 196, y: 268, side: "left" },
  { id: "nexus", name: "Nexus", state: "planned", line: "The last problem. Water, energy and budget are decided together, and there is more than one good answer. Designed, not built.", x: 288, y: 150 },
];

/** The dashed line on the sheet: from the first crisis to the last problem. */
export const SURVEY_LINE: PlaceId[] = ["fields", "foundry", "exchange", "nexus"];

// NEW: everything in MAP is new copy for this variation.
export const MAP = {
  label: "Survey sheet of the city",
  kind: "Survey sheet. Not to scale.",
  places: "Places on this sheet",
  hint: "Choose a place on the map or in the list. When the pin has the focus, the arrow keys move it and Enter opens the place.",
  open: "Open the sheet",
  fold: "Fold the sheet",
  unfold: "Unfold the sheet",
  close: "Close the sheet",
  key: "Key",
  line: "Survey line, Fields to Nexus",
  water: "Water",
  terraces: "The three terraces",
  reservoir: "Reservoir",
  invented: "The city is invented. This sheet shows no real place.",
  wordsHeading: "The sheet in words",
  planned: "There is nothing to try here yet.",
  toFields: "Go to the Fields",
};

/** NEW: the map, written out. The terraces' names and needs come from the engine. */
export const sheetInWords = (fields: { name: string; waterDemand: number }[]) => [
  "The survey sheet shows the city from above. A river runs from a reservoir in the north-east to the sea in the south-west corner.",
  `Below the reservoir lie the three terraces of the Fields, fed by one channel: ${fields.map(f => f.name).join(", ")}. Each is drawn as wide as the water it needs: ${fields.map(f => f.waterDemand).join(", ")} litres.`,
  "The research station stands on a hill in the north-west. The Foundry is in the south-east. The Exchange is in the south-west, near the mouth of the river. The Nexus is in the middle of the sheet, west of the river. Ruined quarters are printed beside the Foundry, the Exchange and the Nexus.",
  "A dashed survey line runs from the Fields, where the first crisis is, through the Foundry and the Exchange to the Nexus, where the last problem is. It crosses the river once.",
  MAP.invented,
];

export const HARVEST = {
  heading: "Share 1,000 litres between three terraces",
  briefing: [
    "Terrace A grows beans and needs 200 litres. Terrace B grows maize and needs 300. Lowland C grows rice and needs 500. The reservoir holds exactly 1,000.",
    "Terrace B is also short of nutrients. It has 15 units and needs 30, and there are 15 units of compost in the store.",
    "The settlement needs 1,800 kg to get through the season, and no crop may fail: every terrace has to reach at least 75% of its potential.",
  ],
  prompt: "Set the water and the compost, guess the harvest, then run the season.",
  run: "Run the season",
  reset: "Reset",
  plans: [
    { id: "equal", name: "Equal shares", water: [333, 333, 334], compost: [0, 15, 0] },
    { id: "need", name: "By need, no compost", water: [200, 300, 500], compost: [0, 0, 0] },
    { id: "need-compost", name: "By need, compost on B", water: [200, 300, 500], compost: [0, 15, 0] },
  ] as { id: string; name: string; water: [number, number, number]; compost: [number, number, number] }[],
  modelNote: "This is a teaching model. A field's harvest is its potential multiplied by whichever is scarcer, water or nutrients. Water above what a field needs runs off. Rain, evaporation and soil are left out. A crop below 75% of its potential counts as failed, which is a rule of the game and not agronomy. It is not a forecast for a real farm.",
  fingerprint: "Every run is deterministic. The code under the result is a fingerprint of the whole state. The same plan always gives the same one.",
  // NEW from here to the end of HARVEST
  plansHeading: "Three plans to try",
  plansHint: "Each one sets the plan and runs it.",
  planHeading: "Your plan",
  water: "Water, litres",
  compost: "Compost, units",
  guess: "Your guess for the whole harvest, in kg. You can leave it empty.",
  resultHeading: "Result",
  notRun: "Nothing has been run yet. The result appears here, with a drawing of the three terraces.",
  changed: "The plan has changed since this run. Run the season again to see its result.",
  rejected: "The engine did not accept this plan.",
  engineSays: "What the engine says",
  modelNoteHeading: "Model note",
  fingerprintHeading: "Fingerprint",
  drawingCaption: "The three terraces after the run, drawn from the same result as the numbers. The blue floor is the share of its water each field got. The crop stands as tall as the share of its potential each field reached, inside a frame that marks the full potential. The amber line is 75% of it. Water above a field's need spills over the front edge.",
  drawingWait: "The drawing is loading.",
};

export const WHY = {
  heading: "A wrong answer has more than one possible cause",
  text: [
    "Suppose someone shares the water equally and the rice fails. Maybe they think equal shares are the fair ones. Maybe they think more water always helps. Maybe the briefing was unclear, or the controls were hard to use, or they were unsure and picked something.",
    "Marking the answer wrong would treat all of those the same. Aftermath keeps each explanation open and weighs it against what it has seen.",
    "It starts out not knowing. After one observation it still holds back. It names a likely cause only when one explanation is clearly ahead, and it says so when none is.",
  ],
  boundary: "It reasons about this task only. It does not rate anyone's ability, and it never infers a disability.",
  // NEW from here to the end of WHY
  observeHeading: "What it has seen",
  observeHint: "Choose what a learner was seen doing in Harvest. The reading below follows your choices.",
  notObserved: "Not observed",
  clear: "Clear the observations",
  readingHeading: "How plausible each explanation is now",
  holding: "It holds back.",
  naming: "It names a likely cause:",
  plainHeading: "The seven explanations in plain words",
};

export const NEXT = {
  heading: "Then it picks the step that would tell it the most",
  text: [
    "There are seven things it can offer after Harvest: three short labs, a one-question check, two clearer ways to read or enter the same problem, and a worked example.",
    "It scores each by how much the result would narrow down the explanations, how much it bears on what you have not shown yet, and how much effort it asks of you. If your reasoning looks sound, it offers nothing and lets you carry on.",
  ],
  // NEW from here to the end of NEXT
  offer: "It would offer:",
  proceed: "The reasoning looks sound, so it offers nothing.",
  nothing: "No step is worth the effort yet, so it offers nothing.",
  tableCaption: "The seven steps, scored against the observations above",
  cols: { step: "Step", narrows: "Narrows, bits", bears: "Bears on", effort: "Effort", score: "Score" },
};

export const SHOWN = {
  heading: "What you have shown, one idea at a time",
  text: [
    "Six ideas sit under Harvest: ratios, sharing by need, equal and need-based fairness, limiting factors, capped response, and stocks and flows.",
    "For each one the game keeps a running estimate that moves with every answer. A correct answer with help counts for less than one without. The estimate is shown as a coarse band because it is not precise enough for more.",
  ],
  honesty: "The numbers behind the estimate were written by hand. They have not been fitted to real learners, because no learners have used this yet.",
  // NEW from here to the end of SHOWN
  idea: "Idea",
  band: "Band",
  add: "Add an answer",
  answers: { correct: "Correct", helped: "Correct, with help", wrong: "Wrong", wrongHelped: "Wrong, with help" },
  undo: "Remove the last answer",
  clear: "Clear the answers",
  none: "No answers yet.",
  traceHeading: "The estimate after each answer",
  authored: "Values written by hand for this idea",
};

export const WAYS = {
  heading: "The same crisis, more than one way in",
  text: [
    "Harvest is being built twice: as a 3D scene, and as structured text you can work through with a keyboard or a screen reader. Both send the same commands to the same engine, so the rules, the goal and the result are the same.",
    "You choose how you want to work before anything starts. You never have to say why.",
  ],
  modes: ["standard", "high contrast", "focus", "reduced motion", "structured text", "patient"],
  // NEW: the two sentences around the list of modes, and the line about this page.
  modesLead: "Modes named in the design:",
  modesTail: "They combine. This part is in progress.",
  here: "This page has two controls of the same kind. Show as text replaces the map and every drawing with words. Reduce motion stops the cloth, the pin and the bars from moving.",
};

export const CITY = { heading: "The city" };   // NEW heading

export const TOOLS = {
  heading: "Four tools",
  items: [
    { name: "Echo", state: "planned" as BuildState, line: "Go back to a decision, change it and compare what follows. The engine can already replay and fork a run. The screen for it is not built." },
    { name: "Mirror", state: "planned" as BuildState, line: "A private summary of what you have shown, tied to the evidence. No public score. Planned." },
    { name: "Archive", state: "planned" as BuildState, line: "The research companion. It explains why something was suggested, gives you choices and says when it is unsure. It is not a chatbot, and the game does not need one. Planned." },
    { name: "Nexus", state: "planned" as BuildState, line: "A new problem with different numbers in a different setting, to see whether an idea travels. Planned." },
  ],
};

export const BUILT = { heading: "What is built" };

export const NOT = {
  heading: "What this is not",
  items: [
    "No learner has used Aftermath yet. Nothing here shows that it helps anyone learn.",
    "The simulations are teaching models with stated simplifications.",
    "The learning model's parameters were authored, not measured.",
    "The accessibility target is WCAG 2.2 AA. There has been no audit and no test with assistive technology, so no conformance is claimed.",
  ],
};

export const FOOTER = {
  lines: ["Made for ConstructEd 2026.", "Built with substantial help from AI coding tools.", "The core game runs without any paid service or language model."],
  credits: "Credits and licences",
};
