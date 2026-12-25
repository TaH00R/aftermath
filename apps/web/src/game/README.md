# Game state

Everything a screen needs comes from here. Screens never call the engine directly and never keep
game state of their own.

- `session.ts`: the session as plain data and every way it can change. Pure functions, no React, no
  storage, no clock. `session.test.ts` plays the whole loop with scripted learners.
- `store.ts`: `useGame`, the one Zustand store. It holds the session, saves it to local storage
  after every change, and exposes the session functions as actions.
- `scripts.ts`: scripted learners for tests and the demo. They are not people.
- `../content.ts`: the authored curriculum, bundled with the app.

## Reading

```tsx
import { useGame } from "../game/store.js";
import { currentPlay, directorFor, learnerOf, milestones, recoveryOf, districtPlans } from "../game/session.js";

const session = useGame((g) => g.session);
const play = currentPlay(session);        // attempt, scenario, branch, state, whatIf, objectives; null outside a crisis
const director = directorFor(session, scenario);   // diagnosis, ranked, recommended, proceed, capped
const learner = learnerOf(session);       // mastery and hypothesis posteriors, recomputed from the evidence log
```

`play.state` is the engine's state for the scenario kind (for Harvest, a `HarvestState`). What to
show about it comes from the scenario module: `moduleFor(scenario).entities(state, scenario)` for the
objects with their summaries and non-colour status, `.metrics(state)` for numbers, `.explain(state,
scenario)` for the explanation, and `scenario.actionSchema` for the commands it accepts.

## Changing

Call the store's actions. The important ones:

- `act(action)` sends one command to the simulation and returns the engine's rejection or `null`.
  A rejected action changes nothing; show `rejection.message` beside the control that caused it.
- `answer(assessmentId, value)` checks an answer against the authored rubric and returns the result.
- `predictInLab`, `finishLab`, `openIntervention`, `skipIntervention`, `closeIntervention`.
- `leaveOutcome`, `tryAgain`, `startRetry`, `openEcho`, `forkAt`, `selectBranch`, `closeEcho`.
- `setPrefs`, `setConsent`, `open(overlay)`, `goTo(phase)`.

## Rules the store enforces, so screens do not have to

- Evidence is recorded once, when the learner's own line of an attempt first completes. Echo forks
  are what-ifs and are never evidence.
- The first answer to an item is the evidence. Later tries are practice.
- A hint before an answer, help during an attempt, or a second attempt at the same numbers makes the
  evidence assisted and not independent.
- A lab's evidence is the prediction made before its result. Changing it afterwards does nothing.
- A saved session is restored only if replaying it reproduces the stored state hash.

## Phases

`landing`, `access`, `awakening`, `world`, `crisis`, `review`, `intervention`, `echo`, `transfer`,
`restored`. Settings, Mirror and About are overlays (`useGame((g) => g.overlay)`), open over any
phase, and never change the phase.
