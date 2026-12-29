# Accessibility and inclusion
Target WCAG 2.2 AA where applicable; do not claim conformance without audit. User chooses accommodations, no disability diagnosis or disclosure required. Standard, high contrast, focus, reduced motion, structured text and patient modes are combinable. Same state, actions, learning objectives and rubric across modes. No mandatory drag, precision, audio, color, spatial navigation or timed response. Provide native semantic controls, labels, headings, landmarks, skip links, visible focus, logical tab order, keyboard shortcuts with alternatives, accessible dialogs and focus restoration. Announce meaningful state changes via restrained live regions; avoid flooding. Screen reader text describes relevant objects, quantities, relationships and consequences. Provide captions/transcripts, adjustable text/spacing, responsive reflow, contrast, non-color symbols, pause and reset. Respect prefers-reduced-motion; no flashing. Read-aloud optional, never required. Preserve settings locally and allow reset.

## Acceptance
Complete Harvest from landing to transfer using keyboard alone and structured DOM mode without canvas. Compare canonical state hashes across equivalent commands in both modes. Test zoom/reflow, focus, contrast, reduced motion, screen reader with actual assistive technology if available; report what was not tested. Automated axe checks supplement manual tests, not replace them. Recruit disabled participants only voluntarily and with consent; never simulate disability as evidence of lived usability. No accommodation penalties. Future: switch access, voice controls, multilingual authored content and co-design with disabled learners.

## Results, 26 December 2026
These are automated checks in Chromium on one Linux machine, plus screenshots looked at by the developer's tools. They are not an audit, and no conformance is claimed.

| Checked | How | Result |
| --- | --- | --- |
| All three crises, landing to restored district, by keyboard only, in both views | `e2e/play.mjs --strict` | 16 runs pass; axe reports nothing |
| Same commands in both views give the same state hashes and the same evidence | the same walk compares them; the hypotheses are computed from that evidence alone | Equal |
| High contrast, forced colours, 200% text with loose spacing, 320 px, 320 px with 200% text, no WebGL | `e2e/modes.mjs`: 12 screens in 8 modes, for axe, reflow, visible focus, focus not covered, controls of at least 24 px | 96 of 96 pass |
| Reduced motion | The camera cuts, a season jumps to its end, nothing plays by itself | Pass |
| Touch and mouse at 390 and 1280 px | `e2e/shell.mjs` | Pass |

The 320 px screenshots showed the city picture covering the list of districts. That is fixed, and the check for covered focus was added because of it.

### Not checked, and known limits
- **No screen reader has been used.** Names, roles, headings and live regions are tested as markup only.
- Nobody has listened to read aloud with a real voice. It uses the browser's speech, and some browsers send the text to an online voice; the setting says so.
- No disabled person has tried the game. No claim is made about how usable it is for anyone.
- At 200% text the 3D view keeps a small picture above its panel. The Notebook is the better view there.
- In forced colours two pairs of patterns in the Harvest drawing's key look alike. Every number in the drawing is also written beside it.
- Name plates in the 3D scene do not grow with the text size. The Objects list has the same names as text that does.
- English only. Firefox and Safari have not been tried.

## Added on 29 December 2026
- Single-key shortcuts repeat buttons on the screen, never act while typing, and can be turned off in Settings (WCAG 2.1.4).
- Sound is off until turned on, with separate volumes for effects and wind. Every sound repeats something written on the screen.
- The slider under each amount is for the pointer only and hidden from assistive technology; the number field beside it does the same.
- The map of the ideas is a picture for sighted use. The list under it gives every idea and its evidence in words.
- The intro plays by itself for 45 s, so it has Pause and Skip buttons (WCAG 2.2.2), captions that say everything the picture does, and no flashes. With reduced motion it is stills with a Next button. The access settings come before it.
- Turning the view has buttons; dragging is never needed.
- Still not tested: any screen reader, and read aloud with a real voice.
