# AFTERMATH — Phase II: The City Remembers
## Intelligence, Immersion, Accessibility and Evaluation
### Claude Code implementation specification — December 26–28, 2026

Repository: https://github.com/TaH00R/aftermath

This is an **incremental upgrade**, not a fresh application or another speculative redesign. It extends the earlier complete development plan, preserving verified implementation and the original educational mission. The most recent independently available repository overview described a browser-only React/Vite/Three.js game with Harvest, Foundry and Exchange, a TypeScript simulation and learner model, a Python port, local persistence, Notebook Mode, scenario content and synthetic evaluation. The newest Claude changes were not independently inspected; perform a local audit before deciding which tasks already pass.

**Release goal:** a cohesive, playable 3D city whose systems respond to real decisions, whose adaptive educational intelligence investigates possible reasons for difficulty, and whose accessible alternatives support equivalent learning. It should feel like a polished original independent game, not a dashboard that happens to contain a canvas.

---

## 1. Product scope and execution rules

### Priorities

| Priority | Deliverables |
|---|---|
| P0 (release blockers) | All advertised districts truly playable; complete 3D gameplay; coherent interface; accessibility parity; credible diagnosis and transfer; honest evaluation; production reliability |
| P1 (major differentiation) | Interconnected city; seeded variations; rich state-driven world feedback; enhanced labs and Echo; consistent cinematics and environmental storytelling |
| P2 (only after P0 and P1 pass) | Knowledge constellation, extra atmospheric effects, optional Hindi localization, additional visual/audio polish |

Do not discard finished visuals or rebuild the engine merely because this document proposes a structure. Keep the current local-first design, existing packages, content and deployment pipeline unless an audited defect warrants change. Do not add a required cloud model, authentication, database server, payment, multiplayer or leaderboard. Never describe unimplemented simulations or fake ML as functional.

Every phase must preserve a runnable build. Work with the pinned package manager, existing tests, AGENTS.md and CLAUDE.md. Before changing anything, record the commit, git status and baseline commands; preserve uncommitted user work. Compare old and new game screenshots and behavior. Add an upgrade progress log and update the actual project specs as features land.

## 2. Creative vision: a city that remembers what you did

The player acts as a field investigator and restoration planner. A city is struggling with energy shortages, food production and market instability. Players visit districts, inspect systems, understand constraints, form hypotheses, test them, allocate resources and observe consequences. Their decisions are recorded in a journal. Echo lets them replay a decision and understand alternatives. The city gradually becomes more functional as systems recover.

### Player journey

1. First launch: accessibility settings before motion; optional short in-engine opening.
2. City hub: identify the first crisis through geography and visual signs of disruption.
3. District briefing: one meaningful observation and a question, not an answer.
4. Explore: select real environment objects, discover quantitative information.
5. Diagnose: construct a supported explanation; conduct a meaningful test.
6. Intervene: allocate or change resources according to the actual scenario constraints.
7. Observe: advance time deliberately, see dynamic state effects.
8. Compare: inspect an alternative branch using Echo.
9. Reflect: understand which evidence supports the explanation and the limits of the simulation.
10. Transfer: encounter the same underlying principle in a different district.
11. Return to city: inspect what changed and what remains unresolved.
12. Continue, replay a new seed or revisit the journal and learning map.

Keep player actions reversible when appropriate. No forced cutscenes, countdowns for answering, precision-based mandatory input or punishment for using assistance.

---

## 3. Visual redesign: original tactile industrial field research

### 3.1 Art direction

Art style: handcrafted miniature architecture, stylized realistic natural materials, painted/weathered surfaces, strong composition and atmospheric environmental storytelling. Use cohesive art assets with a consistent scale, lighting response and material language. Avoid generic low-poly primitive environments, chrome gradients, heavy glassmorphism, purple AI aesthetics, neon cyberpunk and polished SaaS cards.

Visual language:
- Obsidian #151814: structural UI background
- Parchment #D8D1BC: journal, text and map labels
- Moss #68765A: vegetation and recovery
- Amber #AD7947: intervention and selected objects
- Rust #9C4037: damage and warning
- Slate #728D9B: water and technical overlays
- Supplemental high-contrast tokens for accessibility; status always accompanied by text, icons or patterns.

Typography: restrained editorial headings (Barlow Condensed or existing compatible family), Inter or existing legible UI face, IBM Plex Mono for measurements, optional Newsreader for narration. Use local licensed fonts, readable sizes (normally 16px body on desktop), strong hierarchy, comfortable spacing and minimal decorative copy. Respect 200% text scaling and browser zoom. Do not let aesthetic grain interfere with legibility.

Lighting:
- City: overcast dawn with grounded contact shadows, soft directional light, subtle atmospheric depth.
- Harvest: diffuse sun, cool water highlights, rich but muted greens and earthen textures.
- Foundry: cool industrial exterior, warm powered windows and practical machine lights.
- Exchange: warm market tones, timber/stone, gently animated commerce.
- Echo: same environmental camera and exposure on each branch, so comparisons reflect facts not cinematic bias.
- Contrast mode: disable distracting effects, keep clear silhouettes and labels.

Camera language: orthographic or restrained perspective diorama; controlled angle, zoom and panning; smoothly frame selected objects, but never impose motion when reduced-motion is enabled. A default camera must reveal the core infrastructure and establish spatial relationships. Each location must have composed overview and inspection views, not just a single distant camera.

### 3.2 UI components

Build or reuse a proper design system with tokens for type, spacing, borders, focus, contrast, surfaces, shadows and responsive breakpoints. Use real semantic controls. Prefer squared/soft 2–6px edges, fine rules and instrument-like tooling. Rounded cards are justified only when they improve grouping.

HUD example, desktop:

```
┌──────────────────────────────────────────────────────────────────┐
│ HARVEST / Terrace network            DAY 03   PAUSED   Settings │
│ Investigate the missing water.                                   │
│                                                                  │
│              FULL-SCREEN, INTERACTIVE WORLD                       │
│                                      ┌────────────────────────┐  │
│               selected intake ───────┤ INTAKE                 │  │
│                                      │ Measured flow [value]  │  │
│                                      │ Inspect / record / act │  │
│                                      └────────────────────────┘  │
│                                                                  │
│  City  | Inspect | Archive | Lab | Basin | Echo   Step ▷ Speed   │
└──────────────────────────────────────────────────────────────────┘
```

This is a suggested layout, not a demand to replace a superior current composition. Keep approximately 75–85% of the screen usable for the scene in its normal state. Use a narrow tool rail and optional contextual panels, not a grid of statistics. Show only task-relevant measurements, with units and data provenance (observed vs predicted). Camera controls and accessibility mode must remain discoverable.

Desktop and mobile: avoid tiny controls, use responsive drawers/sheets, accessible touch targets, safe-area spacing, independent text scrolling when needed, no overlapping world labels and no required multi-touch gesture. Tablet/landscape is ideal for 3D, but portrait must remain usable. Notebook must work at narrow widths and without WebGL. Persist view/settings.

### 3.3 Opening and hub

No lengthy splash or marketing page. Keep Start, Continue, Accessibility and Settings directly visible. If the existing game has a landing screen, replace generic feature blocks with an atmospheric live/optimized city establishing shot; provide instant entry and accessible alternative. Cinematic should use the actual assets and be skippable, short, captioned and optional. Reduced motion uses still frames or cuts. Loading state must report actual progress when known and recover gracefully.

Hub composition: a large, navigable 3D terrain/district model with coherent roads, electricity corridors, irrigation, transport facilities, buildings and landmarks. Players can select visible districts via mouse/touch, or use a semantic district list. A minimap is optional only if it helps orientation. District states are derived from simulation/session state: restricted power, drying fields, stalled trade, recovery. Do not fake restoration through a predefined cinematic.

### 3.4 Screen-by-screen upgrades

| Screen | Visual composition | Functional acceptance |
|---|---|---|
| City hub | Full-screen interconnected city diorama, district landmark labels | Select districts, inspect shared state, see genuine recovery, keyboard/list navigation |
| Harvest | Terraces, channels, supply/compost infrastructure, field details | Visible resource allocation, inspect crops, act and review outcomes |
| Foundry | Generators, substations, connected loads, cables and industrial buildings | Power flow, load priorities, constraints, blackout/recovery state |
| Exchange | Market stalls, inventory sheds, delivery points, price/stock indicators | Inspect and trade within model constraints, see actual stock/price/budget effects |
| Archive | Field folio with evidence, diagrams, observations and hypothesis construction | Search/filter, revise, connect evidence, accessible DOM |
| Labs | Small 3D apparatus/workbench with tactile controls and graphs where meaningful | Compare real variables, record real results; accessible inputs |
| Basin | 3D network overlay on city/district, togglable flow paths and causal relations | Explain data, directions, units, delays and uncertainty; accessible relation table |
| Echo | Actual branch snapshots, paired or switchable scene camera, aligned deltas | Branch, scrub, compare, replay, persist, accessible comparison |
| Debrief | Scene in background, concise incident report and transfer task | Evaluate actual evidence and learning; no automatic mastery inflation |
| Knowledge map | Sparse interactive 3D concept network and alternative structured list | Progress based on supported evidence, meaningful connections |
| Settings/Notebook | Plain, high-contrast functional interface consistent with theme | All material actions accessible and settings persistent |

Do not make reading/typing harder by rendering text on physical book meshes. A 3D journal is presentation, semantic content is the functional interface. Minimize copy that merely restates headings. Use no decorative numbering, random badges, stock AI logos or excessive tooltips.

---

## 4. World's technical and art upgrade

### 4.1 Asset pipeline

Audit all existing assets first. Keep good meshes. Build coherent modular kits; use Blender/glTF where available, procedural meshes where they create meaningful detail, original textures and properly licensed external assets. Source links, authorship, license, attribution and modifications must be tracked in an asset manifest. No unlicensed assets from commercial games. Do not hotlink required runtime assets to unrelated services. If using generated images, use them as concept references or original textures; not as a substitute for functional 3D scenes.

Model each game object as a logical entity with stable ID, visual mesh, accessible name, inspectable measurements, valid actions and focus anchor. Use scene manifests for model placement, material variants, animation assignments and selection bounds. Prefer reused geometry/materials, texture atlases and instancing for repetitive elements. Include recognizable object detail, silhouette variety, ground/contact features and scale cues. Avoid indiscriminate random cubes, excessive effects, visual clutter or scenery that hides interactable objects.

### 4.2 HARVEST — The Silent Fields

- Layered terraces, water storage and channel sections, small bridges, paths, buildings, farm tools and trees at appropriate scale.
- Crop rows with different geometries or material states for healthy, stressed, failed and recovering plants.
- Actual water level/flow indicators and resource allocation tied to scenario parameters.
- Compost storage and allocation representation consistent with existing gameplay; do not invent soil chemistry if unsupported.
- Highlight selected plot and route from source to destination.
- Add visual distinction between resource availability, delivery and field outcomes without relying solely on colors.
- Optional low-cost birds, leaves, wind and ambient farm detail as cosmetic activity independent of scientific truth.

### 4.3 FOUNDRY — The Last Light

- Real generator/substation architecture, transmission corridors, industrial buildings, residential and priority loads where the authored scenario supports them.
- Traceable network topology with linked node IDs. Animated flow direction is a representation of modeled allocation, not an electrical engineering claim beyond model scope.
- A load should visually gain/lose power (e.g., lit windows or inactive equipment) when actual allocation changes.
- Show generation capacity, demand and relevant constraints on inspection.
- Make load selection and priority trade-offs understandable in the environment and the Notebook. An overload or disconnected path must be based on model rules, not scripted decoration.
- Allow power comparison without flicker; no strobe.

### 4.4 EXCHANGE — A Fragile Economy

- A coherent market square, stores, storage areas, supply/delivery points and representative goods.
- Actual goods quantities represented through inventory stacks/markers, not arbitrary crowd simulation.
- Inspect prices, budgets, inventory and profit with clearly labeled units and model simplifications.
- Show transaction outcomes and resource changes, preserve ledger consistency.
- Clearly separate the educational model from real financial predictions.

### 4.5 Shared animations and sound

Use state-based transitions: visual animation interpolates between authoritative simulation snapshots, never invents model results. No frame-rate-dependent resource updates. Cosmetic NPCs or vehicles may illustrate activity but should not imply nonexistent simulation mechanics. Add original or properly licensed ambience and effects only after core play is polished. Include independent volume controls, mute, captions or indicators for meaningful sounds, and no autoplay or audio-exclusive clues.

### 4.6 Rendering quality and performance

High/medium/low settings, WebGL2 detection and fallback; cap excessive device pixel ratio, use LOD/instancing, dispose resources, lazy-load scenes and assets, avoid loading all districts simultaneously. Measure actual p50/p95 frame time, load time, transferred bytes, memory behavior and long tasks on specified hardware/browser/viewport. Suggested targets, not claims: 60fps desktop when capable, stable 30fps lower-tier device, practical initial load, no blocking interaction due to decoration. Test context loss, repeated scene navigation and save persistence. Eco/low-motion modes should not reduce educational content.

---

## 5. Interconnected city simulation

Build this as a small **explicitly scoped educational systems layer**, not an attempt to model an entire real economy. Preserve existing district simulation contracts and scenario isolation for tests/training.

### 5.1 Cross-district dependencies

Proposed dependencies, adapt to actual authored constraints:
- Foundry -> Harvest: electricity allocation affects permitted irrigation capacity or infrastructure availability where supported by scenario.
- Harvest -> Exchange: a derived, bounded harvest output becomes a market supply input.
- Exchange -> City/Foundry: net educational budget/resource tokens permit a defined upgrade or repair. Define finite resources and never create money or inventory invisibly.
- City -> all: restoration status is a derived view of completed crisis criteria and shared resource state, not a separate fake completion meter.

Document each edge's units, mapping function, direction, lag, assumptions and model limitations. Use explicit state transfer at well-defined ticks or district completion, not uncontrolled recursive updates. Avoid invalid unit conversion; normalized values must be labeled. Advance coupled models in a stable documented order or simultaneous snapshot update. Avoid circular causality without delays and bounded rules.

### 5.2 Suggested contracts (adapt existing TypeScript types)

```ts
type CitySnapshot = {
  schemaVersion: number;
  tick: number;
  seed: string;
  districtStates: Record<string, unknown>; // replace with actual typed states
  sharedResources: Record<string, number>;
  branchId: string;
};

type DistrictDependency = {
  id: string;
  sourceDistrict: string;
  targetDistrict: string;
  modelRuleId: string;
  lagTicks: number;
  explanationId: string;
};
```

Use existing simulation package as authority. Define events and selectors for shared resources, district statuses and allowed actions. Validate finite nonnegative quantities, invariants and conservation where applicable. The city should be replayable from seed and typed actions. Cross-district state must persist and branch independently.

### 5.3 Demonstration challenge

Design an integrated finale where a player decides which district action to take under constraints, observes the knock-on effect and explains the dependency. Example: prioritizing an irrigation pump load, increasing field output, seeing additional supply enter the market, comparing with an alternative allocation. If the real scenario has different mechanics, author a scientifically coherent equivalent.

Test causal isolation (changing one factor with all other conditions held), delayed consequences, no-action baseline, invalid input, deterministic replay and accessible equivalent. Do not unlock the finale until prerequisites are genuinely achieved; optional practice remains available.

---

## 6. Seeded scenario variants and curriculum

Add a versioned scenario generator or authored parameterized templates. Seed controls starting conditions, budgets, resource constraints, network configurations or available experiments, within validated ranges. Never randomize so broadly that a scenario has no viable solution or contradicts evidence.

For each district create at least two validated variants initially, then additional variants only if time allows:
- Harvest: scarcity, distribution or allocation trade-offs.
- Foundry: distinct capacity vs priority/connection conditions based on the actual engine.
- Exchange: supply/demand, costs/budget and constrained stock.

Keep assessment seeds separate from practice. Document solution feasibility, accepted alternatives, objectives and generated evidence. Validate all released seeds (or a representative bounded sample with stated coverage). Test repeatability, initial state differences, outcomes and parity across views. A player should not be able to win merely by memorizing one sequence of clicks.

Add concept progression: encounter, demonstrate, demonstrate in a novel context, revisit. Build a transfer task in another district that shares an underlying principle but has different surface terminology, objects and numeric values. Do not reveal the correspondence before assessment. Reward supported reasoning, not only the final outcome.

---

## 7. Intelligence 2.0 — why learning fails

The distinctive feature is diagnostic uncertainty: incorrect behavior may result from missing concepts, ambiguous instructions, an interaction barrier, insufficient observations or several possibilities. Do not infer someone's disability or medical condition.

Preserve the audited existing model and augment it only where necessary. Inventory features, priors, likelihoods, updates, uncertainty, abstention criteria, hint policy, tests, dataset provenance and assumptions.

### 7.1 Diagnostic flow

1. Capture privacy-conscious, relevant action events (evidence inspected, selected hypothesis, experiment, choices and requested support).
2. Distinguish task-world causes from possible educational interaction difficulties.
3. Maintain a transparent distribution or evidence-supported confidence over alternative hypotheses as appropriate to the existing model.
4. If evidence is ambiguous, abstain or report uncertainty.
5. Offer a targeted probe chosen to separate plausible explanations. Examples: clarify the task, use alternative controls, ask an optional concept check, compare a controlled experiment.
6. Record the response, update the model and offer relevant scaffolding.
7. Explain why the help was offered, with an option to dismiss or manually choose support.
8. Assess unhinted performance in a suitable task without penalizing accessibility choices.

Avoid equating slow actions, screen-reader use, mode changes, incorrect clicks or hint requests with low ability. A user should be able to reset model/session data. No sensitive profiling. Do not send learner traces externally by default. If adding an LLM, it must be optional and not control truth, evaluation or core play; default to deterministic authored feedback.

### 7.2 Adaptive support design

- Guided mode: optional checklist, clearer language, clue prompts, guided experiments.
- Independent mode: contextual hint on request, investigation journal and definitions.
- Open mode: less unsolicited scaffolding, additional validated complexity when available.
- Any player can manually change support. Keep scientific objectives and scoring aligned across modes.
- Present short feedback that explains mechanisms, not generic praise.
- Differentiate hints that support the process from hints that reveal the answer.

### 7.3 Knowledge constellation

P2 only. Build a 3D concept map with stable nodes from actual concept IDs and edges from authored prerequisite/transfer relationships. Node status: encountered, evidence of understanding, insufficient evidence, transfer demonstrated. No invented mastery percentages, no intelligence ranking, no misleading diagnosis. Selecting a node opens relevant evidence, explanation, experiments and a revisitable scenario. Provide semantic list/table fallback and reduced motion. Graph can be a small 3D scene or an accessible two-dimensional projection if performance demands.

### 7.4 ML/research validation

Run existing synthetic evaluation; add transparent scenario cases for concept difficulty, ambiguity, interaction difficulty, insufficient evidence, contradictory traces and improvement after targeted support. Include a simple baseline (e.g., always give generic hint or simple fixed rule) and compare only metrics actually defined and computed. Report per-class results, confusion matrix or appropriate uncertainty metrics, abstention coverage and limitations; separate authored/synthetic outputs from human evidence. Do not fabricate training, coefficients, benchmark results, model quality or effectiveness.

---

## 8. Accessibility and educational parity

Accessibility is a release condition, not a badge. Both 3D and Notebook use the same action dispatcher, engine, evidence, constraints, assessment and branch state. Complete all released scenarios without seeing the canvas or using a mouse. Notebook can be rich and visually consistent, but must work without WebGL, precise gestures, audio or animation.

Mandatory:
- Screen-reader-compatible landmarks, names, state/value labels and structured object navigation; accessible summaries of world state and changes.
- Focus management, skip links, logical tab order, visible focus, keyboard-only actions, Escape and focus restoration for dialogs. No traps.
- Alternative camera/object navigation, no drag-only interaction; remappable controls where feasible.
- Captions/transcripts and visual/text equivalents for meaningful audio; optional narration with explicit control and adjustable speed if supported.
- High contrast, non-color status cues, adjustable text size/spacing, browser zoom/reflow, meaningful touch targets.
- Reduced motion, static camera option, skip cinematics, disable particles and animation; no flashing or forced timed decisions.
- Plain-language alternative and definitions, optional step-by-step objectives, ability to review earlier instructions, pause, replay.
- Preserve settings across page reload and mode switches.
- Optional Hindi localization only after complete English flows; use a real translation review, not machine-generated labels pretending to be validated.

Parity acceptance: for an equivalent sequence of actions in each mode compare scientific state, visible/announced observations, evidence IDs, valid actions, assessment outcomes and branch state. Verify mode change mid-game, nonvisual Echo comparison and fallback when WebGL is unavailable. Do not leak answers through accessibility descriptions; offer equivalent observation detail.

Aim for applicable WCAG 2.2 AA requirements, but do not claim conformance without appropriate assessment. Automated axe tests plus manual keyboard and screen-reader smoke tests (Orca/NVDA/VoiceOver where available). Report device/browser/AT version, exact tasks, failures and fixes. Different people have different preferences; avoid prescribing a single mode by disability.

---

## 9. Educational evaluation — convert claims into evidence

The hackathon evaluation should be honest, reproducible and minimal-burden. Ask willing adult participants (e.g., friends) for informed consent; participation voluntary, no grades, minimal identifiers, no disability records, no sensitive data. For minors or formal studies obtain appropriate approvals/consent before collecting data. Design the instrument even if no pilot is completed.

Proposed exploratory pilot:
1. Short matched pre-test assessing 2–3 target concepts, not game UI familiarity.
2. Complete a primary crisis with normal assistance.
3. Matched post-test with equivalent difficulty and distinct wording.
4. Unfamiliar transfer problem testing the same principle.
5. Short usability/engagement survey and blocker notes.
6. Optional comparison of adaptive vs fixed guidance only if feasible; record assignment and confounds, avoid overclaiming.

Record separately: completion, supported hypothesis quality, concept answers, transfer accuracy, hints, optional usability feedback, task completion in tested modes. Use anonymous study IDs and aggregate results. Document inclusion criteria, sample size, procedures, descriptive results, limitations, missing data, participant consent and instrument. Don't invent study participants or claim statistically proven learning from a small convenience sample.

Suggested rubric for reasoning: correct mechanism, relevant evidence, interpretation of trade-offs and appropriate uncertainty. Set scoring rules before collecting data. Keep human observations separate from synthetic model tests and automated accessibility tests. Provide honest model card and scenario scientific assumptions.

---

## 10. Claude's execution order, Dec 26–28

### Phase A — verify current game (start immediately)
- Read current local instructions and specs, previous implementation plan if present, audit existing 3D, state, content, accessibility, research and deployment.
- Capture screenshots/short playthrough of all released views, including 3D, Notebook, mobile and desktop.
- Run actual baseline commands discovered in repo; known README commands previously included pnpm check, the @aftermath/web build/e2e and research eval/report. Confirm current commands rather than assume.
- Publish feature inventory: passed/partial/missing, actual file locations, required fixes and dependency ordering. No needless rebuild.

### Phase B — UI/world polish vertical slice (Dec 26)
- Establish consistent art direction and tokens; audit layout, legibility, camera, selection, HUD, keyboard and mobile.
- Finish all three district visuals and bind each to real model state. Avoid postponing Foundry/Exchange until just before submission.
- Finish city hub, world selection and accessible alternatives; verify one full playthrough per district.
- Produce reference screenshots for healthy/degraded state and selected objects.

### Phase C — coherent systems and replay (Dec 26–27)
- Implement cross-district dependency layer and integrated challenge.
- Create and validate seeded variants.
- Enhance Basin overlays, labs and Echo to show actual causal relationships, experiment results and snapshots.
- Run deterministic replay, invariant, save migration and cross-view parity tests.

### Phase D — intelligence and learning (Dec 27)
- Integrate/verify diagnosis and targeted probes. Preserve uncertainty; add tests and transparent learner feedback.
- Implement transfer tasks and assessment instruments. Run synthetic eval and baseline comparison.
- Build constellation only after all P0 and P1 gates pass.

### Phase E — accessibility and pilot (Dec 27–28)
- Verify complete 3D and Notebook flows, keyboard, screen reader, contrast, reflow, captions, reduced motion, mode switching and WebGL fallback.
- Conduct a small consented pilot if feasible; collect only necessary data, document limitations. Fix blockers promptly.
- Do not claim pilot completion until participants actually complete it.

### Phase F — release (Dec 28)
- Optimize scene assets and runtime, test production build, fresh browser/session and deployed target approved by user.
- Remove or hide development-only design lab, placeholder routes, unfinished chapters, debug logs and misleading metrics from production default, retaining developer tools only if needed.
- Verify actual deployment, no required keys, no asset/license problems, portable static hosting.
- Finish screenshots, README, evaluation evidence, attribution and a 2–3 minute demo.
- Stop adding optional features when they threaten core quality. Cut P2 then nonessential P1 ornament; never cut accessible parity or falsify outcomes.

Dates are a proposed intensive sprint, not a guarantee. Keep the project working at every checkpoint.

---

## 11. Release gates and evidence

| Gate | Required verification |
|---|---|
| Visual consistency | Actual screenshots for title, city, all three districts, Archive, labs, Basin, Echo, Notebook; no clipping, illegible overlay or placeholder geometry |
| 3D functionality | Pick scene objects, inspect, intervene, advance, observe real state changes; no static background substitutes |
| City systems | Distinct actions change downstream model inputs/outputs; documented bounded dependencies and lag |
| Variants | Seed determinism and feasibility; meaningful alternate starting conditions |
| Echo | Actual alternate state, replay consistency, immutable original branch, reload |
| Diagnosis | Explainable differential responses, ambiguity/abstention, relevant targeted probes, no disability inference |
| Learning | Actual reflection and novel transfer task with documented scoring; no answer leakage |
| Accessibility | Keyboard and Notebook all released crises, automated/manual checks, reported AT testing and limitations |
| Parity | Equivalent actions yield equivalent observable and scientific results |
| Performance | Tested device/browser, frame/load metrics, repeated navigation and failure fallback |
| Reliability | Clean install, actual tests/typecheck/build/E2E, persistent saves, no uncaught errors |
| Evaluation | Synthetic results and real pilot data distinguished; honest claims |
| Deployment | Production smoke test, asset rights/attribution, no accidental secrets |
| Scope | No fake controls, unsupported advertised functionality or unverified claims |

### Hackathon demo narrative (2–3 minutes)
1. Show city and the educational problem: knowing a fact doesn't guarantee understanding a system.
2. Enter one crisis, inspect evidence and choose an intervention.
3. Show a failed decision and targeted support that distinguishes possible causes without guessing the learner's disability.
4. Compare actual outcomes through Echo, then show the downstream district effect.
5. Show transfer and equivalent accessible interaction.
6. Explain the model, synthetic evaluation and any genuine pilot findings with appropriate limitations.
7. End with the restored city and clear future scope.

Rubric alignment (as previously supplied): clarity/significance 30%, originality 25%, solution quality 25%, evaluation/planning 20%. Prioritize a clear problem and credible demonstration over additional superficial features.

---

## 12. Master prompt for Claude Code

Run from the existing repository root with this file present.

```
You are the lead game developer, technical artist, accessibility engineer
and educational simulation researcher for AFTERMATH.

Read AFTERMATH_UPGRADE_PLAN.md in full, all applicable AGENTS.md and
CLAUDE.md instructions, current architecture/design/progress documents,
and the prior development plan if present.

This is Phase II of the existing game. Do not rebuild from scratch.
Start by verifying the actual latest local implementation, screenshots,
scenario mechanics, simulation, intelligence, accessibility, assets, tests
and deployment. Record exact baseline results and classify each upgrade as
already complete, partial, missing, or blocked. Preserve working features.

Execute phases A–F in the upgrade plan. Make a coherent original
handcrafted industrial/ecological 3D game, not a SaaS dashboard. Every
released district must have a detailed real 3D environment with meaningful
objects, navigation, state-driven feedback and equivalent accessible
controls. Upgrade the existing interface, world art, city hub, Archive,
labs, Basin and Echo with consistent visual direction and readable HUD.
Use original or properly licensed assets; document attribution.

Implement the minimal deterministic interconnected city layer using
actual supported scenario mechanics, seeded feasible scenario variants,
genuine branch comparisons, knowledge transfer, and uncertainty-aware
adaptive diagnostic probes. Keep simulation logic authoritative and
separate from rendering. Do not invent ML, fake scientific quantities or
diagnose disability. Build the optional knowledge constellation only
after core release gates pass.

Accessibility is mandatory: Notebook and 3D share the same simulation
and action API. All core tasks must be available without WebGL, mouse,
audio or forced motion. Verify keyboard navigation, screen readers where
available, captions, focus, contrast, reflow and reduced motion, and report
known limitations honestly. Do not equate accessibility choices with
learner weakness.

Preserve browser-only local-first operation and the pinned toolchain.
Do not add required APIs/accounts, unlicensed assets, or unnecessary
backend infrastructure. Implement a real evaluation protocol and execute
synthetic tests; human pilot results must come from actual consenting
participants, never fabricated data.

For each coherent phase:
- identify affected files and acceptance criteria;
- implement and test against the actual repository;
- run relevant typechecks/tests/build and E2E;
- visually inspect the running application, desktop/mobile and Notebook;
- fix regressions; document exact results, assets, limitations and next step;
- update PROGRESS.md and applicable specs, and checkpoint when authorized.

Use remaining time efficiently. Do not redo already verified work. Prioritize
P0, then P1, then P2. Do not stop after making a plan; implement phase by
phase. Do not claim finished until the real release gates pass.
Never overwrite unrelated changes or force push.

Begin with Phase A immediately.
```

### Resume after context reset

```
Read current AGENTS.md/CLAUDE.md, AFTERMATH_UPGRADE_PLAN.md and PROGRESS.md.
Check git status, current commit and last verified acceptance gate.
Continue from the first incomplete phase. Avoid duplicating completed
work. Run relevant tests, inspect the actual game and update progress.
```

### Final review

```
Act as independent release QA. Play all released districts in 3D and
Notebook, verify cross-district outcomes, seeded variants, Echo,
diagnostics, transfer, save/reload and accessibility, inspect desktop
and mobile visual quality, run actual checks and production build.
Report each issue with severity, reproducible steps, evidence, fix and
regression result. Report any untested claims and known limitations.
Fix release blockers, preserve user changes, and prepare demo evidence.
```

Final principle: the world is the interface, the simulation is the source of truth, and understanding is the means of progression. Accessibility changes the way players interact, not the value of what they learn.
