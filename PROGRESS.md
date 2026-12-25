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

### In progress and not yet verified

Work handed to parallel builders on the afternoon of 25 Dec. None of it is counted as done until it has been reviewed and its checks have been rerun here.

- Five showcase site variations under `sites/`.
- Mascot candidates (two families of ten) and logo candidates (three tracks) under `brand/`.
- The Python service and the cross-language parity port under `apps/api`.
- Blackout and Exchange reducers and curricula, staged in `content-staging/`.
- The game's interface kit, the screen-by-screen UX and interface copy, and the 3D scenes under `apps/web`.
- The synthetic evaluation harness and the research protocol under `research/` and `docs/evaluation/`.

### Not done yet

- The game's screens. The store and the rules exist; nothing is playable in a browser yet.
- Integration of everything listed above.
- Accessibility audit, CI, deployment, README.
- No human study has been run. There are no learner results of any kind.

### Next

1. Build the game's screens on the store, structured view first, then the 3D view on the same commands.
2. Review and integrate the parallel work as it lands, rerunning every check.
3. Parity tests between the TypeScript engine and the Python port.
