# Showcase sites

Five separate takes on one website for Aftermath. Each folder is a complete, standalone project with
its own idea, its own technique and its own dependencies. One will be chosen, or parts will be
combined. They share only the engine, the copy and the rules on this page.

| Folder | Working title | Technique |
| --- | --- | --- |
| `01-reconstruction` | Reconstruction | three.js scene driven by GSAP ScrollTrigger |
| `02-popup` | Pop-up field guide | Papercraft pop-up diorama |
| `03-signal` | Signal | 3D figures made of glyphs, ASCII effects |
| `04-field-map` | Field map | React 19, shadcn components, Fabric Kit |
| `05-film` | The film | A short motion-design film and a lean page around it |

## What Aftermath is

A learning game about a city that has stopped working. The learner restores it one crisis at a time.
Each crisis is a small, honest simulation with real quantities. The first is Harvest: share 1,000
litres between three terraces that need 200, 300 and 500, and put 15 units of compost where they
count.

The part that matters most is what happens after a wrong answer. The game keeps several
explanations open at once (a missing idea, unclear instructions, awkward controls, a guess), updates
their probabilities from what it observes, says when it cannot tell, and picks the next experiment
that would best separate them. It also offers the same crisis as a 3D scene or as structured text,
with the same rules and the same result.

Read `PLAN.md`, `WORLD.md`, `DESIGN.md` and `ACCESSIBILITY.md` at the repository root. They are
short.

## What is true today

`shared/status.ts` is the record. In short: the Harvest engine, the knowledge tracing with barrier
hypotheses, and the director are built and tested. The playable crisis is in progress. Blackout,
Exchange, the study with learners and the accessibility audit are planned.

A site that makes the project look further along than this is a failed site, however good it looks.

## Rules that do not bend

1. Every result on the page comes from the engine at run time, through `@aftermath/showcase`.
   No typed-in outcomes, no mocked numbers, no invented screens presented as the product.
2. Copy comes from `shared/copy.md`. No testimonials, user counts, partners, awards, benchmarks or
   comparisons. No "proven", "validated" or "compliant".
3. Show `STATUS` as written, including what is planned.
4. Keep the model note beside the Harvest instrument and the honesty line beside the mastery
   estimate. Both are in the copy deck.
5. Keep the line about AI assistance in the footer.
6. Every third-party asset, font, library, effect and sound is listed in the variation's
   `NOTICE.md` with its source and licence. If a licence is missing or unclear, say so there. Do not
   guess one.
7. No trackers, no analytics, no requests to other hosts at run time. Fonts are bundled.

## What every variation contains

The order and the form are yours. The content is not optional.

1. An opening that states the premise and the status line.
2. The Harvest instrument, live: `runHarvestDemo`. Water and compost per field, an optional
   prediction, the result per field with its limiting factor, runoff, the target, the engine's
   explanation, the fingerprint, and the three example plans from the copy deck.
3. The diagnosis instrument, live: `diagnoseDemo`. Choose observations from `EVIDENCE_OPTIONS`, see
   the probability of each explanation, whether the model abstains and why, and what the director
   would offer next.
4. The mastery instrument, live: `traceMasteryDemo`. Add answers (right or wrong, with or without
   help) and watch the estimate and its band move.
5. More than one way in: the site itself offers a text view of its main scene and a reduced-motion
   mode, and explains the game's modes.
6. The city and the four tools, each with its real state.
7. What is built, and what this is not.
8. Footer.

## The shared kit

```ts
import {
  runHarvestDemo, harvestLimits,            // one season of the real Harvest crisis
  diagnoseDemo, EVIDENCE_OPTIONS,           // the real posterior and the director's ranking
  traceMasteryDemo, masteryConcepts,        // the real knowledge-tracing update
  STATUS, STATE_LABEL, STATE_SYMBOL,        // what is built
  content, harvestScenario,                 // the authored curriculum, if you need labels
} from "@aftermath/showcase";
```

Types and comments are in `shared/demos.ts` and `shared/status.ts`. `shared/demos.test.ts` shows
each call with real inputs. These files, `packages/`, `content/` and `tools/` are read-only for site
authors. If something is missing, work around it inside your folder and report it.

Things worth knowing:

- `runHarvestDemo` returns `ok: false` and the engine's message when a plan is impossible, for
  example more than 1,000 litres. Show that message.
- Water above a field's demand is allowed. It becomes runoff. That is the point of the lesson.
- All quantities are whole numbers.
- `diagnoseDemo([])` abstains. So does one observation. This is intended and worth showing.
- Probabilities are estimates from authored likelihood tables. Show them as rounded percentages or
  bars with labels, never as scores of a person.

## Project setup

Each variation is its own project and does not join the repository's workspace. Use this shape.

`pnpm-workspace.yaml` in the variation folder:

```yaml
packages: []
allowBuilds:
  esbuild: true
```

`vite.config.ts`:

```ts
import { resolve } from "node:path";
import { defineConfig } from "vite";

const repo = resolve(import.meta.dirname, "../..");

export default defineConfig({
  base: "./",
  resolve: {
    alias: {
      "@aftermath/contracts": resolve(repo, "packages/contracts/src/index.ts"),
      "@aftermath/simulation": resolve(repo, "packages/simulation/src/index.ts"),
      "@aftermath/showcase": resolve(repo, "sites/shared/index.ts"),
    },
  },
  server: { host: "127.0.0.1", fs: { allow: [repo] } },
  build: { target: "es2022" },
});
```

`tsconfig.json` extends `../../tsconfig.base.json` and repeats the three aliases under `paths`.
`01-reconstruction` has a working copy of all of this. TypeScript is strict. `pnpm build` runs the
type check and then Vite, and must pass with no errors.

Scripts every variation provides: `dev`, `build`, `preview`, `typecheck`.

## Design

`DESIGN.md` fixes the art direction: atmospheric ecopunk, abandoned concrete, moss, weathered
scientific instruments, green infrastructure coming back. It also fixes the palette and the type.

| Token | Hex | Contrast on obsidian |
| --- | --- | --- |
| obsidian | `#101719` | |
| ruins | `#25322F` | |
| moss | `#607C6B` | 4.0 to 1: large text, borders and graphics only |
| recovery | `#A8D5BA` | 11 to 1 |
| warning | `#D8A65D` | 8 to 1 |
| critical | `#CB6262` | 4.7 to 1 |
| scientific | `#739FBD` | 6.4 to 1 |
| text | `#E0ECE7` | 15 to 1 |

Type: Space Grotesk for headings, Inter for body, IBM Plex Mono for instrument readouts. Bundle them
with the `@fontsource` packages.

A variation may add tones its medium needs, such as paper stock, and must check the contrast of
every pair it uses for text. The eight colours stay the anchors.

Each variation should be recognisably its own. Spend the boldness on one idea and keep the rest
quiet. Avoid the things that make a page look generated: an uppercase tracked label above every
heading, numbered markers on things that are not a sequence, rows of identical rounded cards, glass
panels, neon gradients, one coloured word in a headline, an arrow after every link, every section
fading up on scroll.

Motion that the visitor did not ask for is used sparingly and for a reason. Motion that answers an
action is welcome when it shows what changed.

## Accessibility floor

The project targets WCAG 2.2 AA and claims nothing. Each variation must:

- Work with a keyboard alone. Visible focus, logical order, a skip link, no traps.
- Use native controls for the instruments: range or number inputs, buttons, radio groups. Custom
  visuals sit on top of real controls, never instead of them. Nothing depends on dragging,
  hovering or precise pointing.
- Never signal a state by colour alone. Add a symbol and a word.
- Give every canvas a text equivalent that says what the scene shows, with the quantities. Offer
  the `Show as text` switch.
- Respect `prefers-reduced-motion` and offer the same choice as a control. The reduced version is a
  complete page, not a broken one.
- Announce results through one restrained live region. Do not flood it.
- Reflow at 320 px wide and at 200% zoom without losing content. Touch targets at least 24 px.
- No flashing. No sound unless the visitor turns it on. Captions and a transcript for any film.
- Read correctly with scripts off as far as the copy goes, and say that the instruments need
  scripts.
- Work without WebGL. Show the text view and say why.

## Performance

- The text and the first instrument are usable before any 3D loads. Load the scene after.
- Cap the pixel ratio, pause rendering when the tab is hidden or the canvas is off screen.
- Aim for under 2.5 MB transferred on first load, not counting a film.
- Procedural geometry or assets with a recorded licence only. No scraped artwork.

## Checking your work

Build, then look at it. From the variation folder:

```sh
pnpm install && pnpm build
node ../../tools/shot.mjs --serve dist --out shots --scroll 0,0.25,0.5,0.75,1 --axe --tab 25
node ../../tools/shot.mjs --serve dist --out shots --name reduced --reduced-motion --scroll 0,0.5,1
```

`tools/shot.mjs` serves the folder on a private port, captures 1440x900 and 390x844, reports
console errors, runs axe and lists the tab order, then exits. `--strict` makes it fail on errors.
`--eval` runs a script before capture, which is how to check an instrument after a click. Open the
images and judge them as a designer would. Fix what looks wrong and capture again.

Screenshots come from software rendering. Frame rates there say nothing about real hardware, so do
not report any.

## What to hand back

In the variation folder:

- `README.md`: the idea in a paragraph, how to run it, what you checked with the actual commands and
  their results, what you did not check, and known gaps.
- `NOTICE.md`: every third-party thing with source and licence.
- A build that passes, and screenshots in `shots/` (not committed).

Do not report a frame rate, a load time, a Lighthouse score or an accessibility result that you did
not measure. Automated checks support a manual look. They do not replace it.
