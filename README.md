# AFTERMATH

A learning game about a city that has stopped working. You restore it one crisis at a time, and each
crisis is a small simulation with real quantities. When an answer goes wrong, the game weighs several
explanations (a missing idea, unclear instructions, awkward controls), says when it cannot tell, and
suggests an experiment that would help separate them.

The game runs entirely in the browser. It needs no server, account, API key or `.env` file.

![The Harvest crisis in the 3D view: a reservoir, a compost store and three terraces, beside controls for sharing out water and compost.](docs/screenshots/harvest-3d.png)

## Screenshots

| | |
| --- | --- |
| ![The landing screen, with a line drawing of the city's four districts.](docs/screenshots/landing.png) **Landing screen** | ![Harvest drawn as a flat diagram on a light, ruled-paper page.](docs/screenshots/harvest-notebook.png) **Harvest without 3D, in the Notebook design** |
| ![Archive's review, listing three pieces of evidence, the explanation that fits best and a suggested lab.](docs/screenshots/review.png) **Archive's review: what might explain the result** | ![The ratio blocks lab: three basins given four blocks each, one spilling, one full and one short.](docs/screenshots/lab.png) **A lab that tests one idea** |
| ![Echo, showing the steps of a season beside a what-if version that branches from it.](docs/screenshots/echo.png) **Echo: replay a decision and compare** | |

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

You choose access settings before anything else, including a structured text view or a 3D view. The
3D view needs WebGL2; without it, the game shows a drawing. Progress is saved in your browser only.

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

`e2e:shell` checks the 3D scene with a mouse and with a finger.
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
| `docs/evaluation` | Model card, study protocol and synthetic results |
| `docs/screenshots` | The images in this README |

## Status

This is a work in progress, built with AI assistance.

- No study with learners has been run, so there is no evidence yet that it improves learning.
- Accessibility has been checked with automated tools and a keyboard walk of Harvest. It has not been
  tested with a screen reader, and no conformance is claimed.
- In the 3D view, Harvest has a modelled scene. Foundry and Exchange show labelled blocks, and the city
  screen is a 2D plan.

[PROGRESS.md](PROGRESS.md) records what is done, what was checked and what comes next.
[PLAN.md](PLAN.md) and [ARCHITECTURE.md](ARCHITECTURE.md) describe the intended design, including parts
that are not built.

## Licence

The repository has no licence file yet. Third-party assets in `sites` and `brand` are credited in the
`NOTICE.md` files there.
