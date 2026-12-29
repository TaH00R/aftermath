# Acceptance

The 18 rows of the development plan's test matrix, on 29 December 2026. "Passed" means the named check ran and passed on this commit's code. Commands and results are in [PROGRESS.md](../PROGRESS.md).

| Test | Status | Evidence |
| --- | --- | --- |
| Opening | Passed | The walk goes through access settings, then the opening, and skips it. Each caption has a camera position and waits for the player; reduced motion cuts (`modes.mjs`, `awakening`) |
| Scene | Passed | `shell.mjs` picks every object of Foundry and Exchange, the three terraces of Harvest and all four districts, by mouse at 1280 px and by touch at 390 px; it also turns, closes in and resets |
| Evidence | Passed | Both views take readings through one function; `session.test.ts` "readings and claims"; the walk compares evidence between views |
| Hypothesis | Passed | `claims.test.ts` covers supported, unsupported, ambiguous and incomplete claims in all three crises; `shell.mjs` revises a claim through three verdicts in both views |
| Experiment | Passed | The walk locks a prediction and opens the bench in one lab per district; every lab has a bench (`coverage.test.ts`) |
| Intervention | Passed | Refused actions return the same state (`session.test.ts`); leaving a refused amount says so (`shell.mjs`) |
| Simulation | Passed | Conservation and bounds over 300 random plans per scenario; step and run agree; pause (`shell.mjs`). The Python port reproduces the exported fixtures |
| Recovery | Passed | View tests compare every drawn number with the state after each step; the city is checked after a restored district |
| Rewind (Echo) | Passed | `session.test.ts` "Echo in the world": same up to the fork, original untouched, survives a reload |
| Intelligence | Passed | Scripted learners get different next steps; thin evidence abstains; access settings are not evidence for the model (the chosen view only filters which activities are suggested) |
| Transfer | Passed | A second attempt with other numbers and problems in another setting; no hint of the shared idea before the review |
| Accessibility | **Partly** | Keyboard, scaling, contrast, reduced motion and markup pass. Sound is off by default and repeats only what is on the screen. **No screen reader has been used** |
| Mode parity | Passed | 17 walks: equal state hashes and equal evidence in both views |
| Persistence | Passed | Continue, new game and confirmed reset; a version 1 save is upgraded with nothing lost |
| Resilience | Passed | `faults.mjs` and `modes.mjs` (no WebGL). Light quality is a setting |
| Content | Passed | `pnpm validate:content`: references, units, actions and cause tests. All three released districts play to the end |
| Production | Passed | A fresh clone installs, builds, passes every test and plays. CI passed and published <https://tah00r.github.io/aftermath/>; `live.mjs` opens every district there and runs a season |
| Evaluation | Passed | [Protocol](evaluation/protocol.md), [model card](evaluation/model-card.md) and [synthetic results](evaluation/synthetic.md). No person has taken part, and no effect on learning is claimed |

## The release gates of the upgrade plan

Section 11 of [AFTERMATH_UPGRADE_PLAN.md](../AFTERMATH_UPGRADE_PLAN.md).

| Gate | Status | Evidence |
| --- | --- | --- |
| Visual consistency | Passed by eye | [Screenshots](screenshots) of every named screen, looked at on desktop and phone sizes |
| 3D functionality | Passed | `shell.mjs` |
| City systems | Passed | [CITY_SYSTEM.md](CITY_SYSTEM.md), `nexus.test.ts`; the `whole-game` walk opens and restores the Nexus |
| Variants | Passed | `variants.test.ts` solves all 72 practice crises |
| Echo | Passed | `session.test.ts`; also with settings changed in the middle of a run |
| Diagnosis | Passed | As above. The finale and practice add no evidence |
| Learning | Passed | Transfer problems with a fixed rule for each answer |
| Accessibility | **Partly** | No screen reader has been used |
| Parity | Passed | Equal hashes and evidence in both views |
| Performance | **Partly** | Draw calls, triangles, bytes and memory are measured (`faults.mjs`). **Frame rate on a real device is not** |
| Reliability | Passed | [PROGRESS.md](../PROGRESS.md) |
| Evaluation | Passed | Synthetic results only. **No pilot has been run** |
| Deployment | See PROGRESS.md | `live.mjs` tests the published address after a deployment |
| Scope | Passed | Hindi (optional in the plan) was not done: it needs a reviewer who reads it |

## Open, and only a person can close them

1. Play one crisis with a screen reader (Orca or NVDA).
2. Listen to read aloud with a real voice.
3. Measure frame rate on a laptop and a phone.
4. Record the demo from [demo.md](demo.md).
