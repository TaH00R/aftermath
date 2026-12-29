# Films

Two short films about Aftermath. Both have a computer voice and captions in the picture.
The captions are also in the `.srt` files.

| Film | Length | Play in the browser | File |
| --- | --- | --- | --- |
| Launch film | 1 min 22 s | [aftermath-yc.mp4](https://tah00r.github.io/aftermath/film/aftermath-yc.mp4) | [aftermath-yc.mp4](aftermath-yc.mp4) (9 MB) |
| Documentary: systems fail together | 1 min 26 s | [aftermath-documentary.mp4](https://tah00r.github.io/aftermath/film/aftermath-documentary.mp4) | [aftermath-documentary.mp4](aftermath-documentary.mp4) (11 MB) |

The browser links work after the site is deployed from `main`.

## How they were made

- A script tool (launch-film) put each film together from a short written script.
- The game footage is the real game in its full setting, played by script (`apps/web/e2e/reel.mjs`).
  The screens are real screenshots (`apps/web/e2e/shots.mjs`). No learner is shown.
- The voice is synthetic (Kokoro-82M, Apache-2.0). The music was written by the tool and played with CC0 samples.
- The films were made with AI assistance, like the rest of the project.

The films say what the game is built for. They do not report a study. No screen reader has been used with the game
yet: [ACCESSIBILITY.md](../../ACCESSIBILITY.md) lists what was tested.

## Numbers in the launch film

All come from the game itself.

- **1,468 kg:** the Harvest result with equal shares (333, 333 and 334 L of water, 5 compost units each).
  Lowland C gets 334 of the 500 L it needs, Terrace B gets 20 of 30 nutrient units, and Terrace A loses 133 L as runoff.
- **1,800 kg:** the Harvest goal, "Harvest at least 1,800 kg so the settlement eats through winter".
- **Seven explanations:** the number that Archive's review weighs.
- **0 accounts or paid services:** the game runs in the browser with no server, account or key.

## Facts in the documentary

| Words in the film | Source |
| --- | --- |
| On 14 August 2003, three power lines in Ohio touched trees that had grown too tall. | U.S.-Canada Power System Outage Task Force, [Final Report on the August 14, 2003 Blackout in the United States and Canada: Causes and Recommendations](https://www.energy.gov/oe/downloads/blackout-2003-final-report-august-14-2003-blackout-united-states-and-canada-causes-and), April 2004. From 15:05 to 15:41 EDT, three FirstEnergy 345 kV lines tripped after tree contacts. The report says the trees grew too tall, "not because the lines sagged into short trees". |
| Just after four, the failure began to spread. Seven minutes later, parts of eight states and Ontario were dark. | The same report. The Sammis-Star line tripped at 16:06 EDT, and "within seven minutes the blackout rippled from the Cleveland-Akron area across much of the northeast United States and Canada". |
| About fifty million people. Not one failure, but several. | The same report: "an estimated 50 million people" in Ohio, Michigan, Pennsylvania, New York, Vermont, Massachusetts, Connecticut, New Jersey and Ontario. The report gives several causes. |
| For two thousand years, the rice terraces of the Ifugao have followed the shape of the mountains. | UNESCO World Heritage List, [Rice Terraces of the Philippine Cordilleras](https://whc.unesco.org/en/list/722/) (no. 722): "For 2,000 years, the high rice fields of the Ifugao have followed the contours of the mountains." |
| The game: one reservoir, three terraces, the grid at night, seven explanations. | This repository: `content/scenarios/` and Archive's review. |

## Picture credits (documentary)

- [2003 North American Blackout Before](https://commons.wikimedia.org/wiki/File:2003_North_American_Blackout_Before.jpg) and
  [2003 North American Blackout After](https://commons.wikimedia.org/wiki/File:2003_North_American_Blackout_After.jpg):
  imagery data from NOAA and the Defense Meteorological Satellite Program, 13 August 2003 at 21:21 EDT and 14 August 2003
  at 21:03 EDT. Public domain.
- [Banaue Rice Terrace Close Up (2)](https://commons.wikimedia.org/wiki/File:Banaue_Rice_Terrace_Close_Up_(2).JPG):
  Agricmarketing at English Wikipedia. Public domain.
- [Night Earth Observation taken by the Expedition 25 crew](https://images.nasa.gov/details/iss025e010716): NASA JSC.
  Credit NASA. NASA does not endorse this project.

## Transcript: launch film

The city stopped working. Your job is to find out why.

Aftermath is an investigation game. You rebuild a city by understanding how it works.

In the Fields, one reservoir holds a thousand litres, and three terraces need it.

You split the water and the compost, predict the harvest, then run the season.

Equal shares feel fair. In this run they grew 1,468 kilos. The settlement needed 1,800.

So you look closer. The lowland runs short of water.

Archive weighs seven explanations against what you did, and names the one that fits best.

In Rewind, you change one decision and compare two timelines.

Observe. Explain. Test. Then carry the idea somewhere new.

The Foundry asks the same question of a power grid at night.

The Exchange asks it again, of a market.

The Notebook plays the same simulation as text, for keyboards and screen readers.

Every control works from the keyboard. Contrast, text size and narration are settings.

The whole game runs in your browser. No account, no paid service.

Each district comes back when you understand what went wrong in it.

Aftermath. Play it free, in your browser.

## Transcript: documentary

On the fourteenth of August 2003, three power lines in Ohio touched trees that had grown too tall.

Just after four that afternoon, the failure began to spread. Seven minutes later, parts of eight states and Ontario were dark.

About fifty million people. Not one failure, but several, one after another.

Every city runs on systems like this: power, water and goods, each one tied to the others.

Some are very old. For two thousand years, the rice terraces of the Ifugao have followed the shape of the mountains.

Systems fail together. To bring one back, you have to see how it works.

Aftermath is a game about that. In the Fields, you share one reservoir between three terraces, predict the harvest, and run the season.

In the Foundry, you send power through a grid at night.

When a plan fails, the game weighs seven explanations, and names the one that fits best.

A district comes back when you understand what went wrong in it.

Three power lines, and some trees. Understand the system, and you can bring it back.
