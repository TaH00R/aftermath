// How you want to work. Every option can be combined with every other, none is asked about,
// and none is ever treated as evidence about you.
import type { AccessibilityPrefs } from "@aftermath/contracts";
import { useGame } from "../game/store.js";

/** Put the chosen settings on the root element, where the stylesheet reads them. */
export function applyPrefs(p: AccessibilityPrefs): void {
  const d = document.documentElement.dataset;
  d.contrast = p.highContrast ? "high" : "normal";
  d.motion = p.reducedMotion ? "reduced" : "full";
  d.focus = p.enhancedFocus ? "enhanced" : "normal";
  d.patient = p.patient ? "on" : "off";
  d.textScale = String(p.textScale);
  d.lineSpacing = p.lineSpacing;
  d.font = p.font;
}

const SWITCHES: readonly { key: "highContrast" | "reducedMotion" | "enhancedFocus" | "patient" | "readAloud"; label: string; help: string }[] = [
  { key: "highContrast", label: "High contrast", help: "Stronger contrast between text, lines and background." },
  { key: "reducedMotion", label: "Reduce motion", help: "No camera drift and no animated changes. Things appear in their new state at once." },
  { key: "enhancedFocus", label: "Stronger focus outline", help: "A larger, brighter outline on whatever the keyboard is on." },
  { key: "patient", label: "Patient mode", help: "Larger buttons and fields, and nothing moves on by itself." },
  { key: "readAloud", label: "Read aloud buttons", help: "Adds a button that reads the briefing and the explanation aloud, where the browser can speak." },
];

export function PrefsForm() {
  const prefs = useGame((g) => g.session.prefs);
  const setPrefs = useGame((g) => g.setPrefs);
  return (
    <form className="prefs" onSubmit={(e) => e.preventDefault()}>
      <fieldset className="choices">
        <legend>View</legend>
        <label>
          <input type="radio" name="renderer" checked={prefs.renderer === "3d"} onChange={() => setPrefs({ renderer: "3d" })} />
          <span>3D scene with the controls beside it</span>
        </label>
        <label>
          <input type="radio" name="renderer" checked={prefs.renderer === "structured"} onChange={() => setPrefs({ renderer: "structured" })} />
          <span>Structured text only, no 3D scene</span>
        </label>
        <p className="note">Both views show the same state and have the same controls, goals and results.</p>
      </fieldset>
      {SWITCHES.map((s) => (
        <label className="check" key={s.key}>
          <input type="checkbox" checked={prefs[s.key]} onChange={(e) => setPrefs({ [s.key]: e.target.checked })} />
          <span>
            {s.label}
            <span className="note"> {s.help}</span>
          </span>
        </label>
      ))}
      <label className="inline">
        Text size
        <select value={prefs.textScale} onChange={(e) => setPrefs({ textScale: Number(e.target.value) as AccessibilityPrefs["textScale"] })}>
          <option value={1}>100%</option>
          <option value={1.25}>125%</option>
          <option value={1.5}>150%</option>
          <option value={2}>200%</option>
        </select>
      </label>
      <label className="inline">
        Line spacing
        <select value={prefs.lineSpacing} onChange={(e) => setPrefs({ lineSpacing: e.target.value as AccessibilityPrefs["lineSpacing"] })}>
          <option value="normal">Normal</option>
          <option value="relaxed">Relaxed</option>
          <option value="loose">Loose</option>
        </select>
      </label>
      <label className="inline">
        Typeface
        <select value={prefs.font} onChange={(e) => setPrefs({ font: e.target.value as AccessibilityPrefs["font"] })}>
          <option value="default">Standard</option>
          <option value="readable">Atkinson Hyperlegible</option>
          <option value="mono">Monospace</option>
        </select>
      </label>
    </form>
  );
}
