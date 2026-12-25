# AFTERMATH
## Complete game development specification and Claude Code execution roadmap

**Repository:** https://github.com/TaH00R/aftermath  
**Direction:** An atmospheric, interactive 3D educational investigation game about rebuilding a broken city, diagnosing why systems fail, and learning through experimentation.  
**Plan status:** Proposed implementation specification, not a claim of completed work.

---

## 0. Starting point and non-negotiables

The public repository overview identifies AFTERMATH as a browser-only educational game: a city has stopped working, each crisis uses a quantitative simulation, and the diagnostic system considers alternative explanations for unsuccessful learning interactions, including missing knowledge, unclear instructions and awkward controls. It describes Harvest, Archive, labs, Echo and an accessible Notebook presentation. The root includes apps/, packages/, content/, sites/, brand/, research/, tools/, docs/, .github/workflows/, and ACCEPTANCE.md, ACCESSIBILITY.md, AGENTS.md, ARCHITECTURE.md, CLAUDE.md, DESIGN.md, EVALUATION.md, INTELLIGENCE.md, PLAN.md, PROGRESS.md, ROADMAP.md and WORLD.md. The README describes Node 22+ and pinned pnpm 12, no server, account, API key or .env.

The repository overview was accessible, but individual source and document files could not be fetched in this planning session; the proposed module names and scenario details below are design targets, not observed implementation facts. Claude must inspect the real checkout before making changes. Do not replace working code with this document's example architecture.

### Core creative decision

Build **a game in which understanding is the mechanism of progression**, not an educational dashboard with a miniature game embedded in it.

- Preserve the city's established setting and lore. Harvest is a district/crisis in that city, rather than an unrelated standalone world.
- The main visual experience is real, interactive 3D. No screenshots, videos, CSS perspective cards, fake progress bars or static backgrounds masquerading as playable worlds.
- The 3D models, materials, animations, environment changes and interactions must be driven by actual simulation state.
- Accessible DOM, captions, controls and Notebook Mode are intentional exceptions to the 3D-first presentation. Never force a player to use WebGL, pointer precision, sound, or a visual-only interaction.
- Preserve deterministic, testable scientific logic and uncertainty-aware diagnosis; do not introduce an LLM as an authority on the simulated truth.
- Preserve local-first operation. No paid service or network dependency for core play.
- Prioritize one complete primary crisis and one meaningful transfer crisis; scale all additional existing chapters according to the audited content. Do not mark the complete application finished if an advertised chapter is a placeholder.
- Existing approved requirements and accessibility guarantees take precedence over illustrative suggestions in this plan. Resolve conflicts explicitly in a migration decision log.

---

## 1. Final player experience

### 1.1 Opening, city and narrative progression

1. Boot: a short, skippable in-engine camera sequence through the same broken city used for play. The city is still inhabited but its systems are failing: distant infrastructure, dry fields, stalled machinery, damaged landscape.
2. Title: AFTERMATH. Suggested tagline: Every consequence has a cause. Minimal New Investigation, Continue, Settings and Accessibility entry points.
3. First-run preferences: offer reduced motion, captions, text size, contrast, narration, keyboard controls and Notebook Mode before introducing camera motion. All defaults are reversible.
4. City overview: a real 3D diorama with selectable crisis districts and infrastructure. State changes and unlocked districts are reflected in the city. Camera can travel to a district or use a no-motion cut.
5. Briefing: a short observation and question, not a lecture or a list of answers. Example: "The fields are dying. The reservoir is not empty. What has changed?"
6. Play: inspect, collect evidence, propose an explanation, run a targeted experiment, apply a controlled intervention, observe, branch, compare, reflect and transfer.
7. Debrief: explain why the outcome occurred, what evidence mattered, uncertainty, and scientific limits. Present a new context testing the underlying principle.
8. Return to city: restored systems visibly improve. Retain journal, settings, progression, optional local save and branch history.

No forced watching, no timers that penalize deliberation, no automatic failure for choosing an accessible presentation.

### 1.2 Real gameplay loop

| Step | Player action | Game response | Educational purpose |
|---|---|---|---|
| Observe | Explore the scene | Show local signs of stress | Notice patterns |
| Inspect | Select features or use accessible object list | Return measured observations and units | Separate observation from inference |
| Hypothesize | Build/select a causal explanation and confidence | Evaluate evidence coverage without revealing answer prematurely | Scientific reasoning |
| Experiment | Choose a test that distinguishes competing causes | Reveal new simulated evidence | Hypothesis testing |
| Intervene | Choose a valid action under constraints | Apply action to authoritative state | Decision-making |
| Simulate | Advance one or more ticks | Update terrain, resources, world and journal | Delayed effects and feedback |
| Echo | Branch from a snapshot and compare | Reproduce alternative outcomes | Counterfactual reasoning |
| Reflect | Explain what happened and why | Targeted feedback, calibrated uncertainty | Metacognition |
| Transfer | Investigate an unfamiliar but structurally related crisis | Assess independent application | Knowledge transfer |

No forced free-text interface: use accessible hypothesis builders, evidence selection, optional notes and confidence controls. Support correction and revision.

---

## 2. Art bible and interface direction

### 2.1 Style

Cinematic, stylized-naturalistic miniature environments with strong silhouettes, layered weathered materials and subtle environmental storytelling. Think illustrated field research meets handcrafted model-making, not futuristic control software. All assets and compositions must be original or properly licensed.

Palette:
- Obsidian #151814 — background and shadow.
- Parchment #D8D1BC — primary paper and readable foreground.
- Moss #68765A — recovery and healthy vegetation.
- Amber #AD7947 — selections, observations, warm light.
- Rust #9C4037 — damage, warning.
- Slate #728D9B — water, technical annotations.
Use supplemental contrast-compliant colors where needed. Never encode status only through hue.

Fonts: Barlow Condensed or Space Grotesk for restrained headings; Inter for legible UI; IBM Plex Mono for measurements; Newsreader for occasional narration. Prefer existing licensed, locally hosted font assets; verify rights and readability. Texture, grain and atmospheric lighting should not reduce contrast.

### 2.2 Main gameplay composition

Target desktop: scene fills the viewport; roughly 75–85% remains visible during normal play. Use a camera-relative composition with room for optional panels.

- Top-left: district name and concise current objective.
- Top-right: simulation day/time, paused/running state and settings.
- Bottom: a narrow instrument strip — Inspect, Archive, Experiment/Intervene, Basin, Echo.
- Contextual panel: selected object, evidence, valid actions. Collapsible, keyboard accessible, no hover-only content.
- World markers: minimal, only for discoverable/interactable items; selected object receives a clear outline and title.
- Camera: restrained orbital/isometric default, bounded zoom/pan, optional focus on selected object, reset view. No mandatory cinematic zoom.
- Time: paused by default while reading and planning; discrete step and optional speeds; persistent, unambiguous status.
- Mobile: real adaptive layout, touch targets and object list; collapse panels into sheets while maintaining scene visibility. Never rely on pinch or drag alone.

No permanent stats wall, excessive rounded cards, generic sidebars, neon cyberpunk, arbitrary HUD decorations, giant landing-page marketing sections or menu tiles that do not affect gameplay.

### 2.3 Scene design by feature

| Feature | Required visual treatment | Actual interaction |
|---|---|---|
| Opening | In-engine cinematic along city silhouette | Skip, start/resume, accessibility settings |
| City hub | Real 3D terrain, roads, district landmarks, recovery states | Select district with mouse or keyboard/list |
| HARVEST | Detailed field plots, canal, intake, reservoir, road, settlement, instruments | Inspect, test, repair or adjust valid resources |
| ARCHIVE | Open field journal visual: paper, thumbnails, contextual studies, restrained page animation | Evidence search, notes, hypothesis, accessible semantic content |
| BASIN | Causal and flow overlays on the actual 3D landscape; optional spatial graph | Highlight verified dependencies, units, uncertainty, delays |
| Labs | Miniature 3D experimental environments; instruments and controls | Change independent variable, hold others fixed, record result |
| ECHO | Same 3D scene at two actual snapshots, synchronized camera or accessible comparison | Choose branch, scrub, compare actual deltas |
| Transfer crisis | New 3D district with unfamiliar objects and related causal structure | Assess transfer without giving away mapping |
| Debrief | Restored world or neutral scene backdrop plus concise evidence-based explanation | Reflect, revisit, continue |
| Notebook Mode | Clean, high-contrast DOM representation; optional illustrations | Complete ALL core gameplay without 3D |

Archive may use a 3D book as a cosmetic scene prop, but all readable book content and controls must be semantic DOM. Do not put interactive text exclusively on meshes. BASIN is not a substitute for a screen-reader-friendly causal edge table. ECHO must not require sight to compare branches.

### 2.4 World asset checklist

For Harvest, create a coherent asset kit rather than unrelated stock images:
- Terrain chunk with soil layers and edges, hills, path and watercourse.
- Varied crop rows at healthy, stressed, dead and recovering states.
- Water mesh/surface and connected channel segments with directional flow.
- Inlet, gate, obstruction, reservoir, pipes and repairable infrastructure.
- Farm buildings, water tower, roads, fences, trees, rocks, reeds and signage.
- Sensors, field sample points and appropriate visual tools.
- Lighting presets for opening, normal play and recovery; gentle weather only where supported.
- Accessible object labels, selection meshes, collision/picking boundaries and focus anchors.

Art pipeline: author modular meshes in Blender or code-generated geometry where artistic quality warrants; export glTF/GLB; reuse geometry/materials; texture atlases; instance vegetation; use compression if practical; use LOD and reduced shadows for low tier. Original/properly licensed external assets allowed only with recorded source, license and attribution; no copying specific commercial game assets. Put each asset into versioned scene manifests. No remote hotlinks needed at runtime.

Visual feedback must reflect the actual model: water surface/flow depends on water state; crop material and silhouette reflect actual health; irrigation obstruction disappears only after valid repair; recovery is gradual where the model specifies a delay. Keep decorative lighting independent of scientific variables; do not imply unsupported causal relationships.

---

## 3. Architecture and contracts

### 3.1 Preserve the monorepo

Use the audited existing package boundaries, toolchain, content schemas and test commands. Do not invent a second application. Add modules only when required. Conceptual boundaries:

- Engine/domain: scenario definitions, state transitions, observation functions, units, constraints, deterministic random generator.
- Intelligence: evidence interpretation, diagnosis over alternative explanations, uncertainty and adaptive support.
- Session: action dispatch, history, branch lineage, checkpointing, save schema and migrations.
- Presentation: 3D scene, semantic HUD, accessible Notebook, cinematics, settings, navigation.
- Content: authored crises, object mappings, concepts, evidence metadata, hints, language, assets and references.
- Evaluation: pre/post/transfer instruments, consented or local telemetry, synthetic validation distinguished from actual participants.
- Testing: engine, content validation, contracts, E2E, accessibility, performance.

If auditing identifies a different existing design, map these responsibilities to it rather than impose these names.

### 3.2 Shared action API

Illustrative contracts; use existing types where possible:

```ts
type Action =
  | { kind: "inspect"; objectId: string }
  | { kind: "recordEvidence"; evidenceId: string }
  | { kind: "submitHypothesis"; causeIds: string[]; evidenceIds: string[]; confidence: number }
  | { kind: "experiment"; experimentId: string; parameters: Record<string, number> }
  | { kind: "intervene"; interventionId: string; targetId: string; parameters: Record<string, number> }
  | { kind: "advance"; ticks: number }
  | { kind: "branch"; snapshotId: string }
  | { kind: "switchBranch"; branchId: string };

type SceneEntityBinding = {
  objectId: string;
  modelAssetId: string;
  accessibleName: string;
  focusAnchor: [number, number, number];
  observationIds: string[];
  interventionIds: string[];
};
```

Canonical flow: 3D click OR DOM selection → same typed action dispatcher → validate against scenario and current state → authoritative engine transition → immutable state and events → selectors → update 3D, Notebook, journal and diagnostic model. Camera/visual preferences never mutate scientific state. Valid evidence and actions must match in both presentations.

Version world saves. Store seed and RNG state, tick, scenario ID/version, action history, snapshots, branch ancestry and relevant learner/session state. Ensure identical seed and identical actions yield identical state and observations. A replay must not mutate the original branch. Pausing time, animation or switching view does not advance simulation.

### 3.3 3D rendering

Use existing framework and rendering library if sound. If an actual 3D renderer is absent, add Three.js or React Three Fiber consistent with the existing application. Keep render frames independent of simulation ticks. Interpolate render-only state between engine updates. Avoid global rerenders every frame. Dispose geometry, materials, listeners and render targets on unmount. Map entity IDs to meshes and accessibility data.

Progressive enhancement: lazy-load scenes; handle loading, asset failure, WebGL unavailable/context loss; continue in Notebook without losing progress. Require one usable default renderer and a lower-quality option. ECHO should support a single viewport with branch switching if two canvases are too costly.

---

## 4. Simulation design, educational content and intelligence

### 4.1 First complete crisis: Harvest

Illustrative story: downstream crop failure despite an adequate reservoir. Existing canonical scenario facts take priority after audit.

A useful implementation must have at least two plausible explanations, evidence that differentiates them, a valid experiment, a reversible or branchable intervention, real delayed outcomes and a transfer task.

Candidate illustrative causal model:
- rainfall, reservoir inflow/outflow and capacity
- channel capacity/obstruction and water allocated downstream
- field soil moisture, drainage, evapotranspiration and crop health
- nutrient status or alternative stressor where content supports it
- crop recovery lag and resource budget

Use scientifically reasonable simplified relationships, explicit units or clearly labeled normalized quantities, bounded state, conservation where relevant, explicit rules for failure and recovery. Cite educational references in scenario documentation; label approximations. Do not present this as a predictive agricultural model.

Example progression:
- Identify damaged downstream plots versus healthier upstream plots.
- Compare reservoir level, channel flow, rainfall and soil measurements.
- Differentiate supply shortage, distribution issue and alternative stressors.
- Run a comparison or targeted flow test.
- Choose fertilizer vs repair vs irrigation allocation where these actions make sense.
- Advance multiple ticks; observe water distribution and delayed soil/crop response.
- Use Echo to compare two decisions from the same snapshot.
- Explain the mechanism and apply it elsewhere without being told the matching solution.

### 4.2 Other content

Inventory every existing scenario and implement its designed 3D environment, observations, actions, lab, branch comparison and accessible parity before declaring it shipped. Reuse the engine and asset pipeline. Proposed future districts (not confirmed existing): water network, electrical distribution and a river ecosystem. Do not silently expand hackathon scope into six games. Finish the primary crisis and one transfer crisis first. In a transfer task, test the abstract principle rather than reuse identical text or give away the causal structure.

### 4.3 Intelligence and accessibility-aware diagnostics

Preserve AFTERMATH's reported central differentiator: a wrong response can be consistent with missing concept knowledge, misunderstood instructions, a control barrier or insufficient evidence. Do not equate a slow interaction, mode switch, assistive technology use or motor error with low ability.

- Inspect the actual diagnostic model, hypotheses, evidence features, priors and calibration tests.
- Keep diagnosis hypotheses separate from scientific failure causes.
- Include uncertainty/abstention when evidence is insufficient and non-exclusive explanations if supported.
- Suggest a targeted probe that separates hypotheses, such as an accessible alternative interaction, a simplified instruction or a concept-check experiment.
- Offer optional assistance and feedback, not hidden punitive difficulty.
- Update confidence only on relevant evidence; document assumptions. Never label a learner with a disability or diagnose a medical condition.
- Test ambiguous traces, contradictory evidence, noisy controls, repeated misconception and recovery after clarification.
- Preserve native alternative modes and learner agency; never infer disability from input behavior.
- If a learner knowledge model is present, retain it. If absent, start with transparent rule-based or probabilistic model, report limits and avoid fake ML training or arbitrary mastery percentages.
- All recommendations must be traceable to observed events and real model output; no hardcoded success story.

### 4.4 Learning outcomes and assessment

For each chapter define measurable objectives, prerequisites, misconceptions, evidence, a comparison test and a transfer task. Use baseline questions or actions, post-task explanations and delayed/unfamiliar transfer if feasible. Measure investigation completeness, supported causal explanation, intervention quality, transfer and task completion by presentation mode. Track support usage descriptively, not as a penalty. Show feedback about what was learned and what evidence supports it; no misleading efficacy claims.

---

## 5. Accessibility is part of the engine contract

Target WCAG 2.2 AA for applicable web UI; verify with automated checks AND manual task walkthroughs. This is a target, not a compliance claim.

| Need | Required implementation | Acceptance |
|---|---|---|
| Blindness/low vision | Semantic object index, text observations, landmarks, labels, branch summaries, optional narration, screen-reader announcements | Complete crisis without canvas or sight |
| Colour vision differences | Icons, patterns, labels plus color; contrast states | Understand health/flow/warnings without hue |
| Hearing loss | Captions, transcripts, equivalent text/visual signals | Every audio cue has equivalent |
| Motor disabilities | Keyboard navigation, remapping if feasible, alternative controls, no drag-only or timed precision | Complete using keyboard alone |
| Reading difficulty | Text scaling, readable line spacing, plain-language variants, definitions and optional read-aloud | Read without clipping, no forced complex text |
| Motion sensitivity | Reduced motion, skip/cut cinematics, static camera and disable effects | No forced zoom, shaking or animation |
| Attention/cognitive needs | Optional guided steps, clear objectives, predictable controls, pause, revisit instructions | Player can adjust support without reset |
| Low-end devices | Reduced quality, WebGL fallback and persisted mode | Same outcome and evidence without GPU |

Notebook must provide accessible inspection, evidence, hypothesis, experiment, intervention, discrete time advance, branch/replay, reflection, transfer and settings. It is not a simplified curriculum. Implement equivalent action parity tests comparing state and event traces of identical choices in both modes.

Focus behavior: logical tab order, visible focus, restore focus to trigger after dialogs, Escape dismissal, no keyboard trap, skip links, roles used correctly, accessible names/values on controls, announce important changed state on demand or politely (avoid flooding); no live region for every frame. Maintain text zoom/reflow and practical touch targets. Test screen reader flows using available real assistive technologies, report which were tested. Support accessible labels in 3D via DOM rather than inaccessible canvas text.

Captions and narration: optional, speech must be user-controlled, no autoplay surprises, transcript for all cinematic speech. An absence of voice synthesis must not block play. If adding sound, use original/appropriately licensed ambient and effects, with mute and separate volume controls.

---

## 6. Claude implementation phases (execute in order)

For every phase: read relevant repo instructions; state scope and files; implement; run the actual discovered lint/typecheck/test/build commands; inspect in browser; update PROGRESS.md and relevant specifications; checkpoint commit if authorized; report remaining issues and do not proceed on a broken core. Do not force-push or overwrite uncommitted user work.

### Phase 0 — Audit and migration baseline

- Read AGENTS.md and CLAUDE.md first; then README, DESIGN, WORLD, ARCHITECTURE, PLAN, ROADMAP, INTELLIGENCE, ACCESSIBILITY, ACCEPTANCE, EVALUATION, PROGRESS and nested instructions.
- Inventory routes, packages, state stores, engine functions, scenario content, diagnostics, accessibility, existing assets, screenshots, build/test scripts and deployment target.
- Run baseline install (pinned toolchain), tests, type checks, build and app. Record exact commit, commands and results.
- Capture actual desktop, mobile and Notebook screenshots; perform one live end-to-end playthrough.
- Create a matrix of each advertised feature: working / partially working / placeholder / missing, file references and evidence.
- Write docs/implementation-audit.md, docs/visual-bible.md and migration decisions. Establish a branch/checkpoint.
- Gate: reproducible baseline and concrete integration plan. No mass rewrite.

### Phase 1 — Authoritative core and shared game session

- Map existing engine/diagnostic functions to a single action API and selectors.
- Add missing validation, scenario content integrity checks, snapshot/branch contracts, deterministic replay and persistence migration.
- Define scene entity mappings, observations, valid actions and presentation-neutral status text.
- Preserve existing functionality and test behavior with the same baseline fixtures.
- Gate: headless full crisis, replay and meaningful alternative branch; both presentations can bind to the same state.

### Phase 2 — Game shell, art kit, 3D technical prototype

- Replace dashboard layout with a game shell, settings, accessible nav, camera, rendering tiers and viewport.
- Establish palette, typography, lighting, physically composed materials and game HUD.
- Build a small high-quality scene slice: field, canal, reservoir, building, sensor, selectable obstruction.
- Create asset manifests, licenses, glTF pipeline, picking IDs and focus anchors. Verify actual browser rendering and asset loading.
- Gate: interact with world, select via keyboard/list, toggle quality, resize, navigate, and see real state change on at least one object. No static visual mockup.

### Phase 3 — Complete Harvest environment

- Create coherent terrain, buildings, fields, infrastructure, water, vegetation and decorative depth.
- Bind all significant model variables to meaningful scene feedback with thresholds, state interpolation and observable outcomes.
- Implement object selection, inspection, evidence collection, camera focus/reset, valid interventions and time controls.
- Implement healthy/degrading/recovering states and track scientific mapping in documentation.
- Gate: full primary scenario playable in 3D; correct and incorrect interventions produce different actual outcomes; visual feedback matches state. Record screenshots at initial, intervention and recovery states.

### Phase 4 — Archive, experiments, Basin

- Build field-journal presentation with real evidence, optional notes, hypothesis construction, confidence and review.
- Convert existing experiments/labs to small 3D interactive stations where appropriate; preserve keyboard/DOM controls, show inputs/outputs and units.
- Add actual flow overlays and causal dependency visualization linked to current scenario; distinguish observed, inferred and uncertain relationships.
- Connect every navigation/action to shared state; preserve progress across views.
- Gate: investigation can collect evidence, distinguish alternatives, run experiment and submit a supported hypothesis without visiting a separate fake dashboard.

### Phase 5 — Echo and counterfactual gameplay

- Render actual snapshots in same world, with synchronized views or switchable comparison.
- Add branch creation, labels, timeline scrub/step, restore/return, delta metrics and text comparison.
- Use actual snapshots and action history, not predefined before/after screenshots.
- Gate: identical pre-branch state; genuinely different post-intervention outcomes; original branch immutable; replay stable across save/reload.

### Phase 6 — Intelligence and educational progression

- Wire existing diagnostic and adaptive hint mechanisms to real interactions.
- Preserve ambiguity and uncertainty; add targeted probes, optional hints and non-punitive feedback.
- Add concept debrief, assessment instruments and transfer criteria. Verify causal system validity with representative scenarios.
- Gate: diagnostic outputs differ meaningfully for distinct plausible traces; ambiguous case abstains or reports uncertainty; every explanation traces to real evidence.

### Phase 7 — Complete accessible experience (built continuously, verified here)

- Implement any missing Notebook equivalents and accessible descriptions for every scene object.
- Verify full keyboard, focus, text scaling, high contrast, sound alternatives, motion reduction, and settings persistence.
- Add manual and automated parity scenarios. Verify fallback on unavailable WebGL and resume after mode switch.
- Gate: complete primary and transfer crises in both 3D and Notebook, with matching scientific state for identical action sequences; report actual assistive technology tests and known limitations.

### Phase 8 — City hub, opening, progress and second crisis

- Build 3D city overview tied to restored states and locked/unlocked districts.
- Add skippable in-engine intro using real assets; accessibility preferences before motion.
- Implement continue/new game, save/reload, reset confirmation and accessible district selection.
- Complete one transfer crisis in its own real 3D district (reuse existing scenario if suitable). Finish all previously advertised chapters according to audit before marking them available.
- Gate: start from fresh load, play crisis, transfer, debrief, return to visibly updated city and resume saved game.

### Phase 9 — Performance, reliability and polish

- Optimize geometry, textures, draw calls, batching/instancing, shader complexity, scene loading and memory. Avoid unnecessary shadows/postprocessing.
- Establish performance budgets on actual devices; use frame-time measurements, not unsupported FPS claims. Proposed initial target: stable 30 fps on declared lower-tier test device and 60 fps on a suitable desktop at configured quality, with measurements disclosed.
- Test mobile, keyboard, offline core assets after initial load if supported, browser refresh, context loss, corrupt saves, asset failures and repeated scene navigation.
- Add clear errors, loading progress, meaningful fallback, and no uncaught console errors.
- Polish camera, lighting, transitions, environmental feedback, captions and original/licensed audio. No extra features before quality gates.

### Phase 10 — Release and evaluation

- Run complete CI and regression suite; capture deterministic demo replay and screenshots.
- Verify production build and host compatible with existing deployment; no secrets or required API keys.
- Add public README with gameplay, controls, accessibility, simulation limitations, intelligence explanation, local launch commands and screenshots. Update all specs, asset attribution and evaluation methods.
- Prepare short judge demo and reproducible evaluation protocol. No invented user study, human outcomes or accessibility certifications.
- Gate: fresh checkout → install → build → launch → complete all released scenarios; actual acceptance matrix green or disclosed limitations with unshipped features clearly disabled/removed from advertised scope.

---

## 7. Acceptance test matrix

| Test | Required evidence |
|---|---|
| Opening | Real rendered scene, skip, reduced motion, accessibility settings before cinematic |
| Scene | Desktop and mobile screenshot, orbit/focus/reset, visible pickable entities |
| Evidence | Inspect world object and same Notebook object; matching evidence ID and values |
| Hypothesis | Supported/unsupported/ambiguous paths, confidence and revision |
| Experiment | Vary actual permitted input, compare output and record evidence |
| Intervention | Validate invalid actions; apply valid action; state changes only once |
| Simulation | Boundary/unit/conservation tests appropriate to model; deterministic seed; pause |
| Recovery | Actual state changes drive visible environmental changes across ticks |
| Echo | Branch independently, replay, compare, preserve original, reload |
| Intelligence | Distinct traces, uncertainty, targeted probe; no disability inference |
| Transfer | Novel context, no solution leakage, scoring criteria and feedback |
| Accessibility | Complete keyboard and nonvisual flow, captions, scaling, contrast, reduce motion |
| Mode parity | Same action sequence yields same scientific state and evidence in both modes |
| Persistence | New/continue/reset, preferences, branch history, schema migration |
| Resilience | No WebGL, load failure, context loss, corrupt save, low quality |
| Content | IDs/units/actions/references valid; all released districts playable |
| Production | Clean install, build, test, deploy smoke test; no placeholder controls |
| Evaluation | Documented instruments and disclosed evidence; no fabricated effectiveness |

Suggested verification artifacts: engine fixture results, E2E traces, before/after screenshots, actual accessibility test logs, performance report, asset manifest and demo replay seed/action list. Exact commands must come from the repository. A passing build alone is not sufficient.

---

## 8. Hackathon execution schedule (December 26–28)

A proposed compressed sprint, not a guarantee of completion. Prioritize vertical slices over simultaneous unfinished subsystems.

**Dec 26:** audit, preserve engine, establish art bible, build 3D shell and complete the core Harvest world slice. Verify shared action parity early.  
**Dec 27:** finish Harvest loop, Archive/lab/Basin/Echo, diagnosis and full accessible Notebook. Build 3D transfer crisis and city hub only after primary flow works.  
**Dec 28:** finish transfer, cinematic, persistence, accessibility parity, visual QA, performance, full CI, docs, demo and submission. Cut ornamental features first, never cut the accessible path or scientific correctness. If existing content is larger, mark unfinished districts unreleased.

Full release beyond the hackathon: complete all audited content, add more scenario assets, perform actual learner studies and assistive-technology testing, improve localization and production reliability.

---

## 9. Master Claude Code prompt

Copy this prompt into Claude Code from the repository root after placing this specification there. Run normal permission mode; do not use dangerous permission bypass.

```
Read AFTERMATH_COMPLETE_DEVELOPMENT_PLAN.md in full and all applicable
AGENTS.md/CLAUDE.md files first. You are the lead game developer and
educational simulation engineer for AFTERMATH.

Implement the plan from the existing repository, not a new disconnected
prototype. Start with Phase 0: audit actual files, content, simulation,
diagnosis, accessibility, tests and deployment. Run and document baseline.
Use the verified existing architecture and preserve functional behavior.
Reconcile conflicting requirements explicitly.

Then implement phases in dependency order. Work toward a complete real
3D game: city hub, Harvest world, interactive objects, inspection, labs,
causal overlays, interventions, visible consequences, actual counterfactual
Echo scenes, transfer crisis and polished in-engine opening. The scene
must be driven by authoritative simulation state, not fake metrics or
scripted success. Follow the original atmospheric, handcrafted art direction.
Avoid dashboard-style composition and placeholder geometry. Use original
or properly licensed scene assets with attribution.

Accessibility is mandatory throughout: an equivalent fully usable DOM
Notebook mode, keyboard navigation, clear focus, captions, reduced motion,
high contrast, adjustable typography and optional narration. Both modes
dispatch the same scientific actions and must have matching outcomes.
Keep the uncertainty-aware diagnosis and adaptive teaching transparent;
do not infer disability or punish a player for accessibility choices.
Keep local-first browser play and do not add required keys or services.

For each phase:
1. Identify the specific files/contracts to change and acceptance gates.
2. Implement only that coherent phase/slice and preserve current work.
3. Run real lint/typecheck/test/build commands and applicable E2E.
4. Load the app and inspect desktop/mobile and Notebook gameplay; verify
   real scene interactions and state effects, not merely screenshots.
5. Fix regressions, update PROGRESS.md and relevant docs, and report exact
   test results, unresolved limitations, asset licenses, next phase.
6. Checkpoint changes when authorized. Never force push or overwrite
   unrelated work. Stop to ask if a destructive change or new paid/API
   dependency is necessary.

Do not claim completion until all acceptance tests for released scope
pass. Prioritize a polished end-to-end primary crisis and a meaningful
transfer crisis, then finish remaining existing content. No fake ML,
fabricated user studies, made-up performance or accessibility claims.
Use actual repository evidence, not guessed package names or scripts.
Do not stop after proposing a redesign: implement and verify the game
phase by phase, preserving a runnable baseline throughout.

Begin with Phase 0 immediately.
```

### Resuming after a context reset

```
Read the development plan, AGENTS.md, CLAUDE.md, PROGRESS.md and the
latest implementation audit. Check git status and recent commits.
Verify the last completed phase's gates and run targeted regression tests.
Continue the first incomplete phase; do not repeat completed work or
declare completion without evidence. Update progress before ending.
```

### Review prompt

```
Review AFTERMATH against the development plan as an independent QA pass.
Play from a new session through Harvest and the transfer crisis in 3D
and Notebook. Verify actual state changes, hypotheses, interventions,
branches, persistence, keyboard and reduced motion. Inspect visuals at
desktop and mobile sizes. Run the real tests and production build.
For each failure, provide severity, reproducible steps, source location,
and fix/test evidence. Fix release blockers before calling the game done.
Do not invent results.
```

---

## 10. Release definition

AFTERMATH is done when its player can enter a real 3D city, explore a functioning simulated district, gather evidence, test a hypothesis, perform a real intervention, watch the world change, compare genuine alternative outcomes, explain the science, and transfer the principle to a new crisis. A player who cannot see, hear or manipulate the 3D scene must be able to complete the same meaningful educational tasks through the accessible presentation.

The experience must be attractive enough to play voluntarily and rigorous enough to demonstrate what it teaches, with honest limits.

Reference checked: public GitHub repository overview, https://github.com/TaH00R/aftermath. All implementation details beyond that overview require the local audit described above.
