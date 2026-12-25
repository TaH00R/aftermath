# Notices for the Signal site (sites/03-signal)

This file lists each third-party font, library and effect in this site.
It gives the source and the licence of each one.
The built site shows this file on its credits page (`credits.html`).

All items were copied, installed or read on 25 December 2026.

Two items need a decision before any public release:

- The glyph-3d engine has no licence. See section 2.
- The Devault library was not used. See section 3.

## 1. Fonts

The site bundles three font families from the Fontsource packages on npm.
The browser gets every font file from the site itself.
Each licence below was read in the `LICENSE` file of the installed package.
The build copies these three `LICENSE` files to `licences/`, and the credits page links to them.

### Inter (variable weight)

- Use: body text.
- Package: `@fontsource-variable/inter`, version 5.3.2. https://fontsource.org/fonts/inter
- Licence: SIL Open Font License, Version 1.1 (OFL-1.1). https://openfontlicense.org
- Copyright notice in the licence file: "Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)".

### Space Grotesk (variable weight)

- Use: headings.
- Package: `@fontsource-variable/space-grotesk`, version 5.3.1. https://fontsource.org/fonts/space-grotesk
- Licence: SIL Open Font License, Version 1.1 (OFL-1.1). https://openfontlicense.org
- Copyright notice in the licence file: "Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk)".

### IBM Plex Mono (weights 400, 500 and 600, Latin subset)

- Use: readouts, the signs of the figures, the meters, the chart and the band of signs.
- Package: `@fontsource/ibm-plex-mono`, version 5.3.2. https://fontsource.org/fonts/ibm-plex-mono
- Licence: SIL Open Font License, Version 1.1 (OFL-1.1). https://openfontlicense.org
- Copyright notice in the licence file: "Copyright 2017 IBM Corp. All rights reserved."

The font files are not changed.

## 2. glyph-3d engine (vendored, no licence)

- Use: the engine draws the 3D figure that is made of signs.
- Source: https://rahazh.com/s/glyph-3d (the skill "glyph-3d", version 1.0.0 in its `SKILL.md`).
- Copied from: the local copy of that skill in this project, folder `.local/skills/glyph-3d/engine/`.
- Location in this site: `src/vendor/glyph-3d/`.
- The four engine files are copies without changes. Their SHA-256 sums are equal to the sums of the source files:
  - `glyph3d.js` b4ad66d668d9fdc9901dae169624bd5c123c3460a8521e1c0351c7e208a8de3b
  - `shapes.js` 50ed18c1d0263cd4fe1231375dccb86fb25860915596e34b3bc3d5715701cbf6
  - `signs.js` 230fa0bbbf50dac983564f57aba49e8b267e5adeec9261f7d1c89cab03760f09
  - `land.js` 13a94fea5ddb88d279e815ec5ebf21c0bc1aeb778dbe4099ee16fa07ccab4ab3

Licence:

- glyph-3d ships no licence file. Its `NOTICE.md` only covers a land mask derived from three.js.
- No file in the skill gives a right to copy, change or publish the engine.
- **Permission must be confirmed before any public release.** Ask the author, or replace the engine.

The `NOTICE.md` of glyph-3d is beside the vendored code, at `src/vendor/glyph-3d/NOTICE.md`. This is its full text:

> - `engine/land.js` is a 1-bit land mask made by thresholding the Earth
>   specular map from the three.js examples (MIT, three.js authors).
> - The effect's structure (a raymarched shape cut into a grid of signs, tiers,
>   a centre-out pop-in, bloom) was studied from modal.com's public hero. No
>   code, signs, colours or shapes from it are included.

More facts:

- `glyph3d.js` imports `land.js`. Thus the land mask is in the built script. No figure on this site uses the mask.
- `src/vendor/glyph-3d/glyph3d.d.ts` is not a part of glyph-3d. It was written for this site and declares types only.
- This site adds its own shapes, sign set and palette through the objects that the engine exports (`SHAPES`, `GLYPH_SETS`, `PALETTES`). It uses none of the shapes or sign sets of the engine.

## 3. Devault ASCII library (not used, no export is shipped)

The brief for this site asked for two or three effects from the Devault ASCII library, through the export feature of that site.

- No Devault file, code, image or video is in this site.
- The folder `src/vendor/devault/` does not exist.
- The agent that built this site did not sign in to Devault and exported nothing.

Reason:

- The terms allow the use of gallery pieces in a website.
- The terms do not allow an automated agent to operate an account, and they say that an account is for one person.
- An AI agent built this site through an automated browser. Thus the agent did not sign in.
- A person can sign in and export by hand. That person must then add the export and its source to this file.

The effects in section 4 were written for this site as a replacement.

### What the terms say

Both pages were read on 25 December 2026. The quotations are exact.

Devault ASCII terms, https://devault.design/ascii-art-generator/terms/ ("Last updated 2 December 2026"):

> The conversion happens in your browser; we never receive your pictures or videos. What you make is yours. You are responsible for having the right to use the pictures and videos you put in, and for what you do with the results.

> You may download pieces from the library for your own projects, personal or commercial, with credit appreciated and not required. Do not sell the library files on as a collection, and do not claim that we endorse what you make.

> A free account is needed to save and download. Keep your sign-in to yourself and give us a true e-mail address.

> The wider Devault terms are at devault.design/terms.

Devault Terms of Use, https://devault.design/terms ("Operated by HYDRANODE LTD · Last updated 24 December 2026"):

Section 04, "Your account":

> An account is for one person. Sharing credentials, pooling an account across a team, or operating multiple accounts to multiply free-tier or rate-limited access is not permitted and is treated as a breach of section 8.

Section 07, "Your license to use the library":

> Devault-made visual assets go further. The gradient packs (the ASCII pattern pack among them), the icon pack, the pieces in the ASCII art gallery and the motions in Gradient Motion’s library are made by Devault. You may use the ones you are entitled to in your own and your clients’ work, commercially included: on websites, in apps and products, and in marketing. You may not resell or redistribute them as they are, alone or as a collection, or offer them as assets of your own.

Section 08, "Acceptable use and anti-extraction":

> The library is the product. Systematic collection of it is prohibited — whether performed by a human, a script, or an AI agent. Except as expressly permitted in this section, you must not, and must not enable or instruct anyone or anything else to:

Two items of the list that follows that sentence:

> scrape, crawl, spider, harvest, mirror, cache, archive, re-host, or bulk-download any part of the Service or its content, by any means — including scripts, scrapers, robots, headless or automated browsers, browser extensions, autonomous or semi-autonomous AI agents, LLM-driven browsing tools, MCP clients, or any other software acting on a person’s behalf — and including manual, human-performed systematic collection (for example, saving screens one by one at scale);

> share, pool, or automate accounts, or use the Service in a way that degrades it for others.

Section 11, "The ASCII art generator and its gallery":

> The ASCII art generator is free. It converts in your browser: the image or video you start from is not sent to us, and neither is what you export, which is saved straight to your device. Exporting needs a free account, and no payment method is asked for.

> The gallery. Every piece in the ASCII art gallery is made by Devault: you may use it as section 7 allows for Devault-made visual assets, without needing a plan. We may add or remove pieces at any time.

### What was seen without an account

- The gallery shows its pieces as images and videos.
- The export step of the generator showed two choices: "Export image" and "Download video" (720p, 1080p, 4K).
- The export step showed no code export. The choices for a signed-in account were not seen.
- Nothing was exported or downloaded.
- No page on that site gave an instruction outside the brief.

## 4. Effects written for this site

These parts are own work. No code in them comes from Devault or from another source.
They use the usual method of pictures in characters: a brightness for each cell, a ramp of signs from faint to dense, and an ordered dither.

- `src/effects/field.ts`: the band of signs at the end of the page. It uses value noise from a fixed seed, a ramp of five signs and the standard 4 x 4 Bayer matrix.
- `src/dom.ts`, function `meter`: a quantity set as a row of signs.
- `src/instruments/mastery.ts`, function `chart`: the estimate after each answer, plotted in characters.
- `src/figure/forms.ts`: the shapes of the figure, written as GLSL text for the shape library of the engine. They call only two helpers of the engine, `sdBox` and `sdSphere`.
- `src/figure/stage.ts`: the sign set of the figure. It draws the five signs with the bundled IBM Plex Mono.

## 5. Build tools (not in the built site)

- Vite 8.4.6, MIT licence. https://vite.dev
- TypeScript 7.1.2, Apache License 2.0. https://www.typescriptlang.org/
- `@types/node` 22.20.8, MIT licence.

The versions and licences come from the `package.json` files of the installed packages.

## 6. Code of this project

The site runs the engine of this project in the browser: `sites/shared`, `packages/simulation`, `packages/contracts` and `content/`.
That code and the copy in `sites/shared/copy.md` are a part of this project. They are not third-party items.
The palette and the choice of the three fonts come from `DESIGN.md` of this project.

## 7. At run time

- The site has no tracker and no analytics.
- The site makes no request to another host. All fonts, scripts and styles come from the site itself.
- The site uses no image, sound or video file.
