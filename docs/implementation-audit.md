# Implementation audit

Step 0 of [IMPLEMENTATION_ROADMAP.md](../IMPLEMENTATION_ROADMAP.md). The first two sections record the repository as it was at commit `c482c47` on 26 December 2026, before any change. The last section lists what step 0 changed. Later steps are recorded in `PROGRESS.md`.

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

## 3. Changed by step 0

- Foundry and Exchange have browser walks in both views and at 320 px.
- Nexus no longer counts towards the restored total, and is marked "Not in this version".
- The Read aloud switch is removed until the feature exists. The preference stays in the save format.
- The other gaps in the table are still open.
