# Notices for brand/logo

Every mark in this folder was drawn for this project, by hand, as SVG code. No mark was traced,
copied or generated from another image. The items below came from outside.

## In the deliverables

### Space Grotesk

The letters of the word "Aftermath" are outlines of Space Grotesk. They are in `wordmark/` and in
every `lockup-*.svg` under `finalists/`. The lockups use weight 600. `wordmark/wordmarks.json` also
has weight 500, for comparison in the gallery.

- Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk)
- Licence: SIL Open Font License, Version 1.1 (https://openfontlicense.org). The copyright notice
  names no Reserved Font Name.
- Source of the font files: npm package `@fontsource/space-grotesk` 5.3.1 (its metadata gives the
  font version as v22). Files used: `space-grotesk-latin-500-normal.woff` and
  `space-grotesk-latin-600-normal.woff`.
- What was done: `tools/build.mjs` changed the letters to outlines and set the space between
  letters by hand. The shapes of the letters were not changed.
- The font files are not in this repository. They are installed on the build machine only.

### Inter

One font file is in `vendor/inter/` with its licence text. The gallery page uses it for its own
text and for the line of body text beside each mark. It is not part of any logo file.

- Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)
- Licence: SIL Open Font License, Version 1.1. The full text is in `vendor/inter/LICENSE`.
- Source: npm package `@fontsource/inter` 5.3.2, file `inter-latin-400-normal.woff2`, not changed.

## Tools (not in the deliverables)

| Tool | Version | Licence | Use |
| --- | --- | --- | --- |
| opentype.js | 1.3.4 | MIT, Copyright (c) 2020 Frederik De Bleser | Reads the font and writes the outlines |
| tiny-inflate | 1.0.3 | MIT, Copyright (c) 2015-present Devon Govett | Used by opentype.js |
| string.prototype.codepointat | 0.2.1 | MIT, Copyright Mathias Bynens | Used by opentype.js |
| Playwright with headless Chromium | 1.66.1 | Apache-2.0 | Screenshots, through the repository's `tools/shot.mjs` |
| @axe-core/playwright | 4.14.1 | MPL-2.0 | The automatic accessibility check of the gallery page |

The versions are those in `tools/pnpm-lock.yaml` and on the build machine on 25 December 2026.

## What has not happened

No mark here has had a trademark search. No mark here has been tested with people.
