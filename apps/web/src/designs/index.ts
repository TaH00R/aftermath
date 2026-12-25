// The interface designs. A design is one stylesheet that re-declares the kit's role tokens, and where it
// wants lays the screens out differently, for everything inside an element with data-design="<id>".
// The markup, the words and the game are the same in every design. README.md in this folder has the rules.
import "./notebook.css";
import "./blueprint.css";
import "./overgrowth.css";
import "./terminal.css";
import "./signage.css";
import "./studio.css";

export interface Design {
  id: string;
  name: string;
  /** One line for the design lab: what the design is, not a sales pitch. */
  note: string;
}

/** In slider order. The first is the kit as it comes and has no stylesheet of its own. */
export const DESIGNS: readonly Design[] = [
  { id: "instrument", name: "Instrument", note: "The panel from the design spec: obsidian plates, recessed readings, an amber mark for the keyboard." },
  { id: "notebook", name: "Notebook", note: "A surveyor's book in daylight: ruled paper, ink, pencil annotations." },
  { id: "blueprint", name: "Blueprint", note: "The reconstruction as a drawing set: Prussian blue sheet, white line work, a title block." },
  { id: "overgrowth", name: "Overgrowth", note: "The city taken back by plants: soft shapes, and the page greens up as districts recover." },
  { id: "terminal", name: "Terminal", note: "Archive's own console: one typeface, phosphor amber on black, ruled with characters." },
  { id: "signage", name: "Signage", note: "Civic wayfinding: concrete grey, black bands, safety yellow, condensed capitals kept to sign size." },
  { id: "studio", name: "Studio", note: "A present-day product: white space, soft depth, round corners, one strong green." },
];

export const DEFAULT_DESIGN = "instrument";
export const isDesign = (id: unknown): id is string => typeof id === "string" && DESIGNS.some((d) => d.id === id);
export const designIndex = (id: string): number => Math.max(0, DESIGNS.findIndex((d) => d.id === id));
