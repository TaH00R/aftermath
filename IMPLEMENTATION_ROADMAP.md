# Implementation roadmap

How to get from the repository as it is to the release described in `AFTERMATH_COMPLETE_DEVELOPMENT_PLAN.md` ("the plan").
Written 26 December 2026 against commit `c482c47`. The plan was written without access to the code, so this file starts from an audit.
Work top to bottom. A step is finished when its gate passes, not when its code exists.

## 1. Where the project stands

Checked on 26 December: `pnpm check` passes (470 tests), the web build passes, the keyboard walk passes 5 runs with 0 page errors and 0 axe findings, and the Python tests, ruff and mypy pass. Screens were looked at in Chromium at 1280 and 390 px.

| Plan area | State | Evidence |
| --- | --- | --- |
| Deterministic engine, replay, fork, hashes | Working | `packages/simulation/src/engine.ts` |
| Diagnosis with abstention, director, BKT | Working | `packages/simulation/src/intelligence/`; known weak points in `docs/evaluation/synthetic.md` |
| Crisis, review, labs, Echo, retry, transfer | Working as DOM screens for Fields, Foundry and Exchange | `apps/web/src/screens/`; only Fields has a browser walk |
| Notebook (structured) view | Working, the strongest part | `apps/web/e2e/play.mjs` |
| Harvest in 3D | Partial: driven by real state, but a small figure inside a long form | `three/CrisisScene.tsx`, `screens/Crisis.tsx` |
| Game shell (scene fills 75–85% of the view) | Missing | On a 390 px phone the crisis is one very long scrolling form |
| Foundry and Exchange in 3D | Placeholder: labelled blocks titled "Stand-in view" | `StandIn` in `three/CrisisScene.tsx` |
| City in 3D | Placeholder: prints a paragraph; the city screen uses a flat drawing | `three/WorldScene.tsx` |
| Evidence collection | Partial: `inspect` exists, but all measurements are visible from the start | `screens/boards/harvest.tsx` |
| Building a hypothesis from evidence | Missing: the only claim a player makes is a numeric prediction | |
| Basin (causal and flow overlay) | Missing | |
| Echo in the world | Missing: comparison is tables only | `screens/Echo.tsx` |
| Labs | Working in DOM, no 3D | `screens/benches/` |
| Opening | Text only | `screens/Awakening.tsx` |
| Read aloud | Dead control: the setting exists and nothing speaks | `screens/Prefs.tsx` |
| Save migration | Missing: a save of any other version is discarded. Echo branches are not checked on load | `restore` in `game/session.ts` |
| Nexus | Not playable, but counted in "0 of 4 districts restored" | `screens/places.ts` |
| Interface copy module | Written and tested, used by no screen | `apps/web/src/copy/` |
| Python service | Library and database layer only, no HTTP app | `apps/api/` |
| Audio, deployment, screen reader test, human study | None | |

## 2. Decisions where the plan and the repository disagree

The plan says existing approved content wins. These are the resulting defaults; change any of them before the step that uses it.

1. **Harvest stays an allocation crisis.** The plan's blocked canal is illustrative. The authored crisis (water by need, plus one terrace short of nutrients) already gives two competing explanations.
2. **`DESIGN.md` colours stay.** The plan's palette is close, and the current tokens are contrast tested.
3. **Foundry is the transfer crisis.** It is a new structure, a dependency network, and Fields' own transfer item already leads to electricity. Exchange follows.
4. **Nexus is not released.** It comes out of the restored count and is shown as outside this version.
5. **Geometry stays procedural.** The scene kit is already built that way, Blender is not installed, and there is no asset licensing to track.
6. **Hypotheses and evidence notes live in the session, not the engine.** Existing state hashes and the Python parity fixtures stay valid.
7. **No server in this release.** The game ships as a static site. This leaves the server items in `ACCEPTANCE.md` (session isolation, health check) open, to be reported as unshipped.
8. **One design ships** ("instrument"). The design lab stays reachable by address only.

## 3. Steps

### Step 0. Make the baseline safe to build on (plan phase 0): done, 26 December
- Copy sections 1 and 2 into `docs/implementation-audit.md`; write `docs/visual-bible.md` from `DESIGN.md` plus the scene rules.
- `play.mjs`: run its configurations at the same time, and write `e2e/states/` only with a flag. Today every run dirties 21 tracked files.
- Add keyboard walks for Foundry and Exchange, in both views.
- CI: add the Python tests, and make axe findings fail the walk. Settle the last-digit Node 22/26 difference in `director.json`.
- Remove dead ends: the Nexus count, and the Read aloud switch until step 8 makes it work.

**Gate:** all three districts are walked from start to restored by keyboard, and the working tree is clean after a run.

### Step 1. Shared session, version 2 (phase 1): done, 26 December
- `game/session.ts` holds the object in focus, **readings** (what an object showed, and when) and **claims** (cause, readings, confidence, every version kept). The names keep them apart from the learner's evidence and the barrier hypotheses.
- Version 1 saves are migrated. Every Echo branch has its own hash; a damaged branch is dropped alone.
- `packages/simulation/src/objects.ts` gives both views each object's name, measurements and valid commands, taken from the engine. The scene owns the focus anchors, because terrace positions are computed from the state.
- `content/causes/` lists what a player can claim. `validate:content` checks it against the engine.
- `copy/`: screens move onto it as each is rebuilt, from step 2 on.

**Gate:** a full crisis with evidence, hypothesis and branch runs in Node, survives save and reload, and the Harvest hashes are unchanged. Passed for all three districts.

### Step 2. Game shell (phase 2): done, 26 December
- `screens/CrisisShell.tsx`: the scene fills the window under the bar. A strip holds Briefing, Objects, Predict, Archive, Echo and the season controls. One panel opens at a time; on a narrow window, or at a large text size, it is a sheet from below.
- `screens/Crisis.tsx` keeps the page as the Notebook. Both are made of the same parts (`crisis-parts.tsx`).
- The camera frames what the panel leaves clear, closes in on the selected object, and can be turned and reset. Settings has a light quality level.
- Foundry and Exchange open in the Notebook with their drawings until they have scenes. The stand-in blocks are gone from the game.
- Experiment and Basin join the strip in step 4, when they do something.

**Gate:** Harvest can be planned and run from the shell by mouse, touch and keyboard at 1280 and 390 px, with the same hashes as Notebook. Passed.

### Step 3. Finish the Harvest world (phase 3): done, 26 December
- Added to the scene: a dock where the harvest arrives in crates of 100 kg, damp soil, crops that are shorter and drier when the plan falls short, soil probes, and the settlement, road, water tower and reeds as scenery. The mapping is in `docs/visual-bible.md`.
- "Run the season" plays step by step in the 3D view, with Pause, Fast and Run to the end. With reduced motion it goes straight to the end. The Notebook does as before.
- Echo shows a season as one entry however it was stepped.
- `crisisModel.test.ts` checks that the scene's view model shows no outcome while planning.

**Gate:** equal shares and shares by need look clearly different in screenshots at the start, middle and end, and each difference traces to a state value. Passed: `apps/web/e2e/contact.mjs`.

### Step 4. Archive, hypothesis and Basin (phases 4 and 6): done for Harvest, 26 December
- `screens/journal.tsx`, in both views: take readings from an object, claim what holds a terrace back, cite readings, set confidence, revise. Earlier claims are kept.
- `packages/simulation/src/claims.ts` judges a claim only by the readings cited for it. Each Harvest cause has an authored test in `content/causes/fields.json`.
- Claims made before the season feed the diagnosis as the optional signal `harvest.claim`. The synthetic evaluation was rerun; the change is in PROGRESS.md.
- Basin: flows marked observed, inferred or uncertain by the readings taken, as lines in the scene and as a table in both views.
- Labs open from the scene after the season. Closing one goes to Archive's review.
- Foundry and Exchange have causes but no tests yet, so they show no journal. Their tests and flows come with their scenes in steps 6 and 8.

**Gate:** supported, unsupported and ambiguous claims each get different, traceable feedback in both views, and the ambiguous case still abstains. Passed: `e2e/shell.mjs` and `claims.test.ts`.

### Step 5. Echo in the world (phase 5): done, 26 December
- `screens/EchoView.tsx`: one picture, a switch between the two timelines, and a slider through the season from the plan to the end. Harvest uses its 3D scene; Foundry, Exchange and the Notebook view use the drawings.
- Objects that differ at the chosen step carry a "≠" in the scene, and a table lists every measurement that differs.

**Gate:** both branches match up to the fork, differ after it, the original is untouched, and both survive a reload. Passed: "Echo in the world" in `session.test.ts`.

**Checkpoint A: reached.** Harvest is a complete 3D game. Foundry and Exchange play in their drawn views, without stand-in blocks. If time runs out from here, this can be released.

### Step 6. Foundry in 3D, the transfer crisis (phase 8): done, 26 December
- `three/FoundryWorld.tsx`, `foundrySite.ts`, `foundryModel.ts`: yards, generators, lines and loads laid out from the scenario's network, for both nights.
- Power flow, failed line, spare link, switches, stores and lit or dark loads come from the state. The table is in `docs/visual-bible.md`.
- The shell, journal, claims, Basin and Echo are shared. Claims follow the network (`packages/simulation/src/grid.ts`): a cut line, a line too small, a store that runs out, too little generation.
- Nothing before the debrief hints at the parallel with Harvest. Foundry's screens say "night" where Harvest's say "season".

**Gate:** Foundry passes the gates of steps 2 to 5. Passed: see PROGRESS.md.

### Step 7. City and opening (phase 8): done, 26 December
- `three/WorldScene.tsx` and `citySite.ts`: the station, three playable districts and the dormant Nexus, each drawn from `recoveryOf`.
- Travel by a short camera move, or by a cut with reduced motion. The district list stays and does everything.
- The opening is the same city from a camera position per caption, after the access settings. It can be skipped and never moves on by itself.
- Continue, new game and a confirmed reset were already on the title.

**Gate:** fresh load, Harvest, Foundry, debrief, a visibly changed city, close, resume. Passed: the walk's `foundry-after-fields` run goes on from the city that the Harvest walk leaves, finishes Foundry, closes the page and resumes.

**Checkpoint B: reached.** This is the plan's minimum release: one primary crisis and one transfer crisis.

### Step 8. Exchange in 3D, and read aloud (phases 7 and 8): done, 26 December
- `three/ExchangeWorld.tsx` and `exchangeModel.ts`: stalls with price posts, stock, deliveries, sales, unmet demand and the cash rack, bound to state.
- Claims, Basin and the claims signal work here too (`packages/simulation/src/shop.ts`). A claim about the later price cannot be checked before it is charged, and Archive says so without working the price out.
- Read aloud: a setting adds a button that reads the screen, or the open panel, in the browser's own voice. It speaks only when pressed.
- The stand-in blocks are deleted.

**Gate:** all released districts pass the same walks. No stand-in remains. Passed: 16 runs.

### Step 9. Accessibility verification (phase 7): automated part done, 26 December
- `e2e/modes.mjs` checks 12 screens in 8 modes. Results and known limits are in `ACCESSIBILITY.md`.
- **Still needs a person:** one full crisis with a real screen reader (Orca or NVDA).

**Gate:** all crises can be completed in both views. Passed by keyboard; open for a screen reader.

### Step 10. Performance and resilience (phase 9): automated part done, 26 December
- `e2e/faults.mjs`: a lost graphics context, scene code that does not load, damaged saves, a page closed mid-run, and 12 trips between scenes. A failed scene load used to stop the whole screen; now the drawing takes its place.
- Each scene draws in 12 to 21 calls. The three districts share one small file (about 30 kB); splitting it further would save nothing next to three.js itself.
- **Still needs a person:** frame rate on a real laptop and a real phone. Software rendering here says nothing about it.

**Gate:** every failure falls back without losing progress: passed. Measured numbers with a named device: open.

### Step 11. Release (phase 10): prepared, 26 December
- The 18-row matrix with evidence is in `docs/acceptance.md`; one row is only partly met (screen reader).
- README, limitations and AI disclosure are up to date. The demo script is `docs/demo.md` and the submission text is a draft in `docs/submission.md`.
- MIT licence added. CI publishes to <https://tah00r.github.io/aftermath/> and tests that address.
- **Needs a person:** recording the demo.

**Gate:** open until those are done.

## 4. Fitting the 28 December deadline

| Day | Target |
| --- | --- |
| 26 Dec | Steps 0 to 3 |
| 27 Dec | Steps 4 to 7: checkpoint A, then checkpoint B |
| 28 Dec | Step 8 only if B passed by the morning; then steps 9 to 11 and the submission |

Cut in this order: audio, 3D labs, Exchange in 3D, the opening camera path, scenery. Never cut Notebook, the keyboard path, transfer, or scientific correctness.

After the release: Nexus, the Python service and saving to it, a human pilot under `docs/evaluation/protocol.md`, and localization.

## 5. Rules for every step

1. Before: read the files the step names and check `git status`.
2. During: change the shared session first, then Notebook, then the scene. Neither view gets an action the other lacks.
3. After: run `pnpm check`, the web build and the walk; look at screenshots at 1280 and 390 px in both views.
4. Record commands, results and open problems in `PROGRESS.md`. Commit only when authorized.
