# Demo film

`apps/web/e2e/demo.mjs` plays the real game by script, with a drawn cursor, and records it: 1920 x 1080, 30 frames a second, captions under the picture and in `demo.srt`, no sound. The numbers come from the simulation. It is not a recording of a learner. It needs ffmpeg, and a GPU makes it faster. Every scene but the first starts from a session saved from the scripted walks (`apps/web/e2e/states`).

```sh
pnpm --filter @aftermath/web build
node apps/web/e2e/demo.mjs --out shots/demo             # films the six scenes; --only fields,rewind for some of them
node apps/web/e2e/demo.mjs --join --out shots/demo      # demo.mp4 and demo.srt
```

The scenes: the title and how to play; a season with equal shares (1,468 kg, no goal met); Archive's review and the ratio blocks lab; Rewind with shares by need (2,000 kg, every goal met); the finale in the Nexus; the restored city, My progress and the Notebook.

`node apps/web/e2e/intro.mjs` films the game's intro by itself (45 s).

# Script for a demo by hand


About three minutes. Every number below comes from the scripted walk (`apps/web/e2e/play.mjs`), so it gives the same result each time. The captions can be read out or shown.

| Time | Do | Caption |
| --- | --- | --- |
| 0:00 | Title, Play, show the access settings, Continue | "You choose how to work before anything else. Every choice has the same game behind it." |
| 0:15 | Two captions of the opening, then skip. The city | "The city stopped working. Each district comes back when you understand what went wrong." |
| 0:30 | Enter Fields. Plan: give 333, 333 and 334 litres, and 5 compost to each terrace | "Equal shares look fair." |
| 0:50 | Lowland C: take readings, open "Work out what holds Lowland C back", claim "It gets less water than it needs", cite Water allocated and Water demand | "A claim needs readings. Archive says what they support, not whether you are right." |
| 1:10 | Predict a total harvest of 1,900 kg. Run the season | "The scene shows only what the simulation computes. 1,468 kg, and water runs off the terraces that had enough." |
| 1:30 | See what Archive noticed. Open the ratio blocks lab | "Archive keeps several explanations open, and says how sure it is." |
| 1:50 | Rewind: branch, share 200, 300 and 500 litres with 15 compost on Terrace B, run, switch between the timelines | "Change one decision, and compare. A what-if never counts as evidence about you." |
| 2:15 | City, enter Foundry, run a night with the spare link on the wrong line | "A different problem. The clinic is dark, but the fault is further up." |
| 2:40 | Open the Notebook in the middle of the run | "The same crisis without 3D: same controls, same state." |
| 2:50 | City, Practise Nexus: 25 kW to the pump, 5 to the market, run a week | "One city: power, water, food and money feed each other. No study has been run yet. What we can show is how it works, and how it was checked." |
