# Second growth

Status: finalist. Nobody did a trademark search. Nobody tested it with people.

## The idea

The stem of the h grows past every other letter, like the second growth of grass after a mowing.

## How it is made

- The letters are Space Grotesk SemiBold (600), lower case, as outlines. The files need no font.
- The stem of the h continues 220 units above the ascender line. The ascender line is at 700 units.
- The top of the stem has a slanted cut, like a blade of grass. The high side is on the left.
- No other letter changes.
- The spacing is set by hand. The numbers are in `../tools/marks.mjs` (`KL` and `secondGrowth`).

## Files

| File | Use |
| --- | --- |
| `wordmark-dark.svg` | On a dark ground. The colour is recovery `#A8D5BA`. |
| `wordmark-light.svg` | On a light ground. The colour is ruins `#25322F`. |
| `wordmark-mono.svg` | One colour. The fill is `currentColor`. Inline in a page, it takes the text colour. As an image file, it is black. |
| `compact-dark.svg`, `compact-light.svg` | For widths from 64 px to 119 px. The weight is Bold, the letters are more open, and the stem is taller. |
| `compact.svg` | The compact cut in one colour. The fill is `currentColor`. |
| `favicon.svg` | The h with its tall stem on an obsidian tile. The stem is 2 px wide at 16 px and is on the pixel grid. |

Each file has the title "Aftermath". Give the image the same name in the page (`alt="Aftermath"`).

## Clear space

- x is the height of the letter a.
- Keep an empty space of x on the left, on the right and below the wordmark.
- Keep an empty space of x above the top of the tall stem.
- Measure from the outer edges of the artwork.

## Smallest size

| Width on a screen | File |
| --- | --- |
| 120 px and more | `wordmark-*.svg` |
| 64 px to 119 px | `compact-*.svg` or `compact.svg` |
| less than 64 px | `favicon.svg`, 16 px and more |

The tall stem stays visible at 64 px. The slanted cut is not visible below approximately 88 px.
These sizes come from screenshots at 100% scale. Nobody checked them in print.

## Do not

- Do not make another stem taller. Only one stroke grows.
- Do not cut off the tall stem to make the wordmark fit a low space. Use a smaller size.
- Do not put text or an edge nearer to the top of the stem than the clear space.
- Do not give the stem a different colour from the letters.
- Do not type the word in a font. Use the files.
- Do not stretch, slant or outline the wordmark. Do not add shadows or gradients.

## Known risks

- The favicon shows an h. The name starts with an a. A person who sees only the favicon can think of a different name.
- A reader sees a tall h. The link to grass and to the old meaning of the word needs one sentence of explanation.
- The top of the stem is a sharp point. At very large sizes it can look like a blade.
- A mixed-case cut is in `../explorations/05-second-growth-mixed.svg`. A cut in capitals is in `../explorations/04-second-growth-capitals.svg`.
