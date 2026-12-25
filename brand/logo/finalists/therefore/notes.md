# Therefore (recommended)

**The idea in one sentence:** a therefore sign made of two city blocks and, following from them, a leaf.

The therefore sign is three dots in a triangle, two below and one above. Here the two lower dots are
square blocks and the upper dot is a leaf. Read it as "ruins, therefore growth". It holds the three
meanings of the name: what follows a collapse, the second growth after a mowing, and mathematics.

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

- The grid is 64 units. Four units are one pixel at 16 px.
- Each block is 28 by 28 units. The blocks are 8 units apart and stand on the bottom edge.
- The leaf is 28 by 28 units. It is centred above the gap, 8 units above the blocks.
- Two opposite corners of the leaf have a radius of 20 units. The other two corners are square.
- Horizontal lockup: the capitals are as tall as a block, and the word stands on the same line as
  the blocks. The gap between the mark and the word is 20 units.
- Stacked lockup: the word is centred 12 units below the mark, at 62 percent of its horizontal size.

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

Keep a space as wide as one block on every side of the mark and of each lockup. One block is 28 of
the 64 units, or 7/16 of the width of the mark. In the horizontal lockup this is also the height of
the capitals. `favicon.svg` has no margin of its own, because the browser adds the space.

## Smallest size

- Mark: 16 px wide. At 16 px use `favicon.svg`. Its leaf sits half a pixel to the right, so that
  the straight edges of the leaf are on pixel edges.
- Horizontal lockup: 80 px wide. The capitals are then 8 px tall.
- Stacked lockup: 56 px wide. The capitals are then 8 px tall.

These sizes were checked in screenshots of the gallery at one device pixel per CSS pixel. They were
not checked in print or with people who have low vision.

## What not to do

- Do not give the leaf a different colour from the blocks. The mark is one colour.
- Do not replace the leaf with a third block or with a dot. Three equal shapes in a triangle are a
  plain therefore sign, and they bring other marks made of three dots to mind.
- Do not turn the mark upside down. One shape below and two above mean "because".
- Do not use the leaf alone. A leaf alone belongs to nobody.
- Do not round the blocks, and do not move the three parts nearer or farther apart.
- Do not put the recovery version on a light ground (1.3 to 1) or the moss version on ruins
  (2.9 to 1).
- Do not type the word in a font beside the mark. Use a lockup file, which has the spacing.
- Do not stretch, rotate or outline the mark. Do not add a shadow, a gradient or a glow.

## Known weak points

- A leaf that floats above a shape is a very common device. A famous fruit logo also has one.
  Here the leaf is above two squares, not above a fruit, but the device is not rare.
- Three shapes in a triangle are common too. One project-management product uses three dots in
  this arrangement.
- Not everyone knows the therefore sign. A person who does not know it sees two blocks and a leaf.
  That still says "growth out of ruins", but the link to mathematics is lost.
- At 16 px the leaf is a rounded shape, not clearly a leaf.
