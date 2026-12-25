// How you want to work. Every option can be combined with every other, none is asked about,
// and none is ever treated as evidence about you. Used by the Access screen and by Settings.
import type { AccessibilityPrefs } from "@aftermath/contracts";
import { useGame } from "../game/store.js";
import { ChoiceList, SelectField, Switch } from "../ui/kit/index.js";
import "./entry.css";

export { applyPrefs } from "../ui/kit/index.js";

type SwitchKey = "highContrast" | "reducedMotion" | "enhancedFocus" | "patient" | "readAloud";

const GROUPS: readonly { legend: string; switches: readonly { key: SwitchKey; label: string; help: string }[]; type?: true }[] = [
  {
    legend: "Seeing",
    switches: [
      { key: "highContrast", label: "High contrast", help: "Stronger contrast between text, lines and background." },
      { key: "enhancedFocus", label: "Stronger focus outline", help: "A larger, brighter outline on whatever the keyboard is on." },
    ],
    type: true,
  },
  {
    legend: "Pace and motion",
    switches: [
      { key: "reducedMotion", label: "Reduce motion", help: "No camera drift and no animated changes. Things appear in their new state at once." },
      { key: "patient", label: "Patient mode", help: "Larger buttons and fields, and nothing moves on by itself." },
    ],
  },
  {
    legend: "Listening",
    switches: [{ key: "readAloud", label: "Read aloud buttons", help: "Adds a button that reads the briefing and the explanation aloud, where the browser can speak." }],
  },
];

const SCALES = [
  { value: "1", label: "100%" },
  { value: "1.25", label: "125%" },
  { value: "1.5", label: "150%" },
  { value: "2", label: "200%" },
] as const;

export function PrefsForm() {
  const prefs = useGame((g) => g.session.prefs);
  const setPrefs = useGame((g) => g.setPrefs);
  return (
    <form className="prefs" onSubmit={(e) => e.preventDefault()}>
      <ChoiceList
        className="prefs__view"
        legend="View"
        hint="Both views show the same state and have the same controls, goals and results."
        value={prefs.renderer}
        onChange={(renderer) => setPrefs({ renderer })}
        options={[
          { value: "3d", label: "3D scene with the controls beside it", description: "The district is drawn in 3D, with every control and reading in the panels beside it." },
          { value: "structured", label: "Structured text only, no 3D scene", description: "The same controls and readings as text, lists and tables. Nothing is drawn." },
        ]}
      />
      {GROUPS.map((g) => (
        <fieldset className="prefs__group" key={g.legend}>
          <legend className="prefs__legend">{g.legend}</legend>
          <div className="prefs__switches">
            {g.switches.map((s) => (
              <Switch key={s.key} className="prefs__switch" label={s.label} description={s.help} checked={prefs[s.key]} onChange={(on) => setPrefs({ [s.key]: on })} />
            ))}
          </div>
          {g.type && (
            <div className="prefs__type">
              <SelectField
                label="Text size"
                options={SCALES}
                value={String(prefs.textScale) as (typeof SCALES)[number]["value"]}
                onChange={(v) => setPrefs({ textScale: Number(v) as AccessibilityPrefs["textScale"] })}
              />
              <SelectField
                label="Line spacing"
                options={[
                  { value: "normal", label: "Normal" },
                  { value: "relaxed", label: "Relaxed" },
                  { value: "loose", label: "Loose" },
                ]}
                value={prefs.lineSpacing}
                onChange={(lineSpacing) => setPrefs({ lineSpacing })}
              />
              <SelectField
                label="Typeface"
                options={[
                  { value: "default", label: "Standard" },
                  { value: "readable", label: "Atkinson Hyperlegible" },
                  { value: "mono", label: "Monospace" },
                ]}
                value={prefs.font}
                onChange={(font) => setPrefs({ font })}
              />
            </div>
          )}
        </fieldset>
      ))}
    </form>
  );
}
