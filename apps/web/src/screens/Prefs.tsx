// How you want to work. Every option can be combined with every other, none is asked about,
// and none is ever treated as evidence about you. Used by the Access screen and by Settings.
import type { AccessibilityPrefs } from "@aftermath/contracts";
import { useControls } from "../game/controls.js";
import { canSpeak } from "../game/speech.js";
import { useGame } from "../game/store.js";
import { useQuality } from "../three/quality.js";
import { ChoiceList, Disclosure, SelectField, Switch } from "../ui/kit/index.js";
import "./entry.css";

export { applyPrefs } from "../ui/kit/index.js";

type SwitchKey = "readAloud" | "highContrast" | "reducedMotion" | "enhancedFocus" | "patient";

/** Offered only where the browser can speak. */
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
    legend: "Listening",
    switches: [{ key: "readAloud", label: "Read aloud", help: "Adds a button at the top that reads the screen in your browser's own voice. It speaks only when you press it. Some browsers send the text to an online voice." }],
  },
  {
    legend: "Pace and motion",
    switches: [
      { key: "reducedMotion", label: "Reduce motion", help: "No camera drift and no animated changes. Things appear in their new state at once." },
      { key: "patient", label: "Patient mode", help: "Larger buttons and fields, and nothing moves on by itself." },
    ],
  },
];

const SCALES = [
  { value: "1", label: "100%" },
  { value: "1.25", label: "125%" },
  { value: "1.5", label: "150%" },
  { value: "2", label: "200%" },
] as const;

/** `first`: before the game starts, only the two choices that shape it stand open; the rest waits behind one row. */
export function PrefsForm({ first = false }: { first?: boolean }) {
  const support = useControls((c) => c.support);
  const setControls = useControls((c) => c.set);
  const prefs = useGame((g) => g.session.prefs);
  const setPrefs = useGame((g) => g.setPrefs);
  const quality = useQuality((q) => q.quality);
  const setQuality = useQuality((q) => q.set);
  const more = (
    <div className="prefs__more">
      {prefs.renderer === "3d" && (
        <SelectField
          label="3D detail"
          hint="Light leaves out shadows and smooth edges, for a slower device. It shows the same things."
          options={[
            { value: "full", label: "Full" },
            { value: "light", label: "Light" },
          ]}
          value={quality}
          onChange={setQuality}
        />
      )}
      {GROUPS.filter((g) => g.legend !== "Listening" || canSpeak()).map((g) => (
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
    </div>
  );
  return (
    <form className="prefs" onSubmit={(e) => e.preventDefault()}>
      <ChoiceList
        className="prefs__view"
        legend="View"
        hint="Both have the same controls, goals and results. You can switch at any time."
        value={prefs.renderer}
        onChange={(renderer) => setPrefs({ renderer })}
        options={[
          { value: "3d", label: "3D world", description: "Pick things in the city. Every control also works from the keyboard." },
          { value: "structured", label: "Notebook, no 3D", description: "The same game on one page, as text, lists and tables with a flat drawing." },
        ]}
      />
      <ChoiceList
        className="prefs__view"
        legend="How much help?"
        hint="The goals and the results are the same in all three."
        value={support}
        onChange={(value) => setControls({ support: value })}
        options={[
          { value: "guided", label: "Guide me", description: "A line on screen always says what to do next." },
          { value: "independent", label: "Hints when I ask", description: "No running advice. The Hint tool is there when you want it." },
          { value: "open", label: "Leave me to it", description: "Only the goals and the controls, and practice seasons with other numbers." },
        ]}
      />
      {first ? <Disclosure summary="More options: text size, contrast, motion, reading aloud">{more}</Disclosure> : more}
    </form>
  );
}
