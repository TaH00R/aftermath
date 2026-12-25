# Brand: mascot and logo

Working brief for the mascot and the logo. Twenty mascot candidates and a set of logo candidates are
explored here, then one of each is chosen and the rest stay as a record of what was tried.

## What they stand for

Aftermath is a learning game about a city that has stopped working. The learner brings it back one
crisis at a time. When they get something wrong, the game tries to find out why before it decides
how to help, and it says when it does not know. `PLAN.md`, `WORLD.md` and `DESIGN.md` at the
repository root are short and worth reading first.

The name carries two things. An aftermath is what follows a collapse. It is also, in the older
sense of the word, the second growth of grass after a mowing. And it has "math" in it.

Character of the brand: curious, patient, repair-minded, honest about what it does not know. Quiet
confidence, a little dry humour. Not cute for small children, not grim, not military, not a
warning sign. The audience is secondary and college learners and adults.

The look of the world is atmospheric ecopunk: abandoned concrete, moss, weathered scientific
instruments, green infrastructure coming back.

## Palette and type

| Token | Hex |
| --- | --- |
| obsidian | `#101719` |
| ruins | `#25322F` |
| moss | `#607C6B` |
| recovery | `#A8D5BA` |
| warning | `#D8A65D` |
| critical | `#CB6262` |
| scientific | `#739FBD` |
| text | `#E0ECE7` |

Space Grotesk for headings, Inter for body, IBM Plex Mono for instrument readouts.

## The mascot

The mascot is the body of Archive, the research companion. Archive explains why something was
suggested, offers choices and admits uncertainty. It stands next to the learner and looks at the
problem with them. It is a helper beside you, never a judge in front of you.

Two families, ten candidates each:

- `mascots/instruments/`, numbers 01 to 10. Things that outlived the city: field instruments,
  small machines, survey gear, something a researcher left running.
- `mascots/living/`, numbers 11 to 20. Things that came back: animals, plants, fungi, whatever
  moves into a ruin first and starts mending it.

The ten in a family must not be siblings. Spread them across at least six ways of drawing: a few
flat geometric shapes, a single-weight line, layered paper cut-out, a dot or glyph matrix, faceted
low-poly, a stamp with negative space, a soft rounded form, an instrument diagram with tick marks,
a coarse pixel grid, a two-tone silhouette.

Each candidate:

- One hand-written SVG, `viewBox="0 0 512 512"`, under about 12 KB. Shapes and paths only. No
  raster images, no text set in a font, no scripts, no external references. A `<title>` and a
  `<desc>`.
- Built from the palette. It must still read on obsidian, on a light ground, and in one flat colour.
- A silhouette that reads at 48 px and survives at 24 px.
- A short pronounceable name that is not an existing brand or character, and one sentence on why it
  belongs to this world.
- An entry in the family's `mascots.json`: number, file, name, the idea, the drawing style, what it
  can do in the product (how it would show "not sure yet", "look here", "that worked"), and an
  honest note on any existing character it could be mistaken for.

Things to stay away from:

- Any likeness to an existing mascot or character. Originality is a hard rule. If a candidate
  brings a known one to mind, change it or drop it and say so.
- Brains, light bulbs, graduation caps, magnifying glasses, stethoscopes, clipboards, gears as a
  head. Nothing that says the product measures or diagnoses a person.
- An eye that reads as a camera or a scanner. The game observes what a learner does, so the mascot
  must never look like it is watching them.
- Weapons, hazard symbols, gas masks, skulls. This is a recovery, not a wasteland.

Gallery: each family has an `index.html` that reads its `mascots.json` and shows every candidate at
256, 96, 48 and 24 px, on obsidian and on a light ground, and as a flat one-colour silhouette. Look
at the gallery in screenshots, criticise it, and redraw at least twice before stopping.

Then choose the three strongest in the family and take them further in a subfolder named after
each: three poses (looking at something, unsure, pleased), a one-colour 24 px glyph, and a few
lines on how it would move.

## The logo

Reference class: the marks young software companies launch with now. One idea, drawn with a few
geometric shapes, flat, a single colour, paired with a plain confident wordmark. It works as a
16 px favicon and in one colour. Anyone can describe the idea in a sentence after seeing it once.

That is a class of solution, not a source. Do not imitate any particular company's mark.

Three tracks run side by side, so the set covers the ways a logo of this kind can be built:

- `logo/`: a symbol beside a wordmark. Abstract geometric marks. At least twelve explored.
- `logos-letter/`: lettermarks and monograms. The A, or a pair of letters, doing the work of the
  symbol, free-standing or in a simple container such as an app icon. At least ten explored.
- `logos-word/`: the wordmark alone. The whole name is the logo and one idea lives inside the
  letterforms: a cut, a join, a shifted stroke, a letter that grows. At least ten explored.

Starting points, none of them required:

- Pieces coming back together.
- The letter A as terraces, contour lines or a shelter.
- Second growth: something green coming through something broken.
- The "math" in the name: a sign such as therefore, plus or minus, approximately, or a root, doing
  double duty.
- Two decisions from one point, for replaying a choice.
- Several different shapes that fit one outline, for different minds in one world.

For each of the three best:

- `mark.svg`, `lockup-horizontal.svg`, `lockup-stacked.svg`, each in a dark-ground and a
  light-ground version, plus a one-colour version.
- `favicon.svg`, checked at 16 and 32 px.
- The wordmark as outlines, so the file does not depend on an installed font. Space Grotesk is the
  project's heading face and is licensed under the SIL Open Font License. Drawn letterforms are
  welcome too.
- Notes: the idea in one sentence, clear space, smallest size, what not to do with it.

Gallery: `logo/index.html` shows every mark at 256, 64, 32 and 16 px on dark and light grounds, the
lockups, and the mark next to a line of body text.

## Honesty and licences

Everything here is drawn for this project. If any outside asset, font file or tool output ends up in
a deliverable, record its source and licence in a `NOTICE.md` beside it. Do not describe a mark as
tested with users or as trademark-cleared. Neither has happened.
