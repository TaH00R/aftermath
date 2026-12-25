# Notices: sites/04-field-map

Everything in this site that was not written for it is listed here, with its source and its licence. Versions are the ones in `pnpm-lock.yaml`. Licence facts were read on 25 December 2026 from the installed packages and from the addresses given.

## Fabric Kit (shipped, changed)

- Source: https://fabrickit.org and https://github.com/inkspireadi/fabric-kit (branch `main`, last push 18 December 2026, `package.json` version 0.1.0).
- Installed with the shadcn CLI 4.24.1 from the registry at https://fabrickit.org/r/. The items asked for: `map`, `goo-slider`, `sheet`, `progress`, `radio`, `switch`, `button`. They brought `theme`, `mount`, `cloth-drop`, `dither`, `goo` and `goo-slide` with them.
- Where it is: `src/lib/fabricui/` (the engines) and `src/components/fabricui/` (the React components and their CSS). The theme variables are in `src/index.css`.
- Used for: the survey sheet (map), a place's sheet (sheet), litres of water for a terrace (goo slider), shares shown as bars and the mastery band (progress), the observations (radio), the Reduce motion switch (switch) and the buttons (button).
- Licence: MIT. The repository's `LICENSE` file says "Copyright (c) 2026 Aditya Sur". The same file is at `src/lib/fabricui/LICENSE`, and the built site carries it as `licences/fabric-kit.txt`.
- The registry items name no npm packages as dependencies. They need only React, which the site has.

The terms page, https://fabrickit.org/terms, is dated "Last updated 3 December 2026". It says:

> The components are free to use under the MIT License. Copy them into your projects, personal or commercial, and change them however you like: once installed, the code is yours.

> The site and the components are provided as they are, without warranty of any kind. Test them in your own project before you rely on them. Fabric Kit isn't liable for any loss or damage that comes from using them.

> Please don't use the site in ways that harm it or its visitors, such as overloading it with automated requests. Pages, components and these terms may change; the date at the top says when they last did.

Not clear, and not assumed here:

- The registry files have no licence field and the installed files had no licence header. The MIT licence is taken from the terms page, the repository's `LICENSE` file and its `package.json`. Each file here now has a header that names the source and the licence.
- The terms page says it can change. What applies later can differ from what was read.
- The original map draws San Francisco. A comment in its source says the outline is "from Code for Germany's click_that_hood". The licence of that outline was not checked. This site ships none of it: see the next list.

## What was changed in the Fabric Kit files

- `map-engine.js`, `map-engine.d.ts`, `map.tsx`, `map.css`: rewritten as an invented survey sheet. The San Francisco outline, hills, parks, lake, bridges, places, notes and scale bar are removed. The coast, river, reservoir, hills, terraces and quarters are made up for this site. Places are buttons with a mark for how far each is built. The pin reports where it lands and opens a place. The relief is printed in three inks.
- `goo-slider-engine.js`, `goo-slider-engine.d.ts`, `goo-slider.tsx`, `goo-slider.css`: the slider is now a native range input under the drawn one. The original was a `div` with `role="slider"`.
- `sheet-engine.js`, `sheet-engine.d.ts`, `sheet.tsx`, `sheet.css`: no form and no Cancel and Save buttons. The sheet is fixed to the left edge of the window and comes up from below. It scrolls. A click on the backdrop can be passed to the page.
- `progress.tsx`, `progress.css`, `progress-engine.js`: a bar marked `aria-hidden` takes no `progressbar` role. The bar keeps a CSS picture of its value under the canvas.
- `radio.tsx`, `radio.css`: only the list is kept. The cards variant and its `goo-slide` highlight are removed. The rows are larger.
- `switch.css`, `button.css`: the focus mark is an outline, the type and the targets are larger.
- `cloth-drop.js`: its request to Google Fonts is removed, so the page asks no other host for anything. Reduced motion comes from `reduce.js`.
- `goo.js`, `progress-engine.js`, `sheet.css`, `radio.css`, `switch.css`, `button.css`, `goo-slider.css`: they follow the page's Reduce motion switch as well as the system setting.
- `reduce.js` and `reduce.d.ts` are new. They are not part of Fabric Kit.
- Not changed, except for a header line: `dither.js`, `mount.js`, `switch-engine.js`, `switch.tsx`, `button.tsx` and the remaining `.d.ts` files.
- Installed and then deleted, because nothing uses them: `goo-range`, `goo-steps`, `goo-liquid`, `goo-slide`.
- The pin drawn beside a place name in the list (`src/App.tsx`) uses the pin outline from Fabric Kit's map.

## three.js (shipped)

- Package: `three` 0.188.0, from npm. Home: https://threejs.org/
- Used for: the drawing of the three terraces after a season is run. It loads only when a result is drawn.
- Licence: MIT. The package's `LICENSE` file says "Copyright © 2010-2026 three.js authors". The built site carries it as `licences/three.txt`.

## React (shipped)

- Packages: `react` 19.3.1, `react-dom` 19.3.1 and `scheduler` 0.28.0, from npm. Home: https://react.dev/
- Licence: MIT. Each package's `LICENSE` file says "Copyright (c) Meta Platforms, Inc. and affiliates." The built site carries them as `licences/react.txt`, `licences/react-dom.txt` and `licences/scheduler.txt`.

## Tailwind CSS (its generated stylesheet ships)

- Packages: `tailwindcss` 4.3.5 and `@tailwindcss/vite` 4.3.5, from npm. Home: https://tailwindcss.com
- Used for: layout and type utilities. The base rules and the utilities that the page uses are in the built stylesheet.
- Licence: MIT. The package's `LICENSE` file says "Copyright (c) Tailwind Labs, Inc." The built site carries it as `licences/tailwindcss.txt`.

## Fonts (shipped)

- Inter, variable: `@fontsource-variable/inter` 5.3.2, from npm. Font source: https://github.com/rsms/inter. Used for body text. Latin subset, the weight axis, normal style. SIL Open Font License 1.1. "Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)". The built site carries the package's `LICENSE` file as `licences/inter.txt`.
- Space Grotesk, variable: `@fontsource-variable/space-grotesk` 5.3.1, from npm. Font source: https://github.com/floriankarsten/space-grotesk. Used for headings, place names and the name of the project. Latin subset. SIL Open Font License 1.1. "Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk)". The built site carries the package's `LICENSE` file as `licences/space-grotesk.txt`.
- IBM Plex Mono: `@fontsource/ibm-plex-mono` 5.3.2, from npm. Used for quantities from the engine. Latin subset, weights 400 and 500. SIL Open Font License 1.1. "Copyright 2017 IBM Corp. All rights reserved." The built site carries the package's `LICENSE` file as `licences/ibm-plex-mono.txt`.
- The three packages are made by Fontsource: https://github.com/fontsource/font-files. The font files are bundled. The page asks no font service for anything.

## Used to build, not shipped

- `vite` 8.4.6: MIT.
- `@vitejs/plugin-react` 6.4.0: MIT.
- `typescript` 7.1.2: Apache-2.0.
- `@types/react` 19.3.4, `@types/react-dom` 19.3.0, `@types/three` 0.188.0, `@types/node` 22.20.8: MIT.
- `shadcn` 4.24.1 (the CLI that copied the Fabric Kit files in): MIT, as the npm registry records it. It is not a dependency of the site. No shadcn/ui component is used.

## From this repository

- The Harvest engine, the diagnosis and mastery models, the authored content and the status list come from `packages/`, `content/` and `sites/shared/`. They are the project's own work.
- The sentences on the page come from `sites/shared/copy.md`. README.md lists the lines that were added for this site.

## Nothing else

- The survey sheet and the terrace drawing are made in code. There are no photographs, models, textures, sounds or icon sets.
- There are no trackers and no analytics. The page asks no other host for anything when it runs.
