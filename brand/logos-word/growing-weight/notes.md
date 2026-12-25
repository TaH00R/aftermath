# Growing weight

Status: finalist. Nobody did a trademark search. Nobody tested it with people.

## The idea

The word starts light and ends bold: each letter is a little heavier than the letter before it.

## How it is made

- The letters are Space Grotesk, lower case, as outlines. The files need no font.
- The weight goes from 380 at the first a to 780 at the h, in eight equal steps.
- Space Grotesk has the weights 300, 400, 500, 600 and 700. The script mixes two of these outlines to get each weight between them.
- The weights above 700 are an extrapolation by the script. They are not weights that the type designer drew.
- In the wordmark these are the second t (730) and the h (780). In the compact cut the second a (705) is also above 700.
- The spacing is set by hand. The numbers are in `../tools/marks.mjs` (`KR` and `growingWeight`).

## Files

| File | Use |
| --- | --- |
| `wordmark-dark.svg` | On a dark ground. The colour is recovery `#A8D5BA`. |
| `wordmark-light.svg` | On a light ground. The colour is ruins `#25322F`. |
| `wordmark-mono.svg` | One colour. The fill is `currentColor`. Inline in a page, it takes the text colour. As an image file, it is black. |
| `compact-dark.svg`, `compact-light.svg` | For widths from 64 px to 119 px. The weight goes from 480 to 780 and the letters are more open. |
| `compact.svg` | The compact cut in one colour. The fill is `currentColor`. |
| `favicon.svg` | The letter a at weight 620 on an obsidian tile. It does not show the idea. |

Each file has the title "Aftermath". Give the image the same name in the page (`alt="Aftermath"`).

## Clear space

- x is the height of the letter a.
- Keep an empty space of x on all four sides of the wordmark.
- Measure from the outer edges of the artwork.

## Smallest size

| Width on a screen | File |
| --- | --- |
| 120 px and more | `wordmark-*.svg` |
| 64 px to 119 px | `compact-*.svg` or `compact.svg` |
| less than 64 px | `favicon.svg`, 16 px and more |

Below 120 px the first two letters of the wordmark become faint. The compact cut starts heavier for this reason.
These sizes come from screenshots at 100% scale. Nobody checked them in print.

## Do not

- Do not reverse the direction. The word must become heavier from left to right.
- Do not set the word in one weight and call it this wordmark.
- Do not use the light end on a ground with low contrast. The first letters disappear first.
- Do not give a part of the word a different colour.
- Do not type the word in a font. Use the files.
- Do not stretch, slant or outline the wordmark. Do not add shadows or gradients.

## Known risks

- A change from light to bold in one word is a known typographic method. Other wordmarks can use it.
- The favicon is a plain letter a. It can belong to any name that starts with a.
- A type designer must check the two extrapolated letters before real use.
- A mixed-case cut is in `../explorations/06-growing-weight-mixed.svg`.
