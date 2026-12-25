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

### Not done yet

- Python API and persistence; the parity port.
- The playable app (3D and structured DOM renderers), labs, Echo, Mirror, Nexus, Archive UI.
- Blackout and Exchange reducers and content.
- Evaluation harness, accessibility audit, deployment.
- No human study has been run. There are no learner results of any kind.

### Next

1. Python port with parity fixtures, then the FastAPI service.
2. `apps/web`: structured DOM Harvest first, then the 3D view on the same store.
