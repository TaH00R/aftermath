# AFTERMATH

A learning game about a city that has stopped working. You restore it one crisis at a time, and each
crisis is a small simulation with real quantities. When an answer goes wrong, the game weighs several
explanations (a missing idea, unclear instructions, awkward controls), says when it cannot tell, and
suggests an experiment that would help separate them.

**[Play it in your browser](https://tah00r.github.io/aftermath/)**

The game runs entirely in the browser. It needs no server, account, API key or `.env` file.

![The Harvest crisis in 3D, partway through a season: a reservoir and compost store above three terraces, with the briefing open beside them.](docs/screenshots/harvest-3d.png)

## Screenshots

| | |
| --- | --- |
| ![Foundry at night: lit ducts carry power from a turbine past a broken line, bridged by a spare link, to a lit clinic.](docs/screenshots/foundry-3d.png) **Foundry: where the power goes** | ![Exchange on its first market day: three stalls with price posts, crates sold and wanted, and a rack of credits.](docs/screenshots/exchange-3d.png) **Exchange: stock, prices and cash** |
| ![The city with Fields and Foundry restored, green and lit, and Exchange still in ruins.](docs/screenshots/city-3d.png) **The city after two districts** | ![Harvest drawn as a flat diagram on a light, ruled-paper page.](docs/screenshots/harvest-notebook.png) **Harvest without 3D, in the Notebook design** |
| ![The landing screen, with a line drawing of the city's four districts.](docs/screenshots/landing.png) **Landing screen** | ![Archive's review, listing three pieces of evidence, the explanation that fits best and a suggested lab.](docs/screenshots/review.png) **Archive's review: what might explain the result** |
| ![The ratio blocks lab: three basins given four blocks each, one spilling, one full and one short.](docs/screenshots/lab.png) **A lab that tests one idea** | ![Echo, showing the steps of a season beside a what-if version that branches from it.](docs/screenshots/echo.png) **Echo: replay a decision and compare** |

The screenshots come from a scripted play-through, not from a real learner.

## Run the game

You need [Node.js](https://nodejs.org/) 22 or newer and [pnpm](https://pnpm.io/installation) 12
(the exact version is pinned in `package.json`).

```sh
git clone https://github.com/TaH00R/aftermath.git
cd aftermath
pnpm install
pnpm --filter @aftermath/web dev
```

Open <http://127.0.0.1:5173/>. If that port is taken, Vite prints the one it used instead.

To run the production build:

```sh
pnpm --filter @aftermath/web build
pnpm --filter @aftermath/web preview    # http://127.0.0.1:4173/
```

The build is a static site in `apps/web/dist`, and it can be hosted under any path.

### What you can play

| Crisis | About |
| --- | --- |
| Harvest | Sharing water and compost between terraces |
| Foundry (Blackout) | Deciding which loads on a power grid get electricity |
| Exchange | Prices, budget and profit in a market |

Each crisis runs the same way: read the briefing, inspect objects, claim what holds something back and cite
the readings that show it, make a plan, predict, and run it. Archive then weighs what might explain the
result and suggests a lab. Echo lets you change one decision and compare. A second attempt and a transfer
problem in another setting follow, and the district comes back in the city.

You choose access settings before anything else, including the 3D view or the Notebook, which has the same
controls as text, lists and tables. The 3D view needs WebGL2; without it, the Notebook opens. Progress is
saved in your browser only.

**Controls.** Everything works with Tab, Enter, Space and the arrow keys. In the 3D view you can also click or
tap objects, drag to turn, and use the wheel or the buttons to move closer. Nothing needs a drag, and nothing
is timed.

### What the simulations leave out

They are small models with whole numbers, made for teaching. Harvest has no weather, Foundry no losses or
voltage, and Exchange no competitors. They are not advice about farming, power systems or money.

### How Archive decides

It keeps several explanations open and weighs them with probability tables written by hand, not learned from
data. It says "not sure" when none stands out. It describes a line of reasoning in one crisis, never a
person. The access settings do not count as evidence; the chosen view is used only to suggest activities that
work in it. See the [model card](docs/evaluation/model-card.md).

Add `?lab=open` to the address for the design lab, a bar for comparing seven visual designs.

## Run the tests

```sh
pnpm check    # validates the content, then type checks and unit tests every package
```

The end-to-end test plays all three districts from start to finish in Chromium, using only the keyboard,
in both views and at phone width. It runs automated accessibility checks on each screen:

```sh
pnpm exec playwright install chromium    # once
pnpm --filter @aftermath/web build
pnpm --filter @aftermath/web e2e
```

Three more checks need the same build:

| Command | Checks |
| --- | --- |
| `pnpm --filter @aftermath/web e2e:shell` | The 3D scenes with a mouse and with a finger |
| `pnpm --filter @aftermath/web e2e:modes` | 12 screens in high contrast, forced colours, large text, 320 px and without WebGL |
| `pnpm --filter @aftermath/web e2e:faults` | Lost graphics, missing code, damaged saves, a page closed mid-run |

Add `--districts foundry` to `e2e` to play one district, or `--jobs 2` on a small machine. `--save-states` rewrites
the saved sessions in `apps/web/e2e/states`, which the screenshot tool opens.

## Other parts of the repository

### Python port

`apps/api` holds a Python port of the simulation and learning model, checked against fixtures exported
from the TypeScript engine. **There is no HTTP server to start yet**: the settings and database code
exist, but the endpoints do not. The game does not use this folder.

You need [uv](https://docs.astral.sh/uv/) and Python 3.12 or newer.

```sh
cd apps/api
uv sync
uv run pytest
uv run ruff check
uv run mypy
```

### Showcase sites

Five alternative websites for the project. Run any of them with its package name:

```sh
pnpm --filter aftermath-site-01-reconstruction dev
```

The others are `aftermath-site-02-popup`, `aftermath-site-03-signal`, `aftermath-site-04-field-map`
and `aftermath-site-05-film`. See [sites/README.md](sites/README.md).

### Synthetic evaluation

```sh
pnpm --filter @aftermath/research eval      # writes research/results/synthetic-eval.json
pnpm --filter @aftermath/research report    # writes docs/evaluation/synthetic.md from it
```

This tests the learning model on authored cases and simulated learners, not on people.

## Layout

| Path | Contents |
| --- | --- |
| `apps/web` | The game: React, Vite, three.js |
| `apps/api` | The Python port |
| `packages/simulation` | The simulation engine and learning model |
| `packages/contracts` | Shared TypeScript types |
| `content` | Scenarios, concepts, assessments and their JSON schemas |
| `research` | The synthetic evaluation |
| `sites` | The showcase sites |
| `brand` | Logo and mascot candidates |
| `docs/acceptance.md` | What is checked, by what, and what is still open |
| `docs/evaluation` | Model card, study protocol and synthetic results |
| `docs/screenshots` | The images in this README |

## Status

This is a work in progress, built with AI assistance.

- No study with learners has been run, so there is no evidence yet that it improves learning.
- Accessibility has been checked with automated tools and a keyboard walk of all three crises in both views.
  It has not been tested with a screen reader, and no conformance is claimed. [ACCESSIBILITY.md](ACCESSIBILITY.md)
  lists the results and the known limits.
- Frame rate has not been measured on a real graphics card or a real phone.
- The Nexus district has no crisis. It is shown as closed, and it does not count towards the city's recovery.

**What comes next:** [AFTERMATH_UPGRADE_PLAN.md](AFTERMATH_UPGRADE_PLAN.md) is the plan for the next phase. It is a direction, not
a list of finished features.

[PROGRESS.md](PROGRESS.md) records what is done, what was checked and what comes next.
[PLAN.md](PLAN.md) and [ARCHITECTURE.md](ARCHITECTURE.md) describe the intended design, including parts
that are not built.

## Licence

Aftermath's own code and content are under the [MIT licence](LICENSE).

That does not cover work by other people, which keeps its own terms. The `NOTICE.md` files in `sites` and `brand`
list it. In particular:

- `sites/03-signal/src/vendor/glyph-3d` came with **no licence**. Nothing here gives you a right to reuse it.
- `sites/01-reconstruction` uses GSAP, which has its own "no charge" licence and is not open source.

The game in `apps/web` uses neither. Its build carries the licence texts of its libraries and typefaces in `licences/`.
Its surface textures and sky panoramas are CC0 files from ambientCG and Poly Haven, listed in
[`apps/web/public/assets/NOTICE.md`](apps/web/public/assets/NOTICE.md). Its trees and rocks are made in Blender by `tools/blender/kit.py`.
