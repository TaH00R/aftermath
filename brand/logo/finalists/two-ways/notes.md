# Two ways

**The idea in one sentence:** three steps and a ramp stand back to back and reach the same height.

The game offers each crisis in more than one form, with the same rules and the same result. The
mark shows that: there are two ways up, and both arrive at the same place.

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

- The grid is 64 units. Four units are one pixel at 16 px. The mark is 64 units wide and 36 high.
- The steps: three steps, each 8 units wide and 12 units high.
- The ramp: a triangle 36 units wide and 36 units high, so its slope is 45 degrees.
- The steps and the ramp are 4 units apart. Their tall sides face each other.
- Horizontal lockup: the capitals are as tall as two steps, and the word stands on the same line as
  the mark. The gap between the mark and the word is 14 units.
- Stacked lockup: the word is centred 11 units below the mark, at 80 percent of its horizontal size.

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

Keep a space as high as two steps on every side of the mark and of each lockup. Two steps are 24 of
the 64 units, or 3/8 of the width of the mark. In the horizontal lockup this is also the height of
the capitals. `favicon.svg` has no margin of its own, because the browser adds the space.

## Smallest size

- Mark: 16 px wide. It is then 9 px high. At 16 px use `favicon.svg`.
- Horizontal lockup: 80 px wide. The capitals are then 8 px tall.
- Stacked lockup: 56 px wide. The capitals are then 8 px tall.

These sizes were checked in screenshots of the gallery at one device pixel per CSS pixel. They were
not checked in print or with people who have low vision.

## What not to do

- Do not make the ramp steeper so that the mark fills a square. Two earlier drawings did that, and
  the ramp read as a sail or a blade.
- Do not join the steps to the ramp, and do not close the gap. The mark then reads as one mountain.
- Do not add a person, a wheelchair symbol or an arrow. The mark is not an access sign.
- Do not mirror the mark. The steps are always on the left.
- Do not put the recovery version on a light ground (1.3 to 1) or the moss version on ruins
  (2.9 to 1).
- Do not type the word in a font beside the mark. Use a lockup file, which has the spacing.
- Do not stretch, rotate or outline the mark. Do not add a shadow, a gradient or a glow.

## Known weak points

- It is the smallest of the three marks in a square slot. As a favicon it uses 9 of the 16 rows.
- It can read as a playground slide, as a mountain, or as a bar chart beside a triangle.
- Steps beside a ramp are close to the pictures on access signs. That fits the project, but it can
  make the product look like an accessibility service and not like a game.
- It says nothing about the mathematics or about the second growth in the name.
