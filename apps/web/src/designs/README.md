# Interface designs

A design is one stylesheet, `<id>.css`, that changes how the game looks and is laid out. The markup,
the words, the controls and the game itself are the same in every design. The design lab (the bar at
the foot of the page) switches between designs and can show two side by side.

`index.ts` lists the designs in slider order. `instrument` is the kit as it comes and has no
stylesheet.

## How a design is applied

```
.app[data-design="<id>"][data-restored="0..4"]   style="--recovery: 0..1"   your tokens go here
  .app__body                 the lab's tuning layer (density, corners, accent hue). Do not style it.
    .frame[data-phase][data-recovery="damaged|stabilizing|restored"]
      .frame__bar  .frame__brand  .frame__mark  .frame__loop  .frame__nav
      .frame__main
        .screen              one rebuilt screen: kit components (.k-*) and the screen's own classes
```

Every selector in a design file starts with `[data-design="<id>"]`. Nothing else: no `:root`, no bare
element or class selectors. Two designs are on the page at once during a comparison, and a rule that
escapes its wrapper restyles the other one.

`--recovery` is the share of the city's milestones that are done and `data-restored` the number of
districts fully restored; both sit on the wrapper, so a token can be written in terms of them.
`data-phase` is the screen showing, and `data-recovery` the state of the district the learner is in.

## What a design may change

1. **Role tokens**, declared on the wrapper: surfaces, text, lines, accent, fill, status, model, focus,
   type, space, radius, border, shadow, motion. The full list with comments is `src/styles/tokens.css`.
   This is most of a design. Kit components read role tokens only, so they follow.
2. **Kit components** (`.k-*`), when tokens are not enough: a different button shape, a different
   meter track. Keep every state the component has (hover, pressed, disabled, busy, invalid, checked).
3. **The frame and the screens' layout hooks** (`.frame__*`, `.screen*`, and each screen's own
   classes): order, grid, proportions, what is beside what.
4. **Decoration drawn in CSS**: rules, grids, textures made from gradients, `::before` and `::after`
   marks. Decoration is never the only carrier of meaning and is never text that matters.

## What a design must not change

- **Meaning.** Recovery green is a need that is met, amber is a warning, red is critical, blue is the
  model speaking. A design may pick its own greens and ambers; it may not swap the roles.
- **Status is a shape and a word.** Never colour alone.
- **Targets.** `--k-target` (44 px) and `--k-target-gap` are floors. Do not set them lower, and do not
  shrink a control below them by other means.
- **Focus.** One visible focus mark on everything that takes focus, at least 3:1 against what is
  around it. Change `--k-focus` if you must; do not remove or hide the ring.
- **Text sizes are in rem** and line heights unitless, so the text-size setting still works at 200%.
- **Nothing hidden.** No `display: none` or `visibility: hidden` on content or controls. Order may
  change visually only where reading order and tab order still make sense.
- **Motion** only answers an action, uses the `--k-dur-*` tokens, and is not needed to understand
  anything.

## Accessibility modes win

`src/styles/modes.css` re-declares tokens for high contrast, enhanced focus, readable and mono fonts,
line spacing, patient mode, reduced motion and forced colours, with `!important`, on the root and on
`[data-design]`. So in high contrast your colour tokens are replaced by the checked high-contrast set,
and when the learner picks a typeface your font tokens are replaced. You do not need guards for this.
But a colour or a font written straight into a rule (not through a role token) is not replaced, so:
colours and fonts in your rules come from role tokens, or from your own custom properties that you
re-point under `:root[data-contrast="high"] [data-design="<id>"]` and `@media (forced-colors: active)`.

A light design sets `color-scheme: light` on its wrapper. The page behind the app and the browser's
scrollbars follow the app's ground colour by themselves.

## Contrast you must hold (WCAG 2.2 AA)

- Text against its surface: 4.5:1 (3:1 at 24 px and above, or 19 px bold and above).
- `--k-edge` (the boundary of anything you can use), icons that carry state, focus ring, meter fills
  against their track: 3:1.
- `--k-accent-ink` on `--k-accent`: 4.5:1.
- `--k-line` only separates; it has no minimum.

`shots.mjs --axe` reports contrast failures that axe can compute. It cannot see text over gradients or
images, so check those by hand and say so in your notes.

## Typefaces

Installed and self-hosted (all SIL Open Font License): Inter, Space Grotesk, IBM Plex Mono, Atkinson
Hyperlegible, Archivo (with width axis), Bricolage Grotesque, Figtree, Fraunces, Geist, Geist Mono,
JetBrains Mono, Literata, Newsreader, Public Sans, Source Serif 4, B612, B612 Mono. Load what you use
at the top of your file, for example `@import "@fontsource-variable/fraunces/index.css";` (family name
`"Fraunces Variable"`), or `@import "@fontsource/b612/400.css";` (family name `"B612"`). A typeface
that is not in this list needs the integrator to install it: ask, do not add packages.

## Looking at your work

```sh
H=/home/trideep/temp-use/aftermath/.local/dh-full-<you>
$H run 'cd apps/web && pnpm exec vite build && node e2e/shots.mjs --states specimen,crisis-plan,review --designs <id> --widths 1280,390 --axe --out shots/<id>'
$H pull apps/web/shots/<id>
```

`e2e/shots.mjs` opens any screen of the game from a saved session, in any design, at any width; its
header lists the options (`--vs` for a split against another design, `--contrast high`, `--text 2`,
`--open mirror`, `--lab`). `--states all` covers every screen of the walk. `?specimen` is one page
with every kit component on it.
