# Notices for the pop-up field guide (sites/02-popup)

Everything in this variation that was not written for it is listed here, with its source and licence.
The licence texts themselves are appended to `credits.txt` when the site is built. They are read from
the installed packages and from `src/vendor/papercraft/LICENSE`, not retyped.

## Shipped with the site

### papercraft kit (library code, effects and sound)

- What: `paperkit-3d.js`, `paperkit-2d.js`, `paper-motion.js` and `paper-sound.js`, copied without changes into
  `src/vendor/papercraft/lib/`. They provide the cut-card meshes and their printed faces, the paper
  textures (drawn in the browser, no image files), the hinge and spring motion, the soft shadows, the
  lens pass (depth of field, contact shading, grade, haze, vignette) and the paper sounds (made in the
  browser with Web Audio, no audio files).
- Source: https://github.com/xikhar/papercraft, the `papercraft` skill, version 0.8.1,
  commit d47993ebd53cb26e9ea9ad8af4a145ef8bfe033b.
- Licence: MIT. Copyright (c) 2026 Shikhar. The full text is in `src/vendor/papercraft/LICENSE`.
- Not used: the skill's gallery images and films, its example scenes and its harness. None of them is
  in this folder or in the build.
- Added here: the `.d.ts` files beside the four library files are type declarations written for this
  site. They contain no code from the kit.

### three.js

- What: the 3D renderer, version 0.187.0, the version the kit says it was tested with.
- Source: https://github.com/mrdoob/three.js, npm package `three`.
- Licence: MIT. Copyright 2010-2026 three.js authors.

### Fonts

All three are bundled with the build through Fontsource packages. Nothing is fetched from another host.

| Font | Used for | Package | Licence |
| --- | --- | --- | --- |
| Inter (variable) | Body text and controls | `@fontsource-variable/inter` | SIL Open Font License 1.1 |
| Space Grotesk (variable) | Headings and the lettering printed in the scene | `@fontsource-variable/space-grotesk` | SIL Open Font License 1.1 |
| IBM Plex Mono (400, 500) | Quantities and readouts | `@fontsource/ibm-plex-mono` | SIL Open Font License 1.1 |

Each package's `LICENSE` file names the copyright holder of its font. Those files are appended to
`credits.txt` at build time.

## Used to build the site, not shipped

| Tool | Licence as declared in its package |
| --- | --- |
| Vite | MIT |
| TypeScript | Apache-2.0 |
| `@types/three`, `@types/node` | MIT |

## Written for this site

- The scenes: every outline, print and layout in `src/scene/`. No drawing, layout, subject or colour
  is taken from the kit's gallery.
- The drawn marks in the page (tick, cross, drop, heap and the others in `src/dom.ts`).
- The paper grain behind the instruments: an SVG noise filter written inline in `src/styles/site.css`.

## From the project itself

The engine, the scenario content, the status record and the copy come from this repository
(`packages/simulation`, `packages/contracts`, `content/`, `sites/shared/`). They are not third-party.

## Not present

No photographs, illustrations, icon sets, audio files, video, analytics, trackers or requests to
other hosts.
