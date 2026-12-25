# Mascot candidates 01 to 10: instruments

Ten candidates for the body of Archive. The family is "things that outlived the city": field instruments and small machines that continued to work.

Nothing here was tested with users. No trademark search and no web search was made. The names and the resemblance notes come from what the author knows.

## How to view the gallery

The gallery is `index.html`. It reads `mascots.json` with `fetch`, so open it over http, not as a file.

- Serve this folder with a static file server, then open `index.html`.
- Example (standard Python, not run by the author): `python3 -m http.server 8000 --directory brand/mascots/instruments`.
- For screenshots, run this from the repository root where the project toolchain is installed:
  `node tools/shot.mjs --serve brand/mascots/instruments --out brand/mascots/instruments/shots/final --viewports 1600x1000 --wait 600 --selector "#large" --name large`
- Other selectors: `#sheet` (the comparison rows), `#m01` to `#m10` (one candidate), `#developed` (the top three), `#d01`, `#d04`, `#d05` (one developed card).
- Do not use `--full` for this page. The page is about 14,000 px high. In one full-page capture, the image showed the top of the page again from about 8,200 px down. Capture by section.

The gallery shows:

- the set: each candidate large on obsidian, then the comparison rows on obsidian, on the light ground (`#E0ECE7`), in one colour at 48 and 24 px, and the 24 px raster enlarged;
- one card for each candidate at 256, 96, 48 and 24 px on the two grounds and in one colour, with its text and its critique;
- the top three with three poses, a 24 px glyph and notes on movement.

## The ten

| # | Name | What it is | Drawing style |
| --- | --- | --- | --- |
| 01 | Clino | A school clinometer: a protractor that leans, with a plumb line and a washer. | instrument diagram with tick marks |
| 02 | Neap | A marker buoy from the dry reservoir. It keeps its waterline. | two-tone silhouette |
| 03 | Treadle | The head of a treadle sewing machine. It mends, and it can take a seam out again. | coarse pixel grid |
| 04 | Caret | Wing dividers that walk and step off equal distances. | single-weight line |
| 05 | Yaw | A windsock. The angle of its sleeve shows how sure it is. | a few flat geometric shapes |
| 06 | Glim | A storm lantern that someone left burning. | faceted low-poly |
| 07 | Cirka | Flip-dots that make the sign for "approximately". | dot matrix |
| 08 | Rawin | A weather balloon with a small instrument box that looks around. | soft rounded form |
| 09 | Kymo | A barograph that writes a pressure diary on a paper drum. | layered paper cut-out |
| 10 | Fount | A cast-iron hand pump. It needs a little water before it gives water. | stamp with negative space |

The ten use the ten drawing styles of the brief, one each. Only Rawin has a face. The others show their state with a gesture.

## Top three

1. **Clino.** It shows doubt with its own body: the line swings between two ticks and then stops on one. The tilt gives it character with no face. The author knows no character like it.
2. **Caret.** It is the only candidate that walks, so it can go to a thing and point at it. Its poses come from the real movement of the tool. The line drawing works as a glyph almost unchanged.
3. **Yaw.** One part moves, and the angle of that part shows how sure the helper is. The three states have three different silhouettes, so they read at small sizes and with no colour.

Runners-up: Fount (the strongest silhouette at each size, but only one lever moves) and Neap (calm and clear, but it can only lean and rock).

Each of the three has a folder (`clino/`, `caret/`, `yaw/`) with these files:

- `looking.svg`, `unsure.svg`, `pleased.svg`: the three poses;
- `glyph-24.svg`: a one-colour glyph on a 24 unit grid that uses `currentColor`;
- `motion.md`: how it moves, with a line for reduced motion.

## What each candidate could be mistaken for

- **Clino.** No known character. The weight is a round washer, because a faceted green plumb bob is the marker in The Sims. In one colour at small sizes it can read as a boat hull or a bowl. In the pleased pose, the arc below the ring can read as a small smile.
- **Neap.** In one colour at 24 px it can read as a chess pawn or a game piece. A roly-poly toy moves in the same way.
- **Treadle.** The side view of an old sewing machine is the usual pictogram for tailoring, and it brings the old Singer machines to mind. At 24 px it can read as a microscope.
- **Caret.** It makes the letter A, and a ring on two legs reads as a stick figure. The emblem of the Freemasons shows a similar tool. Drawing compasses are a common icon for design tools.
- **Yaw.** A windsock is the picture on the road sign for side wind, so it must not go inside a triangle. It can read as a figure that points. When it hangs, it can read as a flag at half-mast.
- **Glim.** Lantern characters exist in games, for example the Pokemon Lampent. A light is near to the light bulb that the brief forbids. The glow is amber because a green lantern is the emblem of a comic-book hero. Two facets use the `critical` red.
- **Cirka.** It is a sign and not a creature, so it is near to the logo ideas. A matrix of round dots is common in technology marks.
- **Rawin.** This is the highest risk of the set. Balloon creatures exist, for example the Pokemon Drifloon, a balloon with a yellow cross on its face. In round 3 the amber patch moved from the balloon to the box for this reason. A rounded box with two dot eyes is a common robot design. It is also the most cute candidate.
- **Kymo.** No known character. A pen that draws a line on paper can bring to mind a heart monitor or a lie detector.
- **Fount.** A vessel with a spout brings to mind the teapot from Beauty and the Beast if it gets a face, so Fount has no face.

Animated web series give faces and limbs to many everyday objects. The author did not check each object against them.

Notes on the names:

- Neap is one letter swap from NAEP, a school test programme in the United States.
- Caret is also the text cursor and the name of a statistics software package.
- Yaw and Rawin are also given names.
- Kymo is near to Kymco, the name of a scooter maker.
- Treadle and Fount are common nouns, and some companies use such words as names.
- Clino, Glim and Cirka: the author knows no product or character with these names. This is not a search result.

## Critique rounds

Each entry in `mascots.json` has the critique of each round, and the gallery shows it below the candidate. Summary:

- **Round 1.** All ten were drawn and viewed at each size. Faults: a painted line that disappeared in one colour (Clino), a chain that read as dots (Neap), a weather screen that read as an animal (Jalu), a line that was too thin (Caret), a sleeve that read as a scythe (Yaw), a flame that read as a lightning bolt (Glim), a pivot that read as an eye (Kymo).
- **Round 2.** All ten were redrawn. Jalu, the weather screen, read as furniture after the second drawing. It was dropped and Treadle replaced it. The two Jalu drawings are in `dropped/`.
- **Round 3.** Treadle got two more versions. The sleeve of Yaw became one curved shape with slits. The washer of Clino became an open ring. The rings of Cirka became thicker. The patch of Rawin moved from the balloon to the box. A test with an open window in Glim read as an eye and was removed.

One rule came from round 1. Moss is the only palette colour with sufficient contrast on the two grounds (calculated: 4.0 to 1 on obsidian, 3.8 to 1 on the light ground). Thus moss carries each silhouette, and details that must stay in one colour are open gaps, not paint.

## Limits

- The set is mostly green for the reason above. A second colour that works on the two grounds would help.
- Amber on moss is 2.1 to 1 and the recovery colour on moss is 2.8 to 1. Details in these colours are decoration. The form does not depend on them.
- At 24 px only the top three have a glyph that was drawn for that size. For the others, the gallery shows the full drawing at 24 px.
- The numbers for the slit and the ticks of Clino and for the bands of Yaw were calculated with sine and cosine and then written into the files as path data.
- In the poses of Caret, the marks that it draws have a thinner line than its body.
- The poses are still drawings. No animation was made.

## Files

| Path | Content |
| --- | --- |
| `index.html` | The gallery. |
| `mascots.json` | One entry for each candidate: number, file, name, idea, style, product behaviours, resemblance note, critique. |
| `01-clino.svg` to `10-fount.svg` | The ten candidates. Each has a 512 by 512 view box, a title and a description, and only shapes and paths. |
| `clino/`, `caret/`, `yaw/` | Poses, glyph and motion notes of the top three. |
| `dropped/` | The two drawings of Jalu. |
| `shots/` | Screenshots of each round and of the final gallery. Git ignores this folder. |

## Ideas, written before the first drawing

Thirty ideas came first. Idea 31 came after round 2, when candidate 03 was replaced.

| # | Idea | Result |
| --- | --- | --- |
| 1 | School clinometer: protractor with a plumb line | Candidate 01, Clino |
| 2 | Marker buoy that stands in the dry reservoir | Candidate 02, Neap |
| 3 | Louvered weather screen on stilts | Drawn two times as Jalu, then dropped. It read as an animal, then as furniture. |
| 4 | Dividers that walk and step off distances | Candidate 04, Caret |
| 5 | Windsock on a pole | Candidate 05, Yaw |
| 6 | Storm lantern that someone left burning | Candidate 06, Glim |
| 7 | Flip-dot display that shows "approximately" | Candidate 07, Cirka |
| 8 | Weather balloon with its instrument box | Candidate 08, Rawin |
| 9 | Barograph that writes a pressure diary | Candidate 09, Kymo |
| 10 | Hand pump that needs priming | Candidate 10, Fount |
| 11 | Plumb bob on a string | Dropped. A faceted green plumb bob is the marker in The Sims. |
| 12 | Theodolite on a tripod | Dropped. The telescope reads as a camera. |
| 13 | Dial gauge or barometer face | Dropped. It says "we measure you". Clock-face characters are common. |
| 14 | Magnetic compass needle | Dropped. It is the usual "explore" icon. |
| 15 | Spirit level with a bubble | Dropped. The bubble reads as an eye and the capsule as a toggle switch. |
| 16 | Sundial with a shadow that points | Dropped. It is a clock, and it has no body. |
| 17 | Heliostat mirror that lights what it looks at | Dropped. A head that tilts and shines light is the Pixar desk lamp. |
| 18 | Cup anemometer with a vane | Dropped. A second wind instrument; the windsock has the clearer gesture. |
| 19 | Seismograph drum with a paper tail | Dropped. A line with spikes reads as a heart monitor or a lie detector. The idea continued as the barograph. |
| 20 | Research terminal or oscilloscope with a trace | Dropped. Characters with a screen for a face are common. |
| 21 | Armillary sphere or gyroscope | Dropped. It reads as the atom symbol. |
| 22 | Concrete survey pillar with a moss cap | Dropped. It can read as a gravestone. |
| 23 | Sextant | Dropped. Its A shape and its scale repeat candidates 04 and 01. |
| 24 | Metronome or hourglass | Dropped. It says "timer", and the plan has no punitive timers. |
| 25 | Balance scale | Dropped. It says "judge". |
| 26 | Small rover with a sample arm | Dropped. A small boxy rover brings WALL-E to mind. |
| 27 | Sunshine recorder (glass sphere) | Dropped. It reads as a crystal ball, a lens or an eye. |
| 28 | Punched paper tape that curls | Dropped. A curled strip that reacts to you is the Office paperclip. |
| 29 | Survey stake with a ribbon | Dropped. Weak body; the windsock does the same work better. |
| 30 | Rain gauge with a float | Dropped. A thin cylinder is a weak silhouette. |
| 31 | Sewing machine that mends and can take a seam out | Candidate 03, Treadle. It replaced idea 3 after round 2. |
