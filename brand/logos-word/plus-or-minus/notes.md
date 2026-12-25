# Plus or minus

Status: finalist, recommended. Nobody did a trademark search. Nobody tested it with people.

## The idea

The t in "math" is a plus-or-minus sign: a result with its uncertainty, for a game that says when it does not know.

## How it is made

- The letters are Space Grotesk Bold, lower case, as outlines. The files need no font.
- The sign replaces the second t. Its strokes have the same widths as the strokes of that t.
- The minus is on the baseline, where the foot of the t was. The plus is above the minus.
- The spacing is set by hand. The numbers are in `../tools/marks.mjs` (`KL` and `plusMinus`).

## Files

| File | Use |
| --- | --- |
| `wordmark-dark.svg` | On a dark ground. The colour is recovery `#A8D5BA`. |
| `wordmark-light.svg` | On a light ground. The colour is ruins `#25322F`. |
| `wordmark-mono.svg` | One colour. The fill is `currentColor`. Inline in a page, it takes the text colour. As an image file, it is black. |
| `compact-dark.svg`, `compact-light.svg` | For widths from 64 px to 119 px. The letters are more open. The sign is larger and its gap is larger. |
| `compact.svg` | The compact cut in one colour. The fill is `currentColor`. |
| `favicon.svg` | The sign on an obsidian tile. Each stroke is 2 px wide at 16 px and is on the pixel grid. |

Each file has the title "Aftermath". Give the image the same name in the page (`alt="Aftermath"`).

## Clear space

- x is the height of the letter a.
- Keep an empty space of x on all four sides of the wordmark.
- Measure from the outer edges of the artwork.
- The favicon tile needs no clear space.

## Smallest size

| Width on a screen | File |
| --- | --- |
| 120 px and more | `wordmark-*.svg` |
| 64 px to 119 px | `compact-*.svg` or `compact.svg` |
| less than 64 px | `favicon.svg`, 16 px and more |

In the wordmark, the gap between the plus and the minus is faint at 88 px and almost closed at 64 px. The sign then looks like a t with a foot.
The word stays readable. In the compact cut the gap is visible at 88 px and faint at 64 px.
These sizes come from screenshots at 100% scale. Nobody checked them in print.

## Do not

- Do not give the sign a different colour from the letters.
- Do not type the word or the sign in a font. Use the files.
- Do not put the wordmark next to a score, a mark or a grade. A reader can read "a±" as a grade.
- Do not use the sign alone in text or as a control. Use it alone only as the favicon or the app icon.
- Do not change the gap between the plus and the minus.
- Do not stretch, slant or outline the wordmark. Do not add shadows or gradients.
- Do not put the wordmark on a photograph without a plain ground behind it.

## Known risks

- The sign is a common mathematical sign. Other products use a plus and a minus for a difference view or for a control. The favicon can look like one of these.
- The letter a comes immediately before the sign. Some readers can see a grade.
- Many wordmarks replace a t with a plus. This wordmark uses a different sign, but the method is the same.
