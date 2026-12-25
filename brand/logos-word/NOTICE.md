# NOTICE: fonts and tools used in `brand/logos-word`

Everything in this folder was drawn for this project. The letter outlines come from open-licensed fonts. This file records each font and each tool.

## Font in the deliverables

| Font | Space Grotesk, weights 300, 400, 500, 600 and 700, font version 2.000 |
| --- | --- |
| Copyright | Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) |
| Licence | SIL Open Font License, Version 1.1 (http://scripts.sil.org/OFL) |
| Source | npm package `@fontsource/space-grotesk` 5.3.1, files `space-grotesk-latin-<weight>-normal.woff` |
| Where | Every SVG in `explorations/`, `plus-or-minus/`, `second-growth/` and `growing-weight/`, and the outlines in `index.html` |
| Changes | The script outlines the glyphs and changes them: cuts, added shapes, joined letters, slanted letters, hand kerning, and weights mixed from two outlines. Weights above 700 are an extrapolation by the script. |

The licence file in the package does not declare a Reserved Font Name. The wordmarks are artwork, not font software, and they do not use the font name.

## Fonts in the gallery page only

| Font | Where | Copyright | Licence | Source |
| --- | --- | --- | --- | --- |
| Inter, weights 500 and 700 | Outlines in the "plain name" comparison strip of `index.html`. The file `vendor/inter/inter-latin-500-normal.woff2` sets the navigation text of the header test. | Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter) | SIL Open Font License, Version 1.1. Full text: `vendor/inter/LICENSE` | npm package `@fontsource/inter` 5.3.2 |
| IBM Plex Mono, weight 600 | Outlines in the "plain name" comparison strip of `index.html` | Copyright 2017 IBM Corp. | SIL Open Font License, Version 1.1 | npm package `@fontsource/ibm-plex-mono` 5.3.2 |

No finished wordmark uses Inter or IBM Plex Mono.

## Shapes drawn by the script, not taken from a font

- the plus-or-minus sign and the plus signs;
- the therefore dots and the syllable dots;
- the waves and the fraction bar;
- the arch of the bridge and the tall stems;
- every favicon tile.

## Tools (not part of a deliverable)

| Tool | Version | Licence | Use |
| --- | --- | --- | --- |
| opentype.js | 1.3.4 | MIT, Copyright (c) 2020 Frederik De Bleser | Reads the font files and gives the glyph outlines |
| tiny-inflate | 1.0.3 | MIT | Dependency of opentype.js |
| string.prototype.codepointat | 0.2.1 | MIT | Dependency of opentype.js |
| Paper.js (`paper`) | 0.12.20 | MIT, Copyright (c) 2011 - 2020 Jürg Lehni & Jonathan Puckey | Joins, cuts and moves the outlines |
| `tools/shot.mjs` of this repository, with Playwright 1.66.1 (Apache-2.0) and headless Chromium | | | Screenshots of the gallery |
| FFmpeg 6.1.1 (GPL build on the build machine) | | | Enlarged copies of the small screenshots |

The exact package versions are in `tools/pnpm-lock.yaml`.
