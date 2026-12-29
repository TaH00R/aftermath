# Progress

Rules for this file: record what was done, the exact commands, the real results, what is blocked and what comes next. Nothing is marked done without a passing check.

Build and test machine for everything below: x86_64 Linux server, 64 vCPU, 247 GB RAM, Ubuntu 24.04, Node 22.24.0, pnpm 12.30.1, TypeScript 7.1.2, Vitest 5.1.2, Python 3.12.3, uv 0.14.0.

## 25 Dec 2026

### Done and verified

**Workspace.** pnpm workspace (`packages/*`, `apps/web`), strict shared `tsconfig.base.json`, uv for Python later. `pnpm-workspace.yaml` allows only `esbuild` to run an install script.

**Contracts (`packages/contracts`).** TypeScript types for authored content (concept, scenario, misconception, intervention, assessment, diagnostic model) and for learner state (observations, mastery, hypothesis posterior, diagnosis, ranked interventions, accessibility preferences).

**Simulation engine (`packages/simulation`).**
- Canonical JSON plus FNV-1a 64-bit state hash. Floats are rejected in state, so a Python port can serialise byte-for-byte the same.
- Seeded `mulberry32` generator.
- Generic pure reducer: `transition(module, scenario, state, action)` with the shared actions inspect, predict, step, run, pause, reset, explain. Rejected actions return the same state object, untouched.
- Replay, fork at a checkpoint, checkpoints with hashes, and a textual state diff (the base for Echo).
- Harvest module: integer litres, water delivered evenly over ten ticks, yield = floor(potential × min(water satisfaction, nutrient satisfaction)), runoff above demand, conservation invariants.

**Learning engine (same package, `src/intelligence`).**
- Bayesian knowledge tracing exactly as in INTELLIGENCE.md, with clamped denominators. Assisted correct answers count as weaker evidence (guess raised halfway to 1).
- Barrier hypotheses: normalised posterior over sound reasoning, three misconceptions, unclear instructions, interaction friction and uncertain/other, updated from authored likelihood tables. Abstains below 0.55, with a margin under 0.2, with fewer than two pieces of evidence, or when "uncertain" leads.
- Director: score = expected information gain (bits) + relevance − 0.5 × burden. Skips completed interventions, respects access settings and weak prerequisites, caps probes at three, and recommends nothing when reasoning looks sound.
- Answer validation against the authored rubric (numeric, choice, vector). A client's own "correct" flag is never used.

**Content (`content/`).** Harvest crisis and its drought retry variant, 6 concepts, 3 misconceptions, 7 interventions (3 labs, 1 probe, 2 clarifications, 1 worked example), 9 assessments including two transfer tasks in other contexts and parallel pre/post forms. JSON Schemas in `content/schemas`.

**Content validation.** Schema check (Ajv 2020) then semantic checks: references, prerequisite cycles, orphaned content, likelihood rows summing to 1, priors summing to 1, every reducer signal having a table with the same outcomes, every intervention having a text representation, parallel forms paired, no executable markup.

### Commands and results

```
pnpm install                 # ok
pnpm -r typecheck            # ok, 0 errors (23 source files in packages/simulation)
pnpm validate:content        # Content valid: 6 concepts, 2 scenarios, 3 misconceptions, 7 interventions, 9 assessments.
pnpm --filter @aftermath/simulation test
#  Test Files  4 passed (4)
#       Tests  70 passed (70)
```

What the 70 tests cover: published FNV-1a vectors; the mulberry32 reference sequence (cross-checked against an independent Python implementation); the authored Harvest numbers (equal split 1,368 kg with 166 L runoff; proportional 1,700 kg; proportional plus compost 1,800 to 2,000 kg); conservation and bounds over 300 seeded random plans at every tick; step ×10 equals run; frozen-input purity; 14 kinds of invalid action rejected without state change; replay and fork hash equality; BKT against five hand calculations; idempotent duplicate observations; assisted versus independent evidence; hand-checked posteriors; abstention on thin, ambiguous and tied evidence; four contrasting learners receiving four different interventions; and ten deliberately broken content bundles each caught by the validator.

### Decisions

- The engine and the learning model are written in TypeScript so the core experience runs in the browser with no server. The Python API will hold a port that must reproduce the same hashes and the same BKT vectors (`content/fixtures`).
- "Sound reasoning" is a hypothesis in its own right. Without it a learner who reasons correctly would always be assigned some barrier.
- A prerequisite blocks an intervention only when there is evidence that it is weak. No evidence is not failure.
- BKT and likelihood parameters are authored, not fitted. Nothing here is a trained model.

### Second slice, same day: evidence rules, the session, the showcase kit

**A flaw found and fixed in the curriculum.** In the drought retry every crop yields the same per litre, so a plan that starved one terrace still met the food target. Sharing by need was being taught but not required. Both Harvest scenarios now have a third objective, "no crop below 75% of its potential" (metric `minFieldPct`), and a test proves the three cases: by need passes all three objectives, starving the maize passes the total and fails this one, equal shares fails all three.

**A bug found and fixed in the engine.** The plan classifier read the reservoir's current volume, so the signals of a plan changed after the season had run. It now reads the season's starting volume. A test checks that signals are the same before and after a run.

**Evidence rules (`packages/simulation/src/intelligence/evidence.ts`).** One place turns a finished run, an answer, a lab prediction or a self-report into observations, with deterministic ids. The browser and the service will both use it. Decisions:
- Signal outcomes can carry mastery evidence in content (`Signal.mastery`). Equal shares count against need-based sharing; compost on the short terrace counts for limiting factors. Ambiguous outcomes carry none: missing evidence is not failure.
- Objectives are goals, not evidence. The plan's signals already say what was applied.
- A prediction is one response: it updates mastery and also feeds the barrier hypotheses.
- A lab's evidence is the prediction made before its result is shown.
- Only the first answer to an item and the first run of an attempt count.

**Director.** It can now be told which interventions the learner declined, and leaves them listed but not recommended.

**Session logic and store (`apps/web/src/game`).** The session is plain data with pure functions for every change, so the whole loop runs in Node: crisis, Archive's review, interventions, Echo forks, the independent retry, transfer, restoration. Rules it enforces: evidence is recorded once per attempt; an Echo fork is a what-if and never evidence; a second attempt at the same numbers, a hint or a request for help makes evidence assisted; a saved session is restored only if replaying it reproduces the stored hash.

**Scripted learners.** Seven hand-written first seasons, labelled as scripted wherever they appear. What the director does with each (from the test run, not from a study):

| Scripted learner | Leading explanation | Abstains | Next step offered |
| --- | --- | --- | --- |
| Shares everything equally | Equal shares seem fair, 0.70 | no | Ratio blocks lab |
| By need, ignores the poor soil | Inputs add up, 0.44 | yes | Limiting factor bench |
| Extra water on the poor soil | Inputs add up and More water always helps tied at 0.42 | yes | Limiting factor bench |
| Misread the briefing, said so | Unclear instructions, 0.64 | no | The briefing as a table |
| Mistyped an amount, said the controls were hard | Interaction friction, 0.61 | no | A different way to enter amounts |
| By need with compost on the short terrace | Sound reasoning, 0.93 | no | Nothing: carry on |
| Near miss, no prediction | Sound reasoning, 0.48 | yes | One-question overflow check |

**Showcase kit (`sites/shared`) and tooling.** View-models that let a site run the real engine, a copy deck that holds the only claims a site may make, and `tools/shot.mjs`, which serves a built folder, captures screenshots, runs axe and lists the tab order, then exits.

**Web app scaffold (`apps/web`).** React 19.3, Vite 8.4, React Three Fiber 9.8, Zustand 5.1. It builds and loads the authored content. There are no game screens yet.

```
pnpm validate:content        # Content valid: 6 concepts, 2 scenarios, 3 misconceptions, 7 interventions, 9 assessments.
packages/simulation          # Test Files 5 passed (5), Tests 84 passed (84)
sites/shared                 # Test Files 1 passed (1), Tests 12 passed (12)
apps/web src/game            # Test Files 1 passed (1), Tests 16 passed (16)
pnpm --filter @aftermath/web build   # ok
```

### Third slice, same day: the game is playable

**What exists.** Every phase has a screen on the store (`apps/web/src/screens`): access settings before anything else, the opening and the research terminal with the consent choice and two optional starting questions, the city, the crisis (plan, predict, step or run, start over, outcome with the engine's explanation), Archive's review, the three Fields labs with a prediction before the result, the probe, the two clarifications and the worked example, Echo with branching and a side by side comparison, the independent drought season, the transfer problems, the restored district, and Mirror, Settings and About as overlays. Plain semantic HTML with one stylesheet. It is functional, not yet designed: the interface kit and the design pass come next.

**Two more faults found by building it, both fixed in the engine.**
- A terrace's description gave its limiting factor and projected harvest while the plan was still being made, so the prediction had nothing to predict and a plan could be tuned against the readout. In planning a field now states what it needs and what it was given, and nothing else. The only way to see the model's reasoning before running is to ask Archive, which marks the season as assisted.
- Clearing a plan left the compost store's count unchanged, which broke the conservation check. It now returns the compost.

**Faults found by walking it with the keyboard, fixed in the screens.**
- Focus was lost whenever a control replaced itself (lock in a prediction, show a hint, decline a suggestion, confirm an erase). Focus now moves to what replaced it.
- Radio groups that recorded an answer on change recorded whatever the arrow keys passed over. One-off answers are buttons now; radio groups always have an explicit submit.
- At 320 px Echo's comparison needed sideways scrolling. Wide tables sit in a focusable scroll region.

**The keyboard walk (`apps/web/e2e/play.mjs`).** It plays from the landing screen to a restored district in headless Chromium using Tab, Enter, arrows and typing only: the scripted equal-shares season, Archive's review, the ratio blocks lab, an Echo branch that shares by need, the drought season, both transfer problems, then Mirror opened and closed with Escape. It runs four times: structured view, 3D view setting, 320 px wide, and text at 200%.

```
pnpm validate:content                    # Content valid: 6 concepts, 2 scenarios, 3 misconceptions, 7 interventions, 9 assessments.
packages/simulation  vitest run          # Test Files 5 passed (5), Tests 87 passed (87)
apps/web  vitest run src/game            # Test Files 1 passed (1), Tests 17 passed (17)
apps/web  tsc --noEmit -p .              # no errors
apps/web  vite build && node e2e/play.mjs
#   structured: finished in phase world; hashes harvest#1=8a24c0092baee20d, harvest-retry#1=6be8dad289150453; 8 observations; 0 page errors; 0 axe findings
#   3d:         same hashes; 8 observations; 0 page errors; 0 axe findings
#   narrow:     same hashes; 8 observations; 0 page errors; 0 axe findings
#   large-text: same hashes; 8 observations; 0 page errors; 0 axe findings
#   PASSED: 4 runs completed by keyboard with equal state hashes
```

What the walk checks on each of the 22 screens it passes: focus lands on the new screen's heading, axe (WCAG 2.x A and AA rules) reports nothing, and the page is not wider than the window. At the end: no page errors, Archive suggested the ratio blocks lab after equal shares, the what-if was not recorded as evidence, and all four runs hold the same state hashes and the same evidence.

**What this does not show.**
- The 3D scene is not wired in yet, so the "3d" run exercises the same controls without a canvas. The gate "Harvest in both modes" is met for the structured view only.
- No screen reader has been run against it. Chromium only. Axe is an automated check and finds a minority of real problems.
- No person other than the author has used it.

### Fourth slice, same day: the design lab, and what landed from the parallel work

The owner called the interface "super bad" and asked for variations to compare with sliders in a bottom bar.

- **Design lab** (`apps/web/src/lab/`, `apps/web/src/designs/`). The game sits in a design wrapper; a design is one stylesheet that re-declares the interface kit's role tokens. The bar at the foot of the page has a slider over seven designs, a Compare mode that splits the screen between two designs with a draggable seam (the second half is a live, inert copy of the same screen), and density, corner and accent-hue sliders. State is kept in local storage and in the address (`?design=`, `&vs=`, `&split=`, `&lab=off`). Keys: Alt+. and Alt+, step designs, Alt+/ toggles compare. Accessibility modes outrank any design (`styles/modes.css`).
- **Shell on the kit.** `App.tsx` uses the kit's tokens, buttons, announcer and step marker, and the "Therefore" logo mark. The first stylesheet is fenced inside `.old` (CSS `@scope`) so screens can move to the kit one at a time.
- **Tools.** `e2e/play.mjs` gains a run with the bar on the page and `--designs` to walk any design. It saves the session at every screen to `e2e/states/`; `e2e/shots.mjs` opens any screen in any design from those states. `?specimen` shows every kit component on one page.
- **Committed from the parallel work:** the interface kit (`ui/kit`, `styles`), the synthetic evaluation (`research/`, `docs/evaluation/`), the three logo tracks and the instrument mascots (`brand/`).
- **Fixed in the kit's tests:** a lookahead in the token-only test that flagged every `var()`, a stepping test that disagreed with the documented rule, and a missing helper file that broke CI. The README contrast test is skipped until the kit's README exists.

Commands and results:
- Keyboard walk after the shell change: `PASSED: 5 runs completed by keyboard with equal state hashes` (structured, 3d, 320 px, 200% text, with the lab bar), each with 0 page errors and 0 axe findings, hashes `harvest#1=8a24c0092baee20d`, `harvest-retry#1=6be8dad289150453` as before.
- Clean export of HEAD on the build machine: `pnpm check` exit 0 (simulation 87, sites/shared 12, apps/web 126 passed and 1 skipped, research 31).
- GitHub Actions run 51765114032: passed. The run before it (51764753465) failed on the missing helper file; fixed in the next commit.

Synthetic evaluation, from its own report (`docs/evaluation/synthetic.md`; every number is synthetic, no learner took part, parameters are authored): on 75 authored cases the authored explanation was ranked first in 55 of 60 single-explanation cases; the model abstained in 13 of 15 cases authored as ambiguous and in 18 of 60 that were not; the director's first offer addressed the case in 49 of 58, against 16 of 58 for a fixed order. Weak points it found: "unclear instructions" is rarely named, six of eleven signal tables barely discriminate, the assisted flag does not change the explanation estimate, and abstention thresholds are fragile. These are open issues, not fixed.

### Fifth slice, same day: every screen on the kit, seven designs

- **Screens rebuilt on the kit**, each in its own stylesheet that uses role tokens only:
  - landing, access, the opening and the city, with a drawn plan of the four districts (`screens/cityMap.tsx`);
  - the crisis as a workbench, with a live drawing of the reservoir and terraces (`boards/harvest-scene.tsx`); crops appear only once the season runs, so nothing shows the outcome while you plan;
  - the labs with drawn benches (ratio blocks, a limiting-factor barrel, a depletion chart), the items and transfer;
  - Echo, the restored district, Archive's review and the overlays (earlier commits today).
- **The first stylesheet is removed** (`screens/screens.css` and the `.old` fence), with the old helpers in `screens/ui.tsx` that no screen used.
- **Seven designs in the lab:** instrument (default), notebook, blueprint, overgrowth, terminal, signage, studio. Overgrowth changes with the game: its colours move from concrete to moss as `--recovery` rises. Each design file states the contrast pairs its author computed.
- **Small fixes:** the probability band word wraps in narrow columns; About names the design lab's ten extra fonts (all SIL OFL 1.1, read from their package files); three unused font packages are dropped; `e2e/shots.mjs` no longer crashes without `--designs`; Signage keeps its brand word and titles inside a 320 px screen at 200% text.

Commands and results (clean `git archive HEAD` on the build machine):
- `pnpm check`: exit 0 (simulation 87, sites/shared 12, apps/web 126 passed and 1 skipped, research 31). Web build: built.
- `node e2e/play.mjs --designs all`: `PASSED: 17 runs completed by keyboard with equal state hashes`, every run 0 page errors and 0 axe findings, hashes unchanged.
- `node e2e/shots.mjs --states all --designs instrument,signage --widths 1280,320 --axe`: no findings, no sideways scroll. Signage at 320 px and 200% text: 57 px too wide on every screen before the fix, then 19 px on Review, then none.

Still stopped by the usage limit, to be resumed: the five showcase sites, the living-things mascots, the Python service and parity port, Blackout and Exchange, the interface copy, the kit's README, the 3D scenes.

Not checked: forced-colours mode in a real browser, a screen reader by hand, hover states by eye. The labels inside drawings are in drawing units and do not grow with the text size; the same facts are written in the page.

### Sixth slice, same day: the 3D crisis in the game

- **The crisis in 3D** (`apps/web/src/three/`, wired in `screens/Crisis.tsx`). When the 3D view is chosen and the browser has WebGL2, the workbench shows the terraces, reservoir and compost store as a three.js scene (React Three Fiber) in place of the drawing. Crops appear only once the season runs. three.js loads as its own chunk only in that case; otherwise the SVG drawing stays. The canvas has the same text description as the drawing, and every control and reading stays in the panels.
- **The city in 3D is not built.** `three/WorldScene.tsx` is a stub that prints the description; the city screen keeps its SVG plan.
- **Showcase site 1** (`sites/01-reconstruction`) is committed as work in progress: a three.js scene driven by GSAP ScrollTrigger, from the ruined terraces to a top-down plan that turns green. It builds and runs with 0 page errors; part of its copy is out of date. GSAP is used only there; the game's spec does not ask for it.
- `e2e/shots.mjs --renderer 3d` captures screens in the 3D view.

Commands and results (clean `git archive HEAD` on the build machine):
- `pnpm check`: exit 0 (simulation 87, sites/shared 12, apps/web 126 passed and 1 skipped, research 31). Web build: built; `CrisisScene` is a separate 23 kB chunk.
- `node e2e/play.mjs --designs all`: `PASSED: 17 runs completed by keyboard with equal state hashes`, 0 page errors and 0 axe findings in every run, the 3D run included (software WebGL).
- `e2e/shots.mjs --states crisis-plan,crisis-outcome,retry-plan --designs instrument,notebook --widths 1280,390 --renderer 3d --axe`: no findings, no sideways scroll.

Work stopped at 16:25 at the owner's request. The parallel workers (3D city, the five sites, mascots, Python service, Blackout and Exchange, interface copy, kit README) are stopped; their unfinished files are uncommitted on disk.

### Seventh slice, same day: Exchange and Foundry are playable

- The Blackout and Exchange engines are in the registry (`96b0161`). Simulation tests: 154 passed.
- Exchange content moved from `content-staging/` into `content/`. It has a planning board, an SVG drawing and three lab benches (`2d5592b`).
- Synthetic evaluation rerun with `pnpm --filter @aftermath/research eval`: 75 authored cases, 20000 simulated learners, 1000 seeded plans; top-1 55/60, top-2 59/60. The fingerprint changed from d28cf7bf922a16f2 to 7c4690e12275fa2b because the content changed.
- Clean export of HEAD on the build machine: `pnpm check` exit 0 (154, 12, 126 + 1 skipped, 31), web build exit 0, `node e2e/play.mjs` PASSED 5 runs, 0 page errors, 0 axe findings, Harvest hashes unchanged.
- Foundry (Blackout) is playable the same way: grid board, one-line drawing, lab benches. Research eval after it: fingerprint 5844267d9dae65a9, top-1 55/60, top-2 59/60. Clean export check: same counts as above, walk PASSED 5 runs, 0 page errors, 0 axe findings.
- The untracked copy work in `apps/web/src/copy/` fails 2 of its own tests until it has words for the Foundry labs and states. It is not committed and nothing imports it yet.
- Not checked: the keyboard walk covers Harvest only, so no walk or axe run covers Exchange yet. The Exchange 3D view and its benches were not looked at in a browser.

### Eighth slice, same day: audit fixes

- Foundry planning described the first hour as planned, so the 3D view and the screen-reader text showed which loads would get power. While planning, its descriptions now state only the givens and the switches.
- New `packages/simulation/test/no-leak.test.ts`: for every scenario, one change to the plan may change only the object it names and the totals. It fails on the old Foundry engine and passes now.
- "Start over" after part of a run was seen now marks that attempt's evidence as assisted. A saved session with a wrong shape is refused.
- Site 1 is in the workspace, so `pnpm check` typechecks it. `content/index.ts` finds the JSON files with `import.meta.glob`. The kit README holds the contrast table, and its test runs again (no skipped tests).
- Clean export of HEAD on the build machine: `pnpm check` exit 0 (simulation 161, sites/shared 12, web 128, research 31), web build and site 1 build exit 0, `node e2e/play.mjs` PASSED 5 runs, 0 page errors, 0 axe findings.

### Ninth slice, same day: everything on disk is in the repository

- Committed the interface copy (`apps/web/src/copy/`), the Python service (`apps/api/`), its parity fixtures, the living mascots and showcase sites 2 to 5. Site 5 got its page (the film, captions, transcript and status list). The film's draft renders (`sites/05-film/film/out/`) stay out of git.
- The parity script ran Harvest on every scenario and stopped. It now records the initial hash for Harvest only, and the Python validator leaves the Blackout and Exchange engine checks to TypeScript.
- Sites 2 to 5 are in the workspace, so `pnpm check` runs their checks too.
- Clean export of HEAD on the build machine: `pnpm check` exit 0 (simulation 161, sites/shared 12, web 257, research 31, site 5 9). All six web builds exit 0. Python: `pytest` all passed, ruff and mypy clean, `export-parity.ts --check` current. `node e2e/play.mjs` PASSED 5 runs, 0 page errors, 0 axe findings.
- Not reviewed by eye: the Python service's own endpoints, sites 2 to 5 in a browser, and the film page.

### README, same day

- Added `README.md`: how to run the game, the tests, the Python port, the sites and the evaluation.
- Added six screenshots to it (`docs/screenshots/`), captured from the production build with `apps/web/e2e/shots.mjs --view` and the saved states of the keyboard walk.
- Its commands were run in a fresh clone on Linux with Node 26.15.0: `pnpm check` exit 0 (simulation 161, sites/shared 12, web 257, research 31, site 5 9), web build and all five site builds exit 0, `e2e` PASSED 5 runs, 0 axe findings. Python: 1576 passed, ruff and mypy clean.
- `export-parity.ts --check` reports `director.json` as stale on Node 26.15.0. The differences seen are in the last digit of `entropyBits`; it was current on Node 22.24.0. The fixture was left as it is.
- `apps/api` has no HTTP app or entry point yet, only settings, errors, the database layer and migrations.

### Not done yet

- The 3D view of the city and the crisis in the game.
- Saving to the service. Progress is kept in the browser only.
- Integration of everything listed above.
- Accessibility audit beyond the automated checks, deployment.
- No human study has been run. There are no learner results of any kind.

### Next

1. Build the 3D city (`three/WorldScene.tsx`) and wire it into the city screen as the crisis is.
2. Review and integrate the parallel work as it lands, rerunning every check.
3. Pick a default design with the owner.
4. Exchange and Foundry walks in `e2e/play.mjs`, then the Python parity tests and saving to the service.

## 26 Dec 2026

### Audit and roadmap

- Compared `AFTERMATH_COMPLETE_DEVELOPMENT_PLAN.md` with the code and wrote `IMPLEMENTATION_ROADMAP.md`: what works, what is missing, and the steps with gates. No game code changed.
- Baseline at `c482c47` on Linux, Node 26.15.0: `pnpm check` exit 0 (simulation 161, sites/shared 12, web 257, research 31, site 5 9). Web build passed. `node apps/web/e2e/play.mjs` PASSED 5 runs, 0 page errors, 0 axe findings, Harvest hashes unchanged. In `apps/api`: `pytest` passed, `ruff check` and `mypy src` clean. `export-parity.ts --check` was not run.
- Found: Foundry and Exchange show labelled stand-in blocks in the 3D view; the Read aloud setting does nothing; Nexus is counted in the restored total but cannot be played; the walk rewrites the tracked files in `e2e/states/` on every run (restored afterwards).
- The older "Not done yet" and "Next" lists above are out of date: the Harvest crisis is in 3D. The next step is step 0 of the roadmap.

### Step 0: a baseline that is safe to build on

- `apps/web/e2e/play.mjs` now plays Fields, Foundry and Exchange, each in the structured view, the 3D view and at 320 px; Fields also at 200% text and with the lab bar. In each district the first plan holds one misconception, and the walk checks that Archive offers the matching lab.
- Runs play side by side (`--jobs`, default 4), each worker in its own browser. Tracked files change only with `--save-states`.
- Axe runs in its single-page mode. A page with three planted faults gave the same three findings in both modes. The game has no iframes, which that mode does not cover.
- `check:parity` accepts a difference of up to 1e-12 in a fraction, because `Math.log2` differs in its last digit between Node 22 and 26. Integers, strings and hashes must still match exactly. The fixtures did not change.
- CI: a parity check, a job for the Python tests, ruff and mypy, and `--strict` on the walk. The new CI jobs have not run yet: nothing is pushed.
- Screens: Nexus is out of the restored count (now "of 3"), the Read aloud switch is removed until it works, and an unfinished Foundry or Exchange no longer offers "the drought season".
- Docs: `docs/implementation-audit.md`, `docs/visual-bible.md`, README test section.

Commands and results (working tree, Linux, Node 26.15.0):
- `pnpm check` exit 0 (simulation 161, sites/shared 12, web 257, research 31, site 5 9). `check:parity` exit 0. Web build exit 0. In `apps/api`: `pytest`, `ruff check`, `mypy src` exit 0.
- `node apps/web/e2e/play.mjs --strict`: PASSED 11 runs in 3 districts, 0 page errors, 0 axe findings, about 77 s. Harvest hashes unchanged.

Known, not fixed: Foundry and Exchange still say "season" in shared headings; their 3D views are stand-in blocks until steps 6 and 8.

Next: step 1, the shared session version 2.

### Step 1: the shared session, version 2

- The session holds the object in focus, readings and claims (`apps/web/src/game/session.ts`), with store actions `select`, `takeReadings` and `claim`. No screen uses them yet; that is steps 2 and 4.
- Taking a reading does not send a command to the engine, so notes never change a state hash or the learner evidence.
- Saves: version 1 is migrated, each Echo fork is checked by hash, and a fork that fails is dropped without losing the session. The storage key keeps its old name.
- `packages/simulation/src/objects.ts`: one list of objects with their measurements and valid commands. A test sends every offered command to the engine.
- `content/causes/`: 12 causes (4 for a terrace, 4 for a load, 4 for a good), written by hand. They are loaded beside the content bundle, so the Python port and its fixtures are unchanged. Nothing judges a claim yet.

Commands and results (working tree, Node 26.15.0):
- `pnpm check` exit 0 (simulation 169, sites/shared 12, web 265, research 31, site 5 9); content valid with 12 causes. `check:parity`, web build and `pytest` exit 0.
- `node apps/web/e2e/play.mjs --strict`: PASSED 11 runs, 0 page errors, 0 axe findings, all hashes as in step 0.
- `shots.mjs --states echo-compare,mirror`: the version 1 saves in `e2e/states/` open in the browser.

Next: step 2, the game shell.

### 26 December: roadmap step 2, the game shell

Harvest in 3D now fills the window (`CrisisShell.tsx`), with one panel at a time over it and the season controls under it. The old page is the Notebook. Both are made of the same parts, and changing view in the middle of a plan changes no state. Foundry and Exchange use the Notebook until their scenes exist. The design lab bar appears only with `?lab=open`.

```
pnpm check                                          # exit 0; 493 tests (simulation 169, web 272, research 31, sites 12 + 9)
pnpm --filter @aftermath/simulation check:parity    # exit 0
pnpm --filter @aftermath/web build                  # exit 0
node apps/web/e2e/play.mjs --strict                 # PASSED: 13 runs, 0 page errors, 0 axe findings, 109 s
node apps/web/e2e/shell.mjs                         # PASSED: mouse at 1280 px, touch at 390 px
uv run --no-sync pytest -q; uv run --no-sync ruff check .   # in apps/api: pass
```

New runs: Fields in 3D at 390 px and at 200% text. All seven Fields runs, old and new, end with the same hashes: harvest#1=8a24c0092baee20d, harvest-retry#1=6be8dad289150453.

Found and fixed on the way: a crash when an object was picked (an effect returned a value that React took for a cleanup function); name plates piled up above the phone sheet; 200% text on a wide window had almost no scene left.

Not checked: a real phone, a real graphics card (the browser runs draw in software), a screen reader, and the changed CI file, which runs only after a push.

Next: step 3, the Harvest world.

### 26 December: roadmap step 3, the Harvest world

The scene now shows the harvest itself: crates on a dock, with a post at the goal. Soil darkens where it is watered, and a crop that will fall short is shorter and drier. The settlement, road, water tower and reeds are scenery. In 3D "Run the season" plays step by step, with Pause, Fast and Run to the end.

```
pnpm check                                          # exit 0; 500 tests (simulation 169, web 279, research 31, sites 12 + 9)
pnpm --filter @aftermath/simulation check:parity    # exit 0
pnpm --filter @aftermath/web build                  # exit 0
node apps/web/e2e/play.mjs --strict --jobs 5        # PASSED: 13 runs, same hashes as before, 0 page errors, 0 axe findings, 104 s
node apps/web/e2e/shell.mjs                         # PASSED, now with pausing and going on
node apps/web/e2e/contact.mjs                       # the comparison picture; looked at, the two plans differ at steps 0, 5 and 10
```

Changed outside the scene: Echo shows a season as one entry however many steps it was played in. No Python changed, so pytest was not rerun after step 2.

Not checked: how smoothly it runs on a real graphics card. In the review page (`?scene`), which is not part of the game, the "Turn view" label is cut off.

Next: step 4, the Archive journal, claims and Basin.

### 26 December: roadmap step 4, the journal, claims and Basin (Harvest)

A learner can take readings from an object, claim what holds a terrace back, cite the readings that show it, and revise. Archive answers only from the cited readings: a guess, not enough to check, not supported, more than one cause fits, or supported. Basin marks each flow as observed, inferred or uncertain. Both are in the scene and in the Notebook.

```
pnpm check                                          # exit 0; 516 tests (simulation 183, web 281, research 31, sites 12 + 9)
pnpm --filter @aftermath/simulation check:parity    # exit 0, after the parity data was exported again for the new signal
uv run --no-sync pytest -q; ruff check .; mypy .    # in apps/api: pass; no Python code changed
pnpm eval; pnpm report                              # in research/: fingerprint 7f030635894348f9
node apps/web/e2e/play.mjs --strict                 # PASSED: all 13 runs, in three parts (--only); same hashes, 0 page errors, 0 axe findings
node apps/web/e2e/shell.mjs                         # PASSED: the three verdicts in both views by mouse and touch, and a lab opened from the scene
```

**What the new signal does to the synthetic evaluation.** The 75 authored cases make no claims, and their results did not change. For the 20,000 simulated learners, after the crisis signals (four before, five now):

| | Before | Now |
| --- | --- | --- |
| Right explanation ranked first | 54.1% | 56.6% |
| Brier score, lower is better | 0.588 | 0.567 |
| Calibration error, lower is better | 0.0065 | 0.0112 |

These learners are drawn from the model's own tables, so this shows that the signal is wired in. It is not evidence about people.

Not done: Foundry and Exchange have no journal until their scenes are built (steps 6 and 8). The Foundry and Exchange walks ran before the last three small journal fixes, which those districts do not show.

Next: step 5, Echo in the world.

### 26 December: roadmap step 5, Echo in the world. Checkpoint A

Echo shows either timeline in one picture, at any step of the season, and marks the objects that differ. It works in all three districts and in both views.

```
pnpm check                                          # exit 0; 519 tests (simulation 183, web 284, research 31, sites 12 + 9)
pnpm --filter @aftermath/web build                  # exit 0
node apps/web/e2e/play.mjs --strict --jobs 5        # PASSED: 13 runs, each now switching timelines and scrubbing; same hashes, 0 page errors, 0 axe findings
node apps/web/e2e/shell.mjs                         # PASSED
```

After that walk only the capital letter in "Show your season" changed.

Not checked at Checkpoint A: a real phone, a real graphics card, a screen reader, and the CI jobs, which run only after a push. The reload is tested on the saved data, not in a browser for this step.

Next: step 6, Foundry in 3D.

### 26 December: roadmap step 6, Foundry in 3D

Both nights play in the 3D shell: ducts as wide as their lines, lit bands for power, a broken line, the spare link, stores that empty and windows that light. Readings, claims, Basin and Echo work there too. A Foundry claim can cite readings from other objects, because what darkens a load is often a line further back.

```
pnpm check                                          # exit 0; 531 tests (simulation 189, web 290, research 31, sites 12 + 9)
pnpm --filter @aftermath/simulation exec tsx scripts/export-parity.ts   # parity data exported again for the new signal
uv run --no-sync pytest -q; ruff check .; mypy .    # in apps/api: pass
pnpm eval; pnpm report                              # in research/: fingerprint d87ed36880197149
node apps/web/e2e/play.mjs --strict --jobs 6        # PASSED: 14 runs (new: foundry-3d-phone), same hashes, 0 page errors, 0 axe findings
node apps/web/e2e/shell.mjs                         # PASSED: every Foundry object picked by mouse and by touch, and a night played
```

After that walk the spare link's name moved clear of the battery line; the 3D Foundry runs and `shell.mjs` were repeated and pass.

In the synthetic evaluation the authored cases and the simulated Harvest learners did not change. Only the sensitivity runs moved: with likelihood tables changed by up to 50%, the leading explanation changes in 11.3% of pairs (10.9% before).

Not checked: a real phone, a real graphics card, a screen reader, CI.

Next: step 7, the city and the opening.

### 26 December: roadmap step 7, the city and the opening. Checkpoint B

The city is in 3D: each district is ruined, partly working or restored, as its milestones say. The opening moves the camera through the same city, one position per caption. Entering a district travels there first. The Notebook view keeps the drawn plan.

```
pnpm check                                          # exit 0; 537 tests (simulation 189, web 296, research 31, sites 12 + 9)
pnpm --filter @aftermath/web build                  # exit 0
node apps/web/e2e/play.mjs --strict --jobs 5        # PASSED: 15 runs (new: foundry-after-fields), same hashes, 0 page errors, 0 axe findings
node apps/web/e2e/shell.mjs                         # PASSED: also picks and enters districts in the city by mouse and by touch
```

One combined run with 13 browsers at once failed twice: a 5 s unit test timed out and a "Pause" press came too late. Both passed when repeated without that load. `shell.mjs` now uses a small pool of browsers and should run without other heavy work.

The Harvest half of the gate starts from the saved end of the Harvest walk (`e2e/states/city-restored.json`), not from one browser session that plays both.

Not checked at Checkpoint B: a real phone, a real graphics card, a screen reader, CI.

Next: step 8, Exchange in 3D and read aloud.

### 26 December: roadmap step 8, Exchange in 3D and read aloud

All three districts now play in 3D with the same shell, journal, Basin and Echo. The labelled stand-in blocks are gone.

```
pnpm check                                          # exit 0; 548 tests (simulation 194, web 302, research 31, sites 12 + 9)
pnpm --filter @aftermath/simulation check:parity    # exit 0, after exporting again for the new signal
uv run --no-sync pytest -q; ruff check .; mypy .    # in apps/api: pass
pnpm eval; pnpm report                              # in research/: fingerprint baad1eff23290701
node apps/web/e2e/play.mjs --strict --jobs 5        # PASSED: 16 runs (new: exchange-3d-phone), same hashes, 0 page errors, 0 axe findings
node apps/web/e2e/shell.mjs                         # PASSED: also Exchange by mouse and touch, and the read-aloud button
```

One heavy unit test (300 random plans per scenario) hit its 5 s limit twice while browsers were running beside it. The limit for the simulation package is now 30 s, and `shell.mjs` starts at most half as many browsers as there are cores, so that smaller CI machines are not starved.

Read aloud is tested with a recorder in place of the voice: what is said, that nothing is said before the button is pressed, and that it stops. Nobody has listened to a real voice yet.

Not checked: a real phone, a real graphics card, a screen reader, CI.

Next: step 9, accessibility verification.

### 26 December: roadmap steps 9 and 10, the parts a machine can check

```
node apps/web/e2e/modes.mjs      # PASSED: 96 screens (12 screens, 8 modes), 56 s
node apps/web/e2e/faults.mjs     # PASSED: lost graphics context, missing scene code, 3 damaged saves, a page closed mid-run, 12 trips between scenes
```

Two defects found and fixed:
- If a scene's code did not load, the whole screen went blank. The drawing now takes its place, with a sentence saying so.
- At 320 px the city picture stayed stuck and covered the list of districts. `modes.mjs` now fails when a focused control is covered; it was run on the old build to see that it does.

Measured in this build, by counting WebGL calls and files, not by timing:

| | Draw calls for one change of view | Triangles |
| --- | --- | --- |
| City | 14 | 18,996 |
| Fields | 14 | 38,014 |
| Foundry | 21 | 22,240 |
| Exchange | 12 | 14,922 |

The page is 0.92 MB before a scene and 1.96 MB with one, uncompressed; the scripts are about 445 kB with gzip, of which three.js and its React binding are about 250 kB. The heap was 16 MB after 4 trips between city and crisis and 16 MB after 12.

Both scripts run in CI after the next push. No frame rate was measured: this machine draws in software in these tests.

Still open, and they need a person: a screen reader, a real voice for read aloud, frame rate on a laptop and a phone.

Next: step 11, release.

### 26 December: roadmap step 11, release preparation

In a fresh local clone of 524ccaf:

```
pnpm install --frozen-lockfile --prefer-offline
pnpm --filter @aftermath/web build
pnpm check                                       # 548 tests pass
node apps/web/e2e/play.mjs --strict --jobs 5     # PASSED: 16 runs, equal state hashes
node apps/web/e2e/shell.mjs                      # PASSED
```

A first attempt at the clone failed because `/tmp` was full; the run above is the second. In the working tree, the parity check, pytest, ruff and mypy pass.

Written: `docs/acceptance.md`, `docs/demo.md`, `docs/submission.md` (draft), and new README screenshots. `main` was pushed with the user's approval.

Next, for a person: screen reader, frame rate on real devices, licence, host and deployment, demo recording.

### 26 December: licence, GitHub Pages, and a check that measured too early

- MIT licence for Aftermath's own work; the build carries the licence texts of its libraries and typefaces.
- CI publishes the build to <https://tah00r.github.io/aftermath/> after every check passes. `e2e/live.mjs` tests an address.
- The first deployment was stopped by CI: `shell.mjs` picked nothing in Foundry on desktop. The canvas is 300 x 150 px for a moment before it is fitted to the window, and the check had measured it then. It now waits. The game was not at fault.
- At the user's request, the co-author line was removed from 13 commits, so their ids changed. The files did not.

CI passed on 02d569e and published the game. `node apps/web/e2e/live.mjs https://tah00r.github.io/aftermath/` passes from this machine too: all three 3D scenes open, a season runs, and it is there after a reload.

### 29 December: Phase 3, the 3D world as lit, textured miniatures

The scenes were flat-shaded, untextured dioramas. They now render as lit, textured miniatures. The simulation, the
Notebook mode and every action are unchanged; the state hashes of all 16 play runs are the same as before.

- Light: ACES tone mapping, sky light from two CC0 HDR panoramas (Poly Haven), soft PCF shadows (4096 px on full).
- Film pass on full quality (`src/three/post.tsx`): ambient occlusion from depth, bloom (strong only at night),
  a light tilt-shift on wide screens, grading, SMAA. Name plates are drawn after it, on their own layer, so they
  stay sharp and are still picked by mouse and touch.
- Surfaces (`src/three/surfaces.ts`): 13 CC0 ambientCG textures in three strips. Each surface takes the layer of
  the nearest palette tone, projected from three sides (no UVs needed), with weathering on upright faces. The
  colour still carries the state. The ground is a smooth mesh that blends grass, dirt, gravel and rock.
- Trees, shrubs and rocks: a kit made in Blender from code (`tools/blender/kit.py`, bpy 5.3.1 on the build
  machine), with low-detail models for far and small trees. Woods grow around every site and keep off the side
  the camera looks from.
- Software WebGL (SwiftShader, llvmpipe) now defaults to the light setting. CI's first two runs of this work
  failed: on its two-core software renderer, fields-3d took 325 s, then 284 s, and focus checks timed out.
  The game state was correct (equal hashes). Light is now really light: no textures are fetched, the shaders
  are built without texture work, and there is no sky panorama, film pass or shadow. fields-3d takes 24 s on
  the build machine (63 s before this phase). `?quality=full` in the address forces the full setting for
  screenshots and films.
- `e2e/scenes.mjs` photographs each scene; `e2e/reel.mjs` records smooth clips on a virtual clock (each frame
  is drawn, captured through DevTools, then the clock moves on), so software rendering gives 30 fps video.
- Water: on the full setting it is dark, rippled in place and a strong mirror of the sky. The light setting
  keeps the plain, lighter tone, because it has no sky to mirror.

```
pnpm check                                   # pass (302 web tests and the rest)
node apps/web/e2e/play.mjs --strict --jobs 5 # PASSED: 16 runs, equal state hashes (86 s with the light default)
node apps/web/e2e/shell.mjs                  # PASSED: every object picked by mouse and touch
node apps/web/e2e/modes.mjs                  # PASSED: 96 screens in 8 modes
node apps/web/e2e/faults.mjs                 # PASSED. Full quality: at most 764k triangles (Fields), 724k (Foundry),
                                             # 436k (Exchange). Light: 510k (city), 137k, 176k, 119k.
```

GitHub CI passed for `d868b1a` (the check job took 7.5 min; the two runs before it failed), and Pages deployed.
`node apps/web/e2e/live.mjs https://tah00r.github.io/aftermath/` PASSED, and every 3D asset is served (HTTP 200).

A launch film (81 s, 1080p60, a synthetic voice) was made with the launch-film skill from six `reel.mjs` clips and
real screenshots. It stays out of git (`.local/films/aftermath/film.mp4`). Its numbers come from the game: the
1,800 kg goal, 1,468 kg from the equal-shares run shown in Echo, and seven explanations weighed by Archive.

Not checked: frame rate on a real laptop or phone GPU, and how the film sounds (it needs a person to listen).
The city page in 3D now works like a crisis screen on a wide window: the map fills the screen, the title floats
at the top left and the district list down the right side, and the camera frames what they leave (World.tsx
measures both). Narrow windows, large text sizes and the 2D plan keep the page layout. After this change, on the
build machine: `pnpm check` pass (302 web tests), `play.mjs --strict --jobs 2` PASSED with equal hashes,
`shell.mjs` PASSED (every district picked by mouse and by finger), `modes.mjs` PASSED (96 screens, no focus
covered), `faults.mjs` PASSED.

### 29 December: a game to look at and to play, and the rest of the upgrade plan

- Models: about 50 CC0 buildings, foods, vehicles and props by Kay Lousberg (KayKit), packed into one 1.8 MB file
  by `tools/assets/pack_models.py`. Credited in About, the README and `public/assets/NOTICE.md`.
- Interface: new look (night blue, cream and gold; rounded, raised buttons). The world fills the crisis screen, with a
  mission card, a line that says what to do next, a numbered tool bar and one large run button. Sliders for amounts.
  WASD, Q, E, Space and number keys. On phones, one row of tools and a sheet from below.
- Simpler words: Mission, Plan, Hint, Flow map, Rewind (was Echo), My progress (was Mirror). Claims are optional.
- Help: Guide me, Hints when I ask, or Leave me to it. Sound made in code, off by default.
- The finale in the Nexus and practice crises with other numbers: `docs/CITY_SYSTEM.md`.
- 3D apparatus in all nine lab benches, search and filter over readings, a map of the ideas, a session file to save,
  and the two versions for the pilot (`?pilot=adaptive`, `?pilot=static`).
- Found by the checks and fixed: the flat city map said "Not open" after the finale; the words shown when the 3D view
  stops covered the tools; thin power lines were hard to tap on a phone; the step bar was too wide at 320 px with
  200% text.

```
pnpm check                                        # pass (315 web, 220 simulation, 31 research and the site tests)
pnpm --filter @aftermath/simulation check:parity  # all fixtures current
node apps/web/e2e/play.mjs --strict ...           # PASSED in parts: 17 walks and the notebook design, equal hashes, 0 axe findings
node apps/web/e2e/shell.mjs                       # PASSED: mouse and touch
node apps/web/e2e/modes.mjs                       # PASSED in parts: 96 screens in 8 modes
node apps/web/e2e/faults.mjs                      # PASSED
cd apps/api && uv run pytest -q && uv run ruff check . && uv run mypy src   # pass
pnpm --filter @aftermath/research eval            # same scores as before
```

**Demo film and slides.** `e2e/demo.mjs` plays the game by script and records it: 2 min 45 s, 1080p, captions, no sound
(`docs/demo.md`). The film stays out of git, in `apps/web/shots/demo/`. A deck of 24 slides explains the whole project,
with the film in it; it is a private Claude artifact. Watching the film showed the close button over the words "goals
met" in the results panel: fixed. After that fix:

```
pnpm check                                   # pass (315 web, 220 simulation, 31 research and the site tests)
node apps/web/e2e/play.mjs --strict          # PASSED in parts: 16 walks in the three districts, equal hashes
node apps/web/e2e/shell.mjs                  # PASSED
node apps/web/e2e/modes.mjs                  # PASSED in parts: 96 screens in 8 modes
```

`modes.mjs --only` with a wrong name used to pass with 0 screens; it now stops with an error. `reel.mjs` now turns
the view with the buttons, as its slider is gone; no full clip has been filmed with it since.

**The intro.** Before the player wakes up, a 45 s film in the 3D city shows how it fell: drought in the Fields, a power
line in the Foundry, the empty market, then the whole city. It is the same loop the finale repairs. It comes after the
access settings, has captions, a pause and a way past it, and never flashes. With reduced motion it is seven stills moved
on by hand; in the Notebook it is a short text. Code: `screens/Fall.tsx`, `fallStory.ts`, `three/FallScene.tsx`;
`e2e/intro.mjs` films it. The dust is drawn in code, so there are no new assets.
`pnpm test` in apps/web: 318 pass. `play.mjs --strict` (16 walks), `modes.mjs` (96 screens), `shell.mjs` and `faults.mjs`: PASSED.

**Logo.** The mark in the game (the Therefore finalist in `brand/logo`) now has finished files in `brand/logo/site`, and the
site has a favicon, a touch icon and a picture for shared links. No trademark search has been done.

Not done: Hindi (optional; it needs a reviewer who reads it). Needs a person: a screen reader, frame rate on real
devices, how the sound and read aloud sound, the pilot. The five other designs of the design lab
were not walked again after the new look.

### 29 December: realism pass (branch `realism`, then `main` on both remotes)

A list of game-lighting steps written for a snowy racing game, applied where they fit these scenes. Everything
here is on the full setting only; the light setting, which CI and slow devices use, is unchanged.

- Evening light. The day sky is now an evening panorama (Poly Haven, `belfast_sunset_puresky`, CC0). It lights
  the scene and stands behind it, turned so that its sun (found as the brightest column when it loads) stands
  where the one warm orange sun light comes from: 16 degrees up, at the right of the views. Not ahead of the
  camera as the list asks: from there each terrace wall shades the bed in front of it, and the beds show how the
  crops are doing. No fill light once the panorama has arrived; the sky gives a cool shade.
- Light in the air (`AirPass`, post.tsx): for each pixel 30 steps from the camera through thin haze and a low,
  uneven mist. Each step takes sunlight where the sun's shadow map says the sun reaches, so trees throw shafts,
  plus sky light; far things take the sky's colour, warmer towards the sun. Half size, jittered, then blended in
  with a depth-aware blur. It replaces the linear fog on full.
- Leaves glow at their edges when the sun is behind them (a cheap stand-in for light scattered inside them),
  never in shade. Seen when the view is turned towards the sun.
- The grade, last: the ACES curve three.js uses, cool shade and slightly warm light, darker corners, a faint colour
  shift at the edges of the lens, fine grain that changes with every picture, then sRGB once. Bloom stays before
  it, on the linear picture. The tilt-shift blur is gone: it made the scenes read as models.
- Surface textures use 16x anisotropic filtering (three.js caps it at what the GPU allows).
- Greenery: grass tufts (twelve blades each, pale at the tip and dark at the root, lit like the ground under them,
  in patches of lush, green, olive and dry grass), ferns at the edges of the woods, wildflowers (amber, white and
  mauve) in open meadows, weeds on the abandoned terrace shelves, and denser woods: trees where there were
  shrubs, shrubs where there was open grass. One instanced draw for each kind. The light setting neither makes
  nor draws the cover, and draws fewer shrubs than before, so its cost went down: city 450k triangles (was 510k), Fields 145k (was
  153k), Foundry 173k (was 186k), Exchange 118k (was 128k).
- Left out, because the scenes already have them or have nothing they apply to: noise on the ground (the land
  is already fbm noise and every prop stands on the same height function), normal and roughness maps made in
  code (the CC0 photo maps are there, read from three sides), GTAOPass (not in three.js 0.188; the scenes have
  their own occlusion pass), a planar mirror (the only water is a small reservoir seen from above, which the
  sky panorama already mirrors), snow thrown by wheels, motion blur and the speed camera (nothing drives, and
  the camera mostly stands still).

Pictures before and after: `apps/web/shots/realism/` (not in git; made with `e2e/scenes.mjs` on the build
machine, software WebGL, so they show the look, not the frame rate).

### 29 December: audit fixes, memory and caching

An audit of the whole repository (the 3D code by me, the rest by one helper), then fixes for every finding that
had a concrete case.

- Old renderers stayed in memory. Each scene has its own canvas, and three.js leaves a listener on each shared
  geometry, material and texture that a renderer draws. The shared ones live for the whole visit, so each trip
  between scenes kept the old renderer and its WebGL context. Chrome's object count after forced garbage
  collection: 11 contexts after 8 trips before the fix, 1 after it, on both settings. `release()` in `stage.tsx`
  frees what a scene drew when its canvas goes. `faults.mjs` now fails above 2 contexts after 12 trips.
- The post-processing passes were not freed when the composer was made again.
- A failed download of the models, the kit, a sky or the textures was kept for the whole visit. A later scene
  now tries again.
- A second line set the texture filtering back to 8x. It is now 16x.
- Game: a practice check took away "Used in a new problem" on the concept map; a save that this version cannot
  open was written over at the next change (now it is kept as `aftermath.session.v1.unrestored`, and the landing
  page says so); an older tab wrote its session over progress made in a newer one (now it reloads when another
  tab saves; `faults.mjs` checks it); labs opened from a practice season counted as evidence; the landing page
  said "3 of 4 districts restored" when all four were; sound off left the audio clock running.
- `apps/api`: a rollback after SQLite had already rolled back hid the first error. No service uses it yet.
- Caching: the city's scenery and terrain are the same on every visit, so they are built once. With the ground
  cover, each return to the city spent about 65 ms and 12 ms on them (Node, on this box). The crisis scenes still
  build theirs, because their layout comes from the crisis: Fields takes 28 ms on the full setting and 4 ms on
  the light one, which skips the cover.
- GitHub CI for `afb39c6` passed, and Pages deployed. The check job took 17 min 49 s; the one before took
  10 min 17 s. Every step was slower, the unit tests and the browser install too, which this change does not
  touch, so most of it looks like a slower runner; the runs before it already took 223 to 406 s for the same
  keyboard runs.
- Not changed: `apps/web/src/copy/` is used by no screen yet, as IMPLEMENTATION_ROADMAP.md plans.

```
# on the build machine, this state
pnpm check                                    # exit 0: web 320 tests, simulation 220, film 9, shared 12, research 31
node apps/web/e2e/play.mjs --strict --jobs 2  # PASSED: 17 runs in 3 districts by keyboard, equal state hashes
node apps/web/e2e/shell.mjs                   # PASSED: the shell works with a mouse and with a finger
node apps/web/e2e/modes.mjs                   # PASSED: 96 screens in 8 modes
node apps/web/e2e/faults.mjs                  # PASSED, with the context and two-tab checks
(cd apps/api && uv run pytest -q)             # 76 passed
```

### 29 December: two films, and the README pictures again

- Two films made with the launch-film skill and rendered on the build machine at 1080p60: a launch film in the
  YC format (82.1 s, -14.1 LUFS) and a short documentary (86.4 s, -14.0 LUFS). Copies at 1080p30 (H.264, CRF 31,
  9.4 MB and 10.6 MB) are in `docs/film` with posters, captions, transcripts, the sources and the picture credits.
  CI copies `docs/film` into the Pages site, so the README links play in the browser.
- Checking the words against the sources changed three lines before release. The blackout report says the trees
  grew too tall, "not because the lines sagged into short trees", so the film now says the lines "touched trees
  that had grown too tall". The two satellite pictures carry their real dates (NOAA, 13 August is the night
  before). The engine shows that with equal shares only Lowland C is short of water (334 of 500 L), so "the
  lowland dries out first" became "the lowland runs short of water".
- All 11 README pictures are new, on the full setting: evening light, grass and the denser woods. The Nexus
  picture is the real run now, not the practice run. `shots.mjs` gained `--quality`, `--press` (press buttons by
  name, for example to close a panel) and `--wait` for this.

```
# from .local/films (git-ignored), with the skill at ~/.claude/skills/launch-film
launch.py render aftermath-yc     # 82.1 s, 1920x1080 60 fps, 97% of the words understood by a listener model
launch.py render aftermath-doc    # 86.4 s, 1920x1080 60 fps, 99%
# shots, on the build machine, for example the Foundry picture:
node apps/web/e2e/shots.mjs --states city-restored --widths 1440 --view --renderer 3d --quality full \
  --press "Enter Foundry|Close mission" --out apps/web/shots/readme2
```

GitHub's file view has no player for an mp4, only "View raw", so the README posters link to the Pages copy,
which browsers play. Not checked: how the films sound (a person must listen).
