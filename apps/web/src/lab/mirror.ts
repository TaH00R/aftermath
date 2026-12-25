// The second half of the A/B split. It is a copy of the live screen's DOM, kept up to date and styled by
// the other design. A copy, not a second running app: it shows exactly what the learner sees, including
// what they have typed and not yet sent, and it can never act on the game.
//
// shortcut: a <canvas> is copied as a still frame, so a WebGL scene without a preserved drawing buffer
// can come out blank. Upgrade to a per-frame copy when the 3D scene is wired into the screens.

const MARK = "~b";
/** Attributes that hold ids. Both the id and every reference to it are renamed, so the copy never shares an id with the page. */
const ID_REFS = ["for", "form", "list", "headers", "aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "aria-activedescendant", "aria-errormessage", "aria-details"];
const URL_REFS = ["fill", "stroke", "clip-path", "mask", "filter", "marker-start", "marker-mid", "marker-end"];

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const FIELDS = "input, select, textarea";

/** The position of a node under a root, as child indexes, so the same node can be found in a copy. */
function pathTo(root: Element, node: Element): number[] | null {
  const path: number[] = [];
  for (let at: Element = node; at !== root; ) {
    const parent = at.parentElement;
    if (!parent) return null;
    path.unshift(Array.prototype.indexOf.call(parent.children, at));
    at = parent;
  }
  return path;
}

function copyOf(live: HTMLElement): HTMLElement {
  const copy = live.cloneNode(true) as HTMLElement;

  // What was typed or chosen lives in properties, which cloneNode does not carry.
  const from = live.querySelectorAll<Field>(FIELDS);
  const to = copy.querySelectorAll<Field>(FIELDS);

  for (const el of copy.querySelectorAll("*")) {
    if (el.id) el.id += MARK;
    for (const name of ID_REFS) {
      const value = el.getAttribute(name);
      if (value) el.setAttribute(name, value.split(/\s+/).map((id) => id + MARK).join(" "));
    }
    for (const name of URL_REFS) {
      const value = el.getAttribute(name);
      if (value?.includes("url(#")) el.setAttribute(name, value.replace(/url\(#([^)]+)\)/g, `url(#$1${MARK})`));
    }
    for (const name of ["href", "xlink:href"]) {
      const value = el.getAttribute(name);
      if (value?.startsWith("#")) el.setAttribute(name, value + MARK);
    }
    // A copied radio button with the same name would join the live group and could uncheck the learner's choice.
    if (el instanceof HTMLInputElement && el.name) el.name += MARK;
    el.removeAttribute("autofocus");
  }

  from.forEach((el, i) => {
    const twin = to[i];
    if (!twin) return;
    if (el instanceof HTMLSelectElement) (twin as HTMLSelectElement).selectedIndex = el.selectedIndex;
    else if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) (twin as HTMLInputElement).checked = el.checked;
    else twin.value = el.value;
  });

  // Show where the keyboard is on the copy too, or focus would vanish when it is on the B side.
  const active = document.activeElement;
  const path = active && active !== live && live.contains(active) ? pathTo(live, active) : null;
  let twin: Element | undefined = path ? copy : undefined;
  for (const i of path ?? []) twin = twin?.children[i];
  twin?.setAttribute("data-lab-focus", "");

  return copy;
}

function copyCanvases(live: HTMLElement, target: HTMLElement): void {
  const to = target.querySelectorAll("canvas");
  live.querySelectorAll("canvas").forEach((el, i) => {
    const twin = to[i];
    if (!twin || el.width === 0 || el.height === 0) return;
    twin.width = el.width;
    twin.height = el.height;
    try {
      twin.getContext("2d")?.drawImage(el, 0, 0);
    } catch {
      /* a canvas that cannot be read is left empty */
    }
  });
}

/** Keep `target` a copy of `live` until the returned function is called. At most one copy per frame. */
export function mirror(live: HTMLElement, target: HTMLElement): () => void {
  let frame = 0;
  const sync = (): void => {
    frame = 0;
    target.replaceChildren(...copyOf(live).childNodes);
    copyCanvases(live, target);
  };
  const schedule = (): void => {
    frame ||= requestAnimationFrame(sync);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(live, { subtree: true, childList: true, attributes: true, characterData: true });
  // Typing, choosing and moving focus change no attribute, so they are listened for.
  const events = ["input", "change", "focusin", "focusout"] as const;
  for (const name of events) live.addEventListener(name, schedule);
  sync();
  return () => {
    observer.disconnect();
    for (const name of events) live.removeEventListener(name, schedule);
    if (frame) cancelAnimationFrame(frame);
    target.replaceChildren();
  };
}
