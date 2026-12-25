# Aftermath lettermarks

This folder is the `logos-letter` track of the brand brief in `../README.md`: logos in which the letter A does the
work of the symbol. It holds 14 drawn marks, the critique of each, three finished sets and one recommendation.

No mark here has had a trademark search. No mark here was tested with people.

## How to view the gallery

`index.html` reads `marks.json` and every SVG with `fetch`, so it must come from a web server.
Opening the file directly from the disk does not work in most browsers.

- Serve this folder with any static file server and open the address that the server gives.
- Or make the screenshots again, from the root of the repository:

  ```
  S="node tools/shot.mjs --serve brand/logos-letter --out brand/logos-letter/shots/final --viewports 1600x1000 --wait 400"
  $S --selector "#sheet" --name sheet
  for id in level counter fork; do $S --selector "#f-$id" --name set-$id; done
  for id in stair level approx fork shoot terrace lean bb am forall counter hat prime morse; do $S --selector "#m-$id" --name card-$id; done
  ```

The page has three parts: all marks on one sheet (`#sheet`), the three finished sets (`#f-level`, `#f-counter`,
`#f-fork`), and one card for each mark with its critique (`#m-` and the id of the mark).

Do not use `--full` for this page. The page is more than 15,000 px high, and the headless browser repeats the
picture after 8,192 px.

## Recommendation

**Use the A-frame level** (`level/`).

- The idea belongs to this project. An A-frame level is the tool that finds level ground on a slope, and the first
  crisis of the game is about three terraces. The world of the game has field instruments in it. The plan promises
  equal opportunities to learn, and level ground is a picture of that.
- The tool already has the shape of the letter. Nothing was added to the A to carry the idea.
- It reads as an A at every size that was tried.
- A person can describe it after one look: "an A with a plumb line".

Its weak points:

- Below 32 px the thread and the weight blur. A second drawing on a 16 px grid, `level/favicon.svg`, is necessary.
- A triangle with a line and a dot in it is near to a warning sign. The brief says the brand must not be one.
  The crossbar, the open base and the thread from the top reduce the risk. They do not remove it.
- Few people know the tool by name. To most people it will be "an A with a pendulum" until they are told.

If the plumb line is too fine in real use, the block (`counter/`) is the fallback. It is the strongest at 16 px.
It is also the nearest of the three to a known mark, so it needs a trademark search most of all.

### What the recommended mark still needs before real use

1. A trademark search.
2. A test with people: do they read an A, do they read a tool, does anyone read a warning sign?
3. A check of `favicon.svg` in real browser tabs, in light and dark themes. It was checked in a headless browser only.
4. PNG and ICO icons, an app icon and a social image. None are made.
5. A decision on the case of the name. The lockups use lower case. The plan writes AFTERMATH and the brief writes Aftermath.
6. A look at the spacing of the name by a person who draws type.
7. A check in print and in one colour at small physical sizes.
8. A check against the marks of the other logo tracks and the mascot, so that the set fits together.

## The three finalists

| Folder | Name | The idea in one sentence |
| --- | --- | --- |
| `level/` | A-frame level | The A is an A-frame level: the tool of three poles and a plumb line that finds level ground. |
| `counter/` | What is missing | A concrete block with a window and a door cut out of it; the two cuts are the inside shapes of an A. |
| `fork/` | Two paths | Two paths leave one point: the solid leg is the path taken, the dotted leg is the path to replay. |

Each folder has the same files:

- `mark.svg`, `lockup-horizontal.svg`, `lockup-stacked.svg`: for a dark ground.
- The same three with `-on-light`: for a light ground.
- The same three with `-mono`: one colour.
- `favicon.svg`: a separate drawing on a 16 px grid, dark by default and light in a dark colour scheme.
- `NOTES.md`: the idea, clear space, smallest size, what not to do, what it could be mistaken for.

Why these three:

- **A-frame level**: the best idea that also reads as a letter. See above.
- **What is missing**: the most robust drawing. It reads as an A at 16 px with no second drawing, and it is its own
  app icon. Its idea is the least particular to this project: many companies have an A in a square.
- **Two paths**: the most distinct shape, and the idea is a named capability of the game (Echo: replay and fork
  decisions). Its lower dot can read as a full stop before the name, and at 16 px it is the least solid of the three.

Three runners-up were not finished: Ramp and stair (the idea nearest to the project, but four drawings and none
clean), Dot dash (calm and clear, but a loose link to the project), Blackboard bold (needs a reader who knows the notation).

## What could be mistaken for an existing mark

All of this is from memory. No existing mark was looked up, traced or copied.

| Mark | Could be mistaken for |
| --- | --- |
| A-frame level | A warning sign. A symbol from a well-known series of fantasy novels (a triangle, a line and a circle). The level of the Freemasons. A metronome. A pair of compasses, which firms of architects often use for an initial. |
| What is missing | Adobe: from memory, also a square in which an A shows through cut shapes, in red. Any A in a square app tile. A tooth. |
| Two paths | A "loading" sign. Asana, from memory three dots in a triangle. |
| A prime (dropped) | From memory, an international design award has the name and the mark A′. This is why the mark was dropped. |
| Terraces | Letters cut into level stripes are the known style of IBM. A traffic cone. |
| A-hat | Two chevrons, one above the other, are the Citroën mark. |
| For all | From memory, the title mark of an anime series. A letter V. |
| Blackboard bold | From memory, the Atlassian mark is an A of two leaning blades. This mark is one A with a slit. |
| Lean and hold | The anarchist sign, if a circle is put around it. |
| Approximately, Second growth | The common look of water companies and of garden centres. |

## All the ideas

Twenty-seven ideas were written down. Fourteen were drawn.

### Drawn

| No. | Name | Idea | Result |
| --- | --- | --- | --- |
| 01 | Ramp and stair | One side is a ramp, the other a stair; both reach the same top. | Runner-up. The idea is the nearest to the project. Four drawings; the steps still read as a block added to an A. |
| 02 | A-frame level | The A is the tool that finds level ground. | **Finalist, recommended.** |
| 03 | Approximately | The crossbar is a tilde, the sign for "approximately", and a water line. | Not taken further. A smudge at 16 px. |
| 04 | Two paths | A solid leg and a dotted leg from one point. | **Finalist.** |
| 05 | Second growth | A seedling under the A; its leaves are the crossbar. | Not taken further. A stem and a blob below 32 px. |
| 06 | Terraces | The A as a hill of level bands. | Not taken further. Crisp at 16 px, but it reads as stripes. |
| 07 | Lean and hold | Three loose planks that hold each other up. | Dropped after round 1. A plain A below 32 px. |
| 08 | Blackboard bold | The A as mathematicians write it on a board, with one leg doubled. | Runner-up. Reads at every size. Needs a reader who knows the notation. |
| 09 | A in M | One zigzag line is the M; its first peak is the A. | Dropped after round 1. Initials and no idea. |
| 10 | For all | The A turned upside down is the sign for "for all". | Kept as a record. It reads as a V. |
| 11 | What is missing | A block with the inside shapes of an A cut out. | **Finalist.** |
| 12 | A-hat | An A under a hat: an estimate in statistics, and a roof. | Not taken further. Reads as a letter of another language. |
| 13 | A prime | A prime: the name mathematics gives to A after a change. | Dropped: collision with an existing name and mark. |
| 14 | Dot dash | The crossbar is a dot and a dash, the letter A in Morse code. | Runner-up. Calm, but the game has no radio in it. |

### Written down and not drawn

| No. | Idea | Why it was not drawn |
| --- | --- | --- |
| 15 | Therefore: three dots at the corners of the A. | Three dots do not read as a letter. From memory, a known product has three dots for a mark. |
| 16 | Delta: a closed triangle. | It is a warning sign or a play button. The brief says "not a warning sign". |
| 17 | Root: the root sign is the left leg and the top. | It reads as a tick mark. |
| 18 | Plus or minus as the crossbar, or beside the A. | A plus or a minus beside an A is a school grade. The game gives no grades and no labels. |
| 19 | Contour lines: the A as nested curved lines. | Too fine for 16 px, and it reads as a fingerprint. With straight bands it is mark 06. |
| 20 | A piece put back: the top of the A floats above the rest. | It is the unfinished pyramid on a banknote. |
| 21 | A with a V for a crossbar. | It has the outline of the square and compasses of the Freemasons. |
| 22 | A in a circle. | It is the anarchist sign. |
| 23 | The A in Braille. | It is one dot, so there is no letter to see. Braille that cannot be touched is decoration. |
| 24 | Bell curve: the A as a curve of a distribution. | It says that learners are ranked on a curve. The plan says the opposite. |
| 25 | Angle arc: an arc at the top marks the angle. | A general geometry icon. Mark 02 says "instrument" better. |
| 26 | Nested chevrons: an A of two roof shapes. | Two chevrons are a car maker's mark, and they are rank stripes. The brief says "not military". |
| 27 | Mowing: a curved blade for the crossbar, for the old sense of the name. | It is a scythe or a sickle. |

## How the rounds went

The full critique of each mark is in `marks.json` and on its card in the gallery. Earlier drawings are in
`explorations/round1/`, `round2/` and `round3-variants/`.

- **Round 1**: marks 01 to 13 drawn and captured. Strong: 11, 04, 13, and 01 for its idea. Eight were redrawn.
  07 and 09 were dropped. 13 was dropped for a collision.
- **Round 2**: the eight redraws and a new mark, 14. Marks 04 and 08 held. Marks 03, 05, 06 and 12 were still weak
  and stopped here. Mark 02 was better and needed one more pass. Mark 01 failed again.
- **Round 3**: 01 (two more drawings), 02, 04, 11 and 14 redrawn. Three finalists chosen.
- **Finish**: nine options for the name compared, then lockups and favicons built and captured. Three faults were
  found and corrected in this step: the door of the block did not lie on the lines of its window; the round weight
  of the 16 px level came out as a plus sign; the lower dot of Two paths sat too near to the name.

## The name in the lockups

The name is outlines, not live text. `tools/build.mjs` takes them from Space Grotesk, the heading face of the project.

- **Lower case**, `aftermath`. The mark is the capital A. A second capital A beside it says the letter two times.
- **Weight 600.** Beside these marks, 500 looked thin and 700 was heavier than the name needs.
- **The spacing of the font**, with its kerning and no added tracking.
- **Size**: the tall letters are 26 units high beside a mark of 51 to 56 units. In the stacked lockup they are 15 units high.
- **Space between mark and name**: 9 units for the level, because its side slopes away from the name; 14 units
  for the block and for Two paths. In the stacked lockup: 12 units.
- The name sits at the middle of the height of the mark.

These values were set by eye in screenshots. `node build.mjs trials` writes a sheet with the lockups at a large
size and nine options for the name (three cases, three weights).

## Files

```
index.html            the gallery
marks.json            the 14 marks: idea, status, critique of each round, what it could be mistaken for
explorations/         one hand-written SVG for each mark, on a grid of 64 units, and the earlier rounds
level/ counter/ fork/ the three finished sets
tools/                a small standalone project that builds the lockups
NOTICE.md             the font and the tools, with their licences
shots/                screenshots (not in git)
```

## How to build the sets again

The marks and the favicons are written by hand. The script only adds the name and writes the colour versions.
Run it where Node.js 22 and pnpm are installed:

```
cd brand/logos-letter/tools
pnpm install --frozen-lockfile
node build.mjs           # 27 files in level/, counter/ and fork/
node build.mjs trials    # out/trials.html
```

`tools/` has its own `pnpm-workspace.yaml` with `packages: []`, so it is not part of the workspace of the repository.

To finish a different mark, set `"finalist": true` and its `"ink"` box in `marks.json`, and give it a value in `GAP`
in `build.mjs`. The script expects three finalists.

## Limits of what was checked

- Every size was checked in screenshots of a headless Chromium at device scale 1. Its drawing of very small shapes
  is rough: edges come out in a few steps of grey, and a round shape of 3 px came out as a plus sign.
  A real browser can differ.
- No favicon was seen in a real browser tab.
- The stacked lockup was not captured at small sizes.
- Nothing was printed.
- The notes on existing marks are from memory. No search of any kind was made.
