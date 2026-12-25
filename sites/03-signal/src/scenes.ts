// Figures for the chapters that have no instrument. Each is drawn from the same record the page
// prints: the district list in index.html and STATUS from the shared kit.
import { STATE_LABEL, STATUS } from "@aftermath/showcase";
import { cityForm, towerForm, twinsForm } from "./figure/forms.js";
import type { Scene } from "./figure/window.js";

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
const are = (names: string[]): string => `${list.format(names)} ${names.length === 1 ? "is" : "are"}`;

/** Where each district stands as the figure first faces the reader, in the order the page lists them. */
const PLOTS = ["three terraces at the front", "a hall and a stack on the right", "a long, low hall on the left", "a tall tower at the back"];

/** The city: four districts on one slab, bright where something is built and faint where nothing is yet. */
export function cityScene(): Scene {
  const districts = [...document.querySelectorAll<HTMLElement>("[data-district]")].map((el) => ({
    name: el.querySelector("dt")?.textContent?.trim() ?? "",
    built: el.dataset.built === "true",
    state: (el.querySelector(".state")?.textContent ?? "").replace(/\s+/g, " ").replace(/^[^A-Za-z]+/, "").trim(),
  }));
  const built = districts.filter((d) => d.built).map((d) => d.name);
  const open = districts.filter((d) => !d.built).map((d) => d.name);
  const flag = (i: number): boolean => districts[i]?.built ?? false;
  return {
    form: cityForm([flag(0), flag(1), flag(2), flag(3)]),
    reading: {
      title: "The city in signs",
      brief:
        `${districts.length} districts stand on one slab.` +
        (built.length ? ` ${are(built)} set in bright, dense signs, because an engine runs there today.` : "") +
        (open.length ? ` ${are(open)} set in faint signs, because nothing there is built yet.` : ""),
      lines: districts.map((d, i) => `${d.name}, ${PLOTS[i] ?? "a plot"}: ${d.built ? "bright" : "faint"}. ${d.state}`),
    },
  };
}

/** The same block twice: once whole, once as lines. */
export function waysScene(): Scene {
  return {
    form: twinsForm(),
    reading: {
      title: "One block, twice",
      brief:
        "Two blocks of the same size stand on one base. The left one is whole: the 3D scene. The right one is cut into four lines of unequal length: structured text. " +
        "Both are set in signs of middle density, because both are in progress.",
      lines: ["Left block, whole: the 3D scene. In progress.", "Right block, in four lines: structured text. In progress.", "The base under both: the engine. Both send it the same commands."],
    },
  };
}

const TIER = { built: "bright", "in-progress": "half bright", planned: "faint" } as const;

/** What is built, as a tower: one tier for each line of STATUS, first line at the bottom. */
export function builtScene(): Scene {
  const count = (state: keyof typeof TIER): number => STATUS.filter((s) => s.state === state).length;
  return {
    form: towerForm(STATUS.map((s) => s.state)),
    reading: {
      title: "A tower of tiers",
      brief:
        `${STATUS.length} tiers, one for each line of the status list. The first line is at the bottom, and each tier is narrower than the one under it. ` +
        `Bright tiers: ${count("built")}. Half bright: ${count("in-progress")}. Faint: ${count("planned")}.`,
      lines: STATUS.map((s, i) => `Tier ${i + 1}, ${TIER[s.state]}: ${s.label}. ${STATE_LABEL[s.state]}.`),
    },
  };
}
