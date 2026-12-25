# Notice: outside material in this folder

Every mark, every favicon and the gallery page in this folder were drawn and written for this project.
One outside asset is in the deliverables: the letterforms of the name.

## Space Grotesk (in the deliverables, as outlines)

- What is used: the outlines of the nine letters of "aftermath" from Space Grotesk SemiBold (weight 600,
  font version 2.000), with the kerning of the font. `tools/build.mjs` writes them as one SVG path into the
  18 `lockup-*.svg` files in `level/`, `counter/` and `fork/`.
- Copyright: Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk).
- Licence: SIL Open Font License, Version 1.1 (https://scripts.sil.org/OFL). The licence file in the package
  names no Reserved Font Name.
- Source of the font file: the npm package `@fontsource/space-grotesk` 5.3.1 (package licence: OFL-1.1),
  file `files/space-grotesk-latin-600-normal.woff`.
- The font file itself is not in this repository. `pnpm install` in `tools/` downloads it into `tools/node_modules`.
- The trial sheet (`node build.mjs trials`) also reads weights 500 and 700 from the same package. No deliverable has them.

## Tools (not in the deliverables)

| Tool | Version | Licence | Use |
| --- | --- | --- | --- |
| opentype.js | 2.0.2 | MIT | Reads the font file and gives the outlines and the kerning. |
| `@fontsource/space-grotesk` | 5.3.1 | OFL-1.1 | Supplies the font file. |
| Node.js | 22 | MIT | Runs `tools/build.mjs`. |
| pnpm | 12 | MIT | Installs the two packages above. |

The screenshots in `shots/` were made with `tools/shot.mjs` of this repository, which drives a headless Chromium.
`shots/` is not in git.

## Not used

- No font file, image, icon set or template from outside is in this folder.
- The gallery page asks for Inter and IBM Plex Mono by name and loads no font file. It shows the system fonts
  when those two are not installed.
- No existing logo was looked up, traced or copied. The notes on what a mark could be mistaken for come from memory.
