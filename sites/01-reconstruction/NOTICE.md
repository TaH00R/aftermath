# Notices: sites/01-reconstruction

Everything in this site that was not written for it, with its source and its licence.
Versions are the ones in `pnpm-lock.yaml`. Licence facts were read from the installed packages on 25 December 2026.

## Shipped to the browser

### three.js

- Package: `three` 0.188.0, from npm. Home: https://threejs.org/
- Used for: the valley scene (renderer, geometry, lights, fog). One add-on from the same package is used:
  `examples/jsm/utils/BufferGeometryUtils.js`.
- Licence: MIT. The package's `LICENSE` file says "Copyright © 2010-2026 three.js authors".
- The built site carries that file as `licences/three.txt`.

### GSAP, with its ScrollTrigger plugin

- Package: `gsap` 3.15.1, from npm. Home: https://gsap.com
- Used for: reading the scroll position to move the camera and the recovery level, and the short
  animation after a plan is run.
- Licence: GSAP's own Standard "No Charge" licence. It is not an open-source licence.
- The installed package contains no licence file. It says this instead:
  - `package.json`: `"license": "Standard 'no charge' license: https://gsap.com/standard-license."`
  - `README.md`: "GreenSock's standard "no charge" license can be viewed at https://gsap.com/standard-license."
    and "Copyright (c) 2008-2026, GreenSock. All rights reserved."
  - the banner on `gsap-core.js` and `ScrollTrigger.js`: "@license Copyright 2008-2026, GreenSock. All rights
    reserved. Subject to the terms at https://gsap.com/standard-license"
- That address was read on 25 December 2026. It redirects to https://gsap.com/community/standard-license/.
  The page is titled "Standard "No Charge" GSAP License", gives an effective date of 30 April 2025 and a last
  modified date of 30 May 2025, and names Webflow as the owner. As read there:
  - It grants "a non-exclusive, worldwide license to use, reproduce, display, and implement GSAP Products
    solely for Permitted Uses". Permitted Uses cover use on a website, web application or other digital interface.
  - Prohibited Uses are uses in a tool that lets its users build visual animations without code, in
    competition with Webflow's own. This site is not such a tool.
  - It forbids removing or altering proprietary notices in GSAP. The build keeps the two banners above in
    the shipped JavaScript; see README.md for the check.
  - It is subject to Webflow's Terms of Service and says it may be amended.
- Not clear, and not assumed here:
  - The terms live only at that address and can change, so what applies later may differ from what was read.
  - Webflow's Terms of Service, which the licence refers to, were not read.
  - The licence gives no text to reproduce with a copy, so none ships with the site beyond the banners.

### Inter (variable)

- Package: `@fontsource-variable/inter` 5.3.2, from npm. Packaged by Fontsource: https://github.com/fontsource/font-files
- Font source: https://github.com/rsms/inter
- Used for: body text. The `wght` axis, normal style.
- Licence: SIL Open Font License 1.1. "Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)".
- The built site carries the package's `LICENSE` file as `licences/inter.txt`.

### Space Grotesk (variable)

- Package: `@fontsource-variable/space-grotesk` 5.3.1, from npm. Packaged by Fontsource.
- Font source: https://github.com/floriankarsten/space-grotesk
- Used for: headings and the name in the top bar.
- Licence: SIL Open Font License 1.1. "Copyright 2020 The Space Grotesk Project Authors
  (https://github.com/floriankarsten/space-grotesk)".
- The built site carries the package's `LICENSE` file as `licences/space-grotesk.txt`.

### IBM Plex Mono

- Package: `@fontsource/ibm-plex-mono` 5.3.2, from npm. Packaged by Fontsource.
- Used for: instrument readouts and scene labels. Latin subset, weights 400 and 500.
- Licence: SIL Open Font License 1.1. "Copyright 2017 IBM Corp. All rights reserved."
- The built site carries the package's `LICENSE` file as `licences/ibm-plex-mono.txt`.

## Used to build, not shipped

- `vite` 8.4.6: MIT.
- `typescript` 7.1.2: Apache-2.0.
- `@types/three` 0.188.0 and `@types/node` 22.20.8: MIT.

## From this repository

- The Harvest engine, the diagnosis and mastery models, the authored content and the status list come from
  `packages/` , `content/` and `sites/shared/` in this repository. They are the project's own work.

## Nothing else

- All geometry in the scene is generated in code. There are no models, textures, images, icons, sounds or
  shaders from anywhere else. The small symbols beside words are drawn in `src/dom.ts`.
- The page loads nothing from another host. There are no trackers and no analytics.
- No logo or mascot is used. The name is set in type.
