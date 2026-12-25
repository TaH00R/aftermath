# Root

**The idea in one sentence:** a square-root sign with a leaf under its bar.

After a wrong answer the game tries to find the cause before it decides how to help. The mark says
that the game looks for the root, and the thing under the root sign is alive.

Nothing here has had a trademark search or been tested with people.

## Files

| File | Use |
| --- | --- |
| `mark-on-dark.svg` | The mark in recovery `#A8D5BA`. For obsidian and other dark grounds. |
| `mark-on-light.svg` | The mark in moss `#607C6B`. For the light ground `#E0ECE7` and for white. |
| `mark-one-colour.svg` | The mark in `currentColor`. Put the SVG code in the page and it takes the text colour. As an image file it is black. |
| `lockup-horizontal-on-dark.svg`, `-on-light.svg`, `-one-colour.svg` | The mark with the word to its right. |
| `lockup-stacked-on-dark.svg`, `-on-light.svg`, `-one-colour.svg` | The mark with the word below it. |
| `favicon.svg` | The mark drawn again on a 16-unit grid. Dark ink in a light browser theme, recovery in a dark theme. |

The word is made of outlines of Space Grotesk 600. The letter spacing was set by hand. No file needs
an installed font. `../../tools/build.mjs` writes every file except `favicon.svg` and this note, so
change the numbers there and build again. Do not edit the built files.

## Geometry

- The grid is 64 units. Four units are one pixel at 16 px. The mark is 64 units wide and 58 high.
- The root sign is one polygon. All its corners are on whole units. Its bar is 12 units thick.
- The leaf is 24 by 24 units. It sits under the bar, 8 units below it, at the right edge.
- Two opposite corners of the leaf have a radius of 18 units. The other two corners are square.
- Horizontal lockup: the capitals are as tall as the leaf, and the word stands on the line that the
  leaf stands on. The point of the root sign goes 14 units below that line. The gap between the
  mark and the word is 14 units.
- Stacked lockup: the word is centred 10 units below the mark, at 70 percent of its horizontal size.

## Colour

| Version | Mark | Word | Contrast of the mark |
| --- | --- | --- | --- |
| On dark | recovery `#A8D5BA` | text `#E0ECE7` | 11.1 to 1 on obsidian, 8.2 to 1 on ruins |
| On light | moss `#607C6B` | obsidian `#101719` | 3.8 to 1 on the light ground, 4.6 to 1 on white |
| One colour | the text colour | the text colour | the same as the text |
| Favicon | ruins `#25322F` or recovery | none | 10.2 to 1 or more in a light browser theme, 7.4 to 1 or more in a dark one |

The ratios are calculated with the WCAG formula. The browser colours are those of the mock tab in
the gallery (`#FFFFFF` and `#DEE1E6`, `#35363A` and `#202124`). They were not measured in a browser.
Moss on the light ground is the weakest pair. For a small mark on a light ground, use the
one-colour version in obsidian.

## Clear space

Keep a space as high as the leaf on every side of the mark and of each lockup. The leaf is 24 of
the 64 units, or 3/8 of the width of the mark. In the horizontal lockup this is also the height of
the capitals. `favicon.svg` has no margin of its own, because the browser adds the space.

## Smallest size

- Mark: 16 px wide, with `favicon.svg`. The mark is clear from 32 px. At 16 px the sloped strokes
  are soft and the leaf is a small rounded shape.
- Horizontal lockup: 80 px wide. The capitals are then 8 px tall.
- Stacked lockup: 56 px wide. The capitals are then 8 px tall.

These sizes were checked in screenshots of the gallery at one device pixel per CSS pixel. They were
not checked in print or with people who have low vision.

## What not to do

- Do not remove the leaf. Without it the mark is a plain root sign, which every mathematics
  product can use.
- Do not put a number or a letter under the bar.
- Do not make the strokes thinner. The first drawing was thin and was lost at 16 px.
- Do not line up the word with the point of the root sign. The word stands on the line of the leaf.
- Do not put the recovery version on a light ground (1.3 to 1) or the moss version on ruins
  (2.9 to 1).
- Do not type the word in a font beside the mark. Use a lockup file, which has the spacing.
- Do not stretch, rotate or outline the mark. Do not add a shadow, a gradient or a glow.

## Known weak points

- The root sign is a standard sign. Many mathematics products use it, so this mark is the
  hardest of the three to own.
- At 16 px it is the weakest of the three. It can read as a tick, or as two joined music notes.
- A tick with a leaf can also read as a badge for "approved and green".
- It says "mathematics" more loudly than the game does. The game is about a city, and the
  mathematics is inside the repairs.
