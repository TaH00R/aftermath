# Acceptance

The 18 rows of the development plan's test matrix, on 26 December 2026. "Passed" means the named check ran and passed on this commit's code. Commands and results are in [PROGRESS.md](../PROGRESS.md).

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
| Echo | Passed | `session.test.ts` "Echo in the world": same up to the fork, original untouched, survives a reload |
| Intelligence | Passed | Scripted learners get different next steps; thin evidence abstains; access settings are not evidence for the model (the chosen view only filters which activities are suggested) |
| Transfer | Passed | A second attempt with other numbers and problems in another setting; no hint of the shared idea before the review |
| Accessibility | **Partly** | Keyboard, scaling, contrast, reduced motion and markup pass. There is no sound to caption. **No screen reader has been used** |
| Mode parity | Passed | 16 walks: equal state hashes and equal evidence in both views |
| Persistence | Passed | Continue, new game and confirmed reset; a version 1 save is upgraded with nothing lost |
| Resilience | Passed | `faults.mjs` and `modes.mjs` (no WebGL). Light quality is a setting |
| Content | Passed | `pnpm validate:content`: references, units, actions and cause tests. All three released districts play to the end |
| Production | **Partly** | A fresh clone installs, builds, passes every test and plays. **Not deployed.** CI results are on the repository's Actions page |
| Evaluation | Passed | [Protocol](evaluation/protocol.md), [model card](evaluation/model-card.md) and [synthetic results](evaluation/synthetic.md). No person has taken part, and no effect on learning is claimed |

## Open, and only a person can close them

1. Play one crisis with a screen reader (Orca or NVDA).
2. Listen to read aloud with a real voice.
3. Measure frame rate on a laptop and a phone.
4. Choose a host, deploy, and try the live address.
5. Choose a licence for the repository.
6. Record the demo from [demo.md](demo.md).
