# Aftermath logo: a symbol beside a wordmark

This folder is the `logo/` track of `brand/README.md`: an abstract geometric symbol beside a
wordmark. Thirty-eight ideas were written down. Thirteen marks were drawn. Three were taken to
finished sets. One is recommended.

Read this first:

- Nothing here has had a trademark search.
- Nothing here has been tested with people.
- An AI agent drew the marks as SVG code and judged them from screenshots. No person has reviewed
  them yet.

## The logo in use

`site/` holds the logo the game uses: the Therefore mark in gold (`mark.svg`), beside the name in Bricolage Grotesque
(`logo-on-dark.svg`, `logo-on-light.svg`, letters as outlines), and as an icon (`icon.svg`, `icon-square.svg`). The web app's
favicon, touch icon and link picture (`apps/web/public`) are made from these and from a picture of the game.

## How to see the work

The gallery is `index.html`. It shows the three finished sets, every mark at 256, 64, 32 and 16 px
on a dark and a light ground, the lockups, the wordmark, and each mark beside a line of body text.

The page reads `marks.json` and `wordmark/wordmarks.json`, so a browser must get it from a web
server. It does not work when you open the file from the disk.

- Screenshots: from the repository root, run
  `node tools/shot.mjs --serve brand/logo --out brand/logo/shots --viewports 1600x1000 --full --wait 800`.
  Add `--selector '#f-therefore'` to capture one part. In this project the command runs on the
  build machine, through the helper that `.local/BUILD.md` describes.
- A browser: serve the folder with a static file server, for example
  `python3 -m http.server 8000 --directory brand/logo`, and open `http://localhost:8000/`. Stop the
  server when you finish.

The parts of the page have these ids: `f-therefore`, `f-two-ways`, `f-root` (finished sets),
`sheet-dark`, `sheet-light` (all marks together), `wordmark-big`, `wordmarks`, and `m-01` to `m-13`
(one mark in full).

The captures made during the work are in `shots/`. Git ignores that folder, so the captures are on
this machine only. The files `final-*` show the last state. The files `r1-*` and `r2*-*` show the
two critique rounds, and `r3*-*` show the finishing passes.

## The recommendation: Therefore

**Two blocks and, following from them, a leaf: a therefore sign.**

The files are in `finalists/therefore/`. The reasons:

1. It holds all three meanings of the name in one sign. The blocks are what is left after a
   collapse. The leaf is the second growth. The sign is mathematics, and it means "what follows".
2. It is the cleanest of the three at 16 px. The favicon is two 7 px squares and one rounded shape,
   with all straight edges on pixel edges.
3. It has the simplest geometry: three shapes of the same size on an 8-unit rhythm.
4. It fits the word. In the lockup the blocks are as tall as the capitals and stand on the same
   line, and the leaf rises above the word.
5. A person who does not know the sign still sees ruins and growth. The other two finalists lose
   more when their idea is missed.

Its weak points are real. A leaf that floats above a shape is a very common device, and not every
person knows the therefore sign. See "What can be mistaken for an existing logo" below.

### What it still needs before real use

- A trademark search in each country and class where the name and the mark will be used.
- Advice from a lawyer about ownership. An AI agent drew these marks, and some countries do not
  give copyright to a work with no human author. Trademark rights are a different question.
- A test with people from the audience. Does anyone read "therefore"? What else do they see?
  Does the mark look like a game, a school product or an environmental charity?
- A check with people who have low vision, and a check at small sizes on real screens. The sizes
  here were checked only in screenshots at one device pixel per CSS pixel.
- Raster files: PNG and ICO favicons, a touch icon, an app icon in a tile and a social image.
  Only SVG files exist now.
- A print check. No file was printed, and there are no CMYK or spot colour values.
- A version for forced colours or high contrast modes.
- A check beside the chosen mascot and beside the results of the other two logo tracks. This
  track did not read those folders.
- A decision on motion. No animated version exists.

## The three finished sets

Each set has the mark and two lockups in three versions (dark ground, light ground, one colour), a
favicon and `notes.md`. The notes give the idea, the clear space, the smallest size and what not to
do.

| Set | The idea in one sentence | Strong | Weak |
| --- | --- | --- | --- |
| `finalists/therefore/` (recommended) | Two blocks and, following from them, a leaf: a therefore sign. | Holds the three meanings of the name. Crisp at 16 px. Fits the capitals of the word. | The floating leaf is a common device. Some people do not know the sign. |
| `finalists/two-ways/` | Three steps and a ramp stand back to back and reach the same height. | The clearest picture of the three. Every horizontal and vertical edge is on the pixel grid. It shows the promise of the product. | Only 9 px high as a favicon. Close to the pictures on access signs. No link to the name. |
| `finalists/root/` | A square-root sign with a leaf under its bar. | Says "find the root cause" and "math" at once. Strong at large sizes. | Soft at 16 px. The root sign is a standard sign that is hard to own. |

Keystone (05) is the runner-up. It reads as repair, but it has no link to the name.

## The thirteen marks that were drawn

The files are in `explorations/`. `marks.json` has the full critique of each, and the gallery shows
it beside the mark.

| No. | Name | The idea | Result |
| --- | --- | --- | --- |
| 01 | Two ways | Three steps and a ramp reach the same height. | Finalist. |
| 02 | Fork | Two paths leave one point; one is solid, one is dashed. | Stopped. It reads as a sporty letter A. It is the only mark built from the letter A. |
| 03 | Therefore | A therefore sign of two blocks and a leaf. | Finalist, recommended. |
| 04 | Root | A square-root sign over a leaf. | Finalist. |
| 05 | Keystone | An arch with its keystone going back in. | Runner-up. Clear from 32 px, but no link to the name. |
| 06 | Corner leaf | A block with a corner missing and a leaf in its place. | Stopped. Very strong at 16 px, but it reads as a fruit with a leaf. |
| 07 | Error bar | A data point with its error bar. | Dropped. It reads as an I-beam or a valve. |
| 08 | Plus or minus | A plus-or-minus sign that is also a seedling. | Dropped. It reads as an aeroplane above a runway. |
| 09 | Mown row | A mown row with one blade grown back. | Dropped. It reads as a rising bar chart. |
| 10 | Why | A question mark that is a seedling. | Dropped. It reads as a help icon. |
| 11 | Fair share | Two unequal blocks balanced on a beam. | Stopped. The idea is clear, but it is a diagram, not a mark. |
| 12 | Approximately | An approximately-equal sign. | Dropped. It reads as water. |
| 13 | Equal | An equals sign made of two different shapes. | Stopped. People see a plain equals sign or a menu icon first. |

Ten earlier drawings are in `explorations/superseded/`. The gallery shows them under "Earlier
drawings", each with the reason it was replaced.

## The twenty-five ideas that were not drawn

Each was written down and then rejected before drawing, for the reason given.

- The letter A as a mown stalk with regrowth: reads as a volcano, a candle or the top of a pyramid.
- The letter A as terraces or contour lines: nested chevrons read as a rank badge.
- The letter A as a shelter: reads as a house icon.
- The letter A with an equals sign as its crossbar: reads as a currency sign.
- A lean-to in the shape of a lambda: brings the logo of a well-known video game to mind.
- A plain therefore sign of three dots: brings a project-management product's three dots to mind.
- An asterisk or footnote mark: brings the starburst mark of an AI assistant to mind.
- A puzzle piece: a disputed symbol in the autism community, and wrong beside "different minds".
- The braille cell for the letter a: braille that cannot be touched is decoration, not access.
- Tally marks: read as a prison wall or a count of days survived. Too grim.
- A semicolon: already the symbol of a mental-health campaign.
- A bell curve as a skyline: says that the product ranks people on a curve.
- A crooked block set straight: says that the product forces people to conform.
- A divide sign of a leaf and a block: the sign says "divide".
- A doorway in the shape of pi: a sibling of Therefore, and many brands use pi.
- An interval with one closed and one open end: reads as a magnifier or a slider.
- A scaffold: reads as a hash sign or a crossed box.
- Bars or a pie in the ratio 2 to 3 to 5: reads as a sort icon, a stack or a pie chart.
- A skyline of three roofs: reads as toy blocks.
- The proportional-to sign: reads as a fish.
- A fern spiral: close to a traditional Maori motif and to an airline's mark.
- Communicating vessels: needs an explanation.
- A seismograph line: reads as a flat heartbeat line.
- A circle split in three by a Y: brings a car maker's mark to mind.
- A grid of nine blocks: reads as an app-launcher icon.

## The critique rounds

Each round was: build the gallery, capture it, look at every mark at 16 px and at 256 px, and answer
five questions. Does it read at 16 px? Is the idea clear with no explanation? Is it distinct? Is it
balanced? Does it belong to this project or to any project?

**Round 1 (captures `r1-*`).** Twelve marks. Four were dropped as drawn: Error bar, Mown row, Why
and Approximately. Eight were drawn again. The steep wedge of Two ways read as a sail. Fork was a
blur at 16 px. Therefore was smaller than its grid. Root was a thin line with a dot. Keystone read
as tusks. Corner leaf read as a letter L. Plus or minus was only the plain sign. Fair share was a
physics diagram.

**Round 2 (captures `r2a-*`, `r2b-*`).** The eight redrawn marks, and one new mark, Equal. Plus or
minus was dropped: with real leaves it read as an aeroplane. Corner leaf was stopped because it
now read as a fruit with a leaf. A variant with a round bite was muddy at 16 px. Two ways was
tried in three forms: a tall one, a mirrored one and one with a 45-degree ramp. The 45-degree ramp
was chosen. Fork, Fair share and Equal were stopped.

**Finishing passes (captures `r3*-*`, `final-*`).** Two ways lost a small landing at the top of
its ramp. The root sign changed from a thick line to one polygon with corners on whole units. The
three favicons were drawn again on a 16-unit grid. The word was compared in two weights. In each
lockup the height of the capitals was then set to a part of the mark: a block, two steps, the leaf.

## The wordmark

- Typeface: Space Grotesk, the heading face of the project, as outlines. See `NOTICE.md`.
- Form: `Aftermath`, with a capital A and small letters. All capitals were wide and loud, which
  is wrong for a brand that is "not military, not a warning sign". All small letters lost the A.
- Weight: 600. Weight 500 looked thin beside the solid marks at small sizes.
- Spacing: the font's own kerning, and four pairs changed by hand, in units of 1/1000 em:
  `Af` -10, `ft` +18, `rm` -14, `at` +4. The font pulls f and t together until their crossbars
  almost join; the change opens them. General tracking stays at 0.
- The gallery shows six candidates: three forms in two weights. Only the chosen form has hand
  spacing. One panel draws the hand spacing on top of the font's own spacing.

## What can be mistaken for an existing logo

These notes are from memory. No logo was looked up, traced or compared, and no search was done.

- **Therefore.** The floating leaf is also the leaf of Apple's logo, although here it is above two
  squares. Three shapes in a triangle are also the arrangement of Asana's three dots. The
  therefore sign has other uses: some fraternal orders use it as an abbreviation mark and, as far
  as the agent knows, it is a map symbol in Japan. These uses were not checked.
- **Two ways.** Steps beside a ramp are close to the pictures on access signs, so the mark can
  bring accessibility services to mind. The steps alone are close to a rising bar chart, which
  many analytics products use.
- **Root.** The root sign is a standard sign and many mathematics products use it. A tick with a
  leaf is close to the badges of "green" certification schemes.
- **Corner leaf (stopped).** A solid shape with a bite and a leaf brings Apple's logo to mind. This
  is the reason it stopped.
- **Fork (stopped).** Three slanted stripes on a letter A bring Adidas to mind.
- **Why (dropped).** A green question mark on a dark ground brings the emblem of a comic-book
  villain to mind.
- **Equal (stopped).** An equals sign is the emblem of the Human Rights Campaign.
- **Mown row (dropped).** Three rising bars are close to the marks of analytics products.
- **Approximately (dropped).** Two waves are close to the marks of many water companies.

## Decisions taken without asking

- Only one of the thirteen marks is built from the letter A. The limit was two.
- Mark colour: recovery on dark grounds, moss on light grounds. The word is in the text colour on
  dark grounds and in obsidian on light grounds.
- Moss on the light ground has a contrast of 3.8 to 1. That is soft. The notes tell the reader to
  use the one-colour version in obsidian for a small mark on a light ground.
- Favicons have no tile. The ink is ruins in a light browser theme and recovery in a dark one.
- Each version has its own file: `-on-dark`, `-on-light` and `-one-colour`.
- The gallery uses one vendored font file (Inter) and no other outside resource.

## Files

```
index.html                 the gallery
marks.json                 every mark: idea, status, critique; the earlier drawings; the finalists
explorations/              the thirteen marks, hand-written SVG on a 64-unit grid
explorations/superseded/   ten earlier drawings
finalists/<name>/          mark, lockups, favicon.svg and notes.md for each finished set
wordmark/                  the word as outlines; wordmarks.json has all six candidates
tools/                     build.mjs and its own package files (a standalone project)
vendor/inter/              one font file for the gallery page, with its licence
NOTICE.md                  fonts and tools, with their licences
shots/                     captures (ignored by git)
```

## Checks that were run

These ran on the build machine on 25 December 2026, on the last state of the folder.

| Check | Result |
| --- | --- |
| `node build.mjs` (it asserts that every built file is outlines only and has a title) | Passed. Six word candidates and three finished sets were written. |
| `node tools/shot.mjs --serve brand/logo --out brand/logo/shots --viewports 1600x1000 --full --wait 800 --name final --axe --strict` | "No console or page errors." Exit code 0. |
| The axe rules in the same run (WCAG 2.2 A and AA, automatic rules only) | No violations found. This is not a claim of conformance. |
| The same capture for each part of the page, with `--selector` and `--strict` (21 parts) | "No console or page errors." each time. |
| Every SVG file parsed as XML and searched for text, images, scripts and links (54 files) | All have a title and a description. None has text, an image, a script or a link. |

No check with people was done. No check on a real phone or a real browser tab was done.

## How to build again

`tools/build.mjs` makes the word outlines and writes the lockups. It needs Node 22 and pnpm. In
this project it runs on the build machine.

```sh
cd brand/logo/tools
pnpm install
node build.mjs            # add --metrics to print the advance widths and the font's kerning
```

The marks in `explorations/`, the three `favicon.svg` files and the three `notes.md` files are
written by hand. The build does not change them. To change a lockup, change the numbers in
`FINALISTS` or `WORDMARKS` in `build.mjs`, build, and look at a new capture.
