# AFTERMATH

A learning game about a city that has stopped working. You restore it one crisis at a time, and each
crisis is a small simulation with real quantities. When an answer goes wrong, the game weighs several
explanations (a missing idea, unclear instructions, awkward controls), says when it cannot tell, and
suggests an experiment that would help separate them.

**[Play it in your browser](https://tah00r.github.io/aftermath/)**

The game runs entirely in the browser. It needs no server, account, API key or `.env` file.

![The Harvest crisis after a season: terraces of crops at different heights below the reservoir, a village with windmills, and the goals in the corner.](docs/screenshots/harvest-3d.jpg)

## Films

<table>
<tr>
<td width="50%"><a href="https://tah00r.github.io/aftermath/film/aftermath-yc.mp4"><img src="docs/film/aftermath-yc.jpg" alt="Play the launch film: the words &quot;The city stopped working.&quot; over the ruined 3D city."></a><br><b>Launch film</b> (1 min 22 s)</td>
<td width="50%"><a href="https://tah00r.github.io/aftermath/film/aftermath-documentary.mp4"><img src="docs/film/aftermath-documentary.jpg" alt="Play the documentary: the US Northeast from orbit on the night of the 2003 blackout."></a><br><b>Documentary: systems fail together</b> (1 min 26 s)</td>
</tr>
</table>

Both films have a synthetic voice and captions. [docs/film](docs/film/README.md) has the transcripts, the source of
each fact and the picture credits.

## Screenshots

| | |
| --- | --- |
| ![The title screen: the word Aftermath and a Play button over the 3D city.](docs/screenshots/landing.jpg) **Title screen** | ![The city from above, with Fields restored and green, and Foundry and Exchange in ruins.](docs/screenshots/city-3d.jpg) **The city after one district** |
| ![Foundry at dusk: generators, yards, a clinic, homes and a workshop joined by power lines, one of them failed.](docs/screenshots/foundry-3d.jpg) **Foundry: where the power goes** | ![Exchange before it opens: three stalls with price posts and a rack of credits.](docs/screenshots/exchange-3d.jpg) **Exchange: stock, prices and cash** |
| ![Nexus: four districts joined by dotted lines, with the goals for six weeks.](docs/screenshots/nexus-3d.jpg) **Nexus: the whole city as one system** | ![A lab: three glass columns with rings at the level each needs.](docs/screenshots/lab.jpg) **A lab that tests one idea** |
| ![Archive's review: three pieces of evidence, the explanation that fits best and a suggested lab.](docs/screenshots/review.jpg) **Archive's review: what might explain the result** | ![Rewind: the steps of a season beside a what-if that branches from it.](docs/screenshots/echo.jpg) **Rewind: change one decision and compare** |
| ![My progress: a map of the ideas in each district, some with a star.](docs/screenshots/progress.jpg) **My progress: a map of the ideas** | ![Harvest as a flat drawing with number fields beside it.](docs/screenshots/harvest-notebook.jpg) **Harvest in the Notebook, without 3D** |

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
| Nexus (the finale) | The whole city for six weeks: power, water, food and credits feed each other. Opens when the other three are solved |

Each district runs the same way: read the mission, make a plan, predict what will happen if you like, and run it.
A line on the screen says what to do next. Archive then weighs what might explain the result and suggests a lab.
Rewind lets you change one decision and compare. A second try with other numbers and two problems in another
setting follow, and the district comes back in the city. **Practise** gives any crisis again with new numbers.

You choose how to play before anything else: how much help you want, and the 3D world or the Notebook, which has the same
controls as text, lists and tables. A short intro then shows how the city fell; it can be paused or skipped. The 3D view needs WebGL2; without it, the Notebook opens. Progress is
saved in your browser only.

**Controls.** Click or tap things in the world, or use the numbered tools along the bottom. Nothing needs a drag, and
nothing is timed. Everything also works with Tab, Enter and the arrow keys.

| Key | Does |
| --- | --- |
| `1` to `7` | Open a tool |
| `Space` | Run or pause |
| `N` | Select the next thing in the scene |
| `W` `A` `S` `D` | Move the view |
| `Q` `E`, `+` `-`, `R` | Turn, move closer or farther, reset |
| `Esc` | Close |

The shortcuts can be turned off in Settings. Sound is off until you turn it on there.

### What the simulations leave out

They are small models with whole numbers, made for teaching. Harvest has no weather, Foundry no losses or
voltage, and Exchange no competitors. [docs/CITY_SYSTEM.md](docs/CITY_SYSTEM.md) gives the rules and limits of the finale. They are not advice about farming, power systems or money.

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
in both views and at phone width, and one game from the first crisis to the finale. It runs automated accessibility checks on each screen:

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
| `docs/CITY_SYSTEM.md` | The rules of the finale and of the practice crises |
| `docs/evaluation` | Model card, study protocol and synthetic results |
| `docs/screenshots` | The images in this README |

## Status

This is a work in progress, built with AI assistance.

- No study with learners has been run, so there is no evidence yet that it improves learning.
- Accessibility has been checked with automated tools and a keyboard walk of all three crises in both views.
  It has not been tested with a screen reader, and no conformance is claimed. [ACCESSIBILITY.md](ACCESSIBILITY.md)
  lists the results and the known limits.
- Frame rate has not been measured on a real graphics card or a real phone.
- The finale and the practice crises are in the TypeScript engine only, not in the Python port.
- The game is in English only.

**The plan:** [AFTERMATH_UPGRADE_PLAN.md](AFTERMATH_UPGRADE_PLAN.md) is the plan this version was built from.
[docs/acceptance.md](docs/acceptance.md) says which of its release gates pass and which need a person.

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
Its buildings, food and props are from [Kay Lousberg's KayKit packs](https://www.kaylousberg.com) (City Builder Bits, Medieval
Hexagon Pack, Restaurant Bits), its surface textures from [ambientCG](https://ambientcg.com) and its skies from
[Poly Haven](https://polyhaven.com). All are CC0 1.0. The sources are listed in
[`apps/web/public/assets/NOTICE.md`](apps/web/public/assets/NOTICE.md). Its trees and rocks are made in Blender by `tools/blender/kit.py`.

The documentary in `docs/film` uses public-domain pictures from NOAA, Wikimedia Commons and NASA.
[docs/film/README.md](docs/film/README.md) lists them.
