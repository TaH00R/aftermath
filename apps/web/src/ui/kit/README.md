# Interface kit

The components every screen is built from. Import them from `ui/kit/index.js`.

## Rules

- A component reads role tokens (`--k-*`) and nothing else. Raw values live in `styles/tokens.css`. A test checks this.
- Accessibility modes in `styles/modes.css` (high contrast, larger text, reduced motion) outrank every design.
- Status is never shown by colour alone. Each status has a symbol and a word.
- Every control is built to work by keyboard, with a visible focus ring.

## Parts

- Actions: `Button`, `IconButton`, `LinkButton`, `Toolbar`, `KeyHint`.
- Fields: `NumberField`, `RangeField`, `SelectField`, `Stepper`, `TextField`.
- Choices: `CheckField`, `ChoiceList`, `Switch`.
- Layout: `Panel`, `Section`, `Heading`, `Disclosure`, `TopBar`, `SkipLink`, `VisuallyHidden`.
- Feedback: `Callout`, `StatusTag`, `EmptyState`, `ErrorState`, `announce` with `Announcer`.
- Instruments: `Meter`, `TargetMeter`, `ProbabilityBar`, `Readout`.
- Others: `DataTable`, `Tabs`, `Dialog`, `Steps`, `Timeline`, `Icon`.

The demo page `?kit` shows the parts.

## Contrast

Computed from the token values by `contrast.test.ts`. The test fails when this table and the code differ. To print it again, run `PRINT_CONTRAST=1 pnpm vitest run src/ui/kit/contrast.test.ts` in `apps/web`. "Held to" gives the minimum ratio for the default and the high-contrast mode.

<!-- contrast:start -->
| Pairing | Kind | Default | High contrast | Held to | Where |
| --- | --- | --- | --- | --- | --- |
| `text` on `surface-well` | text | 15.78:1 | 21.00:1 | 4.5 / 7 | Body text, labels, typed text, readings, button labels. |
| `text` on `surface-ground` | text | 14.95:1 | 21.00:1 | 4.5 / 7 | Body text, labels, typed text, readings, button labels. |
| `text` on `surface-plate` | text | 12.95:1 | 19.14:1 | 4.5 / 7 | Body text, labels, typed text, readings, button labels. |
| `text` on `surface-raised` | text | 10.99:1 | 18.12:1 | 4.5 / 7 | Body text, labels, typed text, readings, button labels. |
| `text` on `surface-hover` | text | 8.74:1 | 13.32:1 | 4.5 / 7 | Body text, labels, typed text, readings, button labels. |
| `text-muted` on `surface-well` | text | 10.60:1 | 14.67:1 | 4.5 / 7 | Hints, descriptions, units, the numbers at the ends of a scale. |
| `text-muted` on `surface-ground` | text | 10.03:1 | 14.67:1 | 4.5 / 7 | Hints, descriptions, units, the numbers at the ends of a scale. |
| `text-muted` on `surface-plate` | text | 8.70:1 | 13.38:1 | 4.5 / 7 | Hints, descriptions, units, the numbers at the ends of a scale. |
| `text-muted` on `surface-raised` | text | 7.37:1 | 12.66:1 | 4.5 / 7 | Hints, descriptions, units, the numbers at the ends of a scale. |
| `link` on `surface-ground` | text | 8.46:1 | 13.04:1 | 4.5 / 7 | A link in running text. |
| `link` on `surface-plate` | text | 7.33:1 | 11.88:1 | 4.5 / 7 | A link in running text. |
| `danger-text` on `surface-ground` | text | 7.12:1 | 11.25:1 | 4.5 / 7 | A field's problem in words; the label of a danger button. |
| `danger-text` on `surface-plate` | text | 6.17:1 | 10.25:1 | 4.5 / 7 | A field's problem in words; the label of a danger button. |
| `danger-text` on `surface-raised` | text | 5.24:1 | 9.71:1 | 4.5 / 7 | A field's problem in words; the label of a danger button. |
| `status-warning` on `surface-ground` | text | 8.22:1 | 12.79:1 | 4.5 / 7 | The word Caution on a callout. |
| `status-warning` on `surface-plate` | text | 7.13:1 | 11.65:1 | 4.5 / 7 | The word Caution on a callout. |
| `model-text` on `surface-ground` | text | 8.46:1 | 13.04:1 | 4.5 / 7 | The words Model note on a callout. |
| `model-text` on `surface-plate` | text | 7.33:1 | 11.88:1 | 4.5 / 7 | The words Model note on a callout. |
| `status-ok` on `surface-ground` | text | 11.12:1 | 15.07:1 | 4.5 / 7 | The words Met exactly on a target meter. |
| `status-ok` on `surface-plate` | text | 9.64:1 | 13.73:1 | 4.5 / 7 | The words Met exactly on a target meter. |
| `accent-ink` on `accent` | text | 11.12:1 | 15.07:1 | 4.5 / 7 | The label of a primary button; the number in the current step; the check, dot or slide in a chosen mark. |
| `accent-ink` on `accent-hover` | text | 13.00:1 | 21.00:1 | 4.5 / 7 | The label of a primary button; the number in the current step; the check, dot or slide in a chosen mark. |
| `danger-ink` on `danger` | text | 4.71:1 | 11.25:1 | 4.5 / 7 | The label of a danger button under the pointer. |
| `text-disabled` on `surface-ground` | text | 4.78:1 | 11.62:1 | not held | The label of a control that is not in service. Not held: A control that is not in service is outside the contrast rule; its dashed edge says so as well. |
| `text-disabled` on `surface-plate` | text | 4.14:1 | 10.60:1 | not held | The label of a control that is not in service. Not held: A control that is not in service is outside the contrast rule; its dashed edge says so as well. |
| `edge` on `surface-well` | part | 6.17:1 | 21.00:1 | 3 / 4.5 | The edge of a field, a button, a mark or a track; the ticks of a scale; the slide of a switch that is off. |
| `edge` on `surface-ground` | part | 5.84:1 | 21.00:1 | 3 / 4.5 | The edge of a field, a button, a mark or a track; the ticks of a scale; the slide of a switch that is off. |
| `edge` on `surface-plate` | part | 5.06:1 | 19.14:1 | 3 / 4.5 | The edge of a field, a button, a mark or a track; the ticks of a scale; the slide of a switch that is off. |
| `edge` on `surface-raised` | part | 4.29:1 | 18.12:1 | 3 / 4.5 | The edge of a field, a button, a mark or a track; the ticks of a scale; the slide of a switch that is off. |
| `accent` on `surface-ground` | part | 11.12:1 | 15.07:1 | 3 / 4.5 | A chosen mark, the frame of a chosen row, the bar under the open tab, a primary button. |
| `accent` on `surface-plate` | part | 9.64:1 | 13.73:1 | 3 / 4.5 | A chosen mark, the frame of a chosen row, the bar under the open tab, a primary button. |
| `accent` on `surface-raised` | part | 8.18:1 | 13.00:1 | 3 / 4.5 | A chosen mark, the frame of a chosen row, the bar under the open tab, a primary button. |
| `danger` on `surface-ground` | part | 4.71:1 | 11.25:1 | 3 / 4.5 | The edge of a danger button. |
| `danger` on `surface-plate` | part | 4.08:1 | 10.25:1 | 3 / 4.5 | The edge of a danger button. |
| `danger` on `surface-raised` | part | 3.46:1 | 9.71:1 | 3 / 4.5 | The edge of a danger button. |
| `danger-text` on `surface-well` | part | 7.52:1 | 11.25:1 | 3 / 4.5 | The doubled edge of a field with a problem. |
| `fill` on `surface-well` | part | 4.18:1 | 11.62:1 | 3 / 4.5 | The filled part of a meter or a slider, against its track. |
| `fill-met` on `surface-well` | part | 11.75:1 | 15.07:1 | 3 / 4.5 | The filled part of a meter that meets its target. |
| `model` on `surface-well` | part | 6.76:1 | 13.04:1 | 3 / 4.5 | The filled part of a probability bar; the outline of a model note. |
| `model` on `surface-ground` | part | 6.40:1 | 13.04:1 | 3 / 4.5 | The filled part of a probability bar; the outline of a model note. |
| `model` on `surface-plate` | part | 5.55:1 | 11.88:1 | 3 / 4.5 | The filled part of a probability bar; the outline of a model note. |
| `status-ok` on `surface-ground` | part | 11.12:1 | 15.07:1 | 3 / 4.5 | The circle of an OK status; a finished step's tick. |
| `status-ok` on `surface-plate` | part | 9.64:1 | 13.73:1 | 3 / 4.5 | The circle of an OK status; a finished step's tick. |
| `status-ok` on `surface-raised` | part | 8.18:1 | 13.00:1 | 3 / 4.5 | The circle of an OK status; a finished step's tick. |
| `status-warning` on `surface-ground` | part | 8.22:1 | 12.79:1 | 3 / 4.5 | The diamond of a warning status; the outline of a caution. |
| `status-warning` on `surface-plate` | part | 7.13:1 | 11.65:1 | 3 / 4.5 | The diamond of a warning status; the outline of a caution. |
| `status-warning` on `surface-raised` | part | 6.04:1 | 11.04:1 | 3 / 4.5 | The diamond of a warning status; the outline of a caution. |
| `status-critical` on `surface-ground` | part | 7.12:1 | 11.25:1 | 3 / 4.5 | The triangle of a critical status; the outline of an error state. |
| `status-critical` on `surface-plate` | part | 6.17:1 | 10.25:1 | 3 / 4.5 | The triangle of a critical status; the outline of an error state. |
| `status-critical` on `surface-raised` | part | 5.24:1 | 9.71:1 | 3 / 4.5 | The triangle of a critical status; the outline of an error state. |
| `status-inactive` on `surface-ground` | part | 10.03:1 | 14.67:1 | 3 / 4.5 | The dashed circle of an inactive status. |
| `status-inactive` on `surface-plate` | part | 8.70:1 | 13.38:1 | 3 / 4.5 | The dashed circle of an inactive status. |
| `status-inactive` on `surface-raised` | part | 7.37:1 | 12.66:1 | 3 / 4.5 | The dashed circle of an inactive status. |
| `focus` on `surface-well` | part | 11.22:1 | 12.31:1 | 3 / 4.5 | The focus ring against what is around it. |
| `focus` on `surface-ground` | part | 10.63:1 | 12.31:1 | 3 / 4.5 | The focus ring against what is around it. |
| `focus` on `surface-plate` | part | 9.21:1 | 11.22:1 | 3 / 4.5 | The focus ring against what is around it. |
| `focus` on `surface-raised` | part | 7.81:1 | 10.63:1 | 3 / 4.5 | The focus ring against what is around it. |
| `focus` on `surface-hover` | part | 6.22:1 | 7.81:1 | 3 / 4.5 | The focus ring against what is around it. |
| `surface-ground` on `fill` | part | 3.96:1 | 11.62:1 | 3 / 4.5 | The hairline in the ground colour around the target marker and the slider's block, against a filled track. |
| `surface-ground` on `fill-met` | part | 11.12:1 | 15.07:1 | 3 / 4.5 | The hairline in the ground colour around the target marker and the slider's block, against a filled track. |
| `focus` on `accent` | part | 1.04:1 | 1.22:1 | not held | The focus ring around a primary button. Not held: A band of the ground colour separates the ring from the button, so it does not depend on this pairing. |
| `line` on `surface-ground` | part | 1.86:1 | 6.77:1 | not held | A rule between rows, sections and panels. Not held: A rule only groups. Nothing is found or understood by it alone. |
| `line` on `surface-plate` | part | 1.62:1 | 6.17:1 | not held | A rule between rows, sections and panels. Not held: A rule only groups. Nothing is found or understood by it alone. |
<!-- contrast:end -->
