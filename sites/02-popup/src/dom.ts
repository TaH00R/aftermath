// Small DOM helpers. Engine text always goes in as text, never as markup.
type Child = Node | string | null | false | undefined;
type Attrs = Record<string, string | number | boolean | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = String(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

const PATHS = {
  tick: '<path d="M3 8.6l3.2 3.2L13 4.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  cross: '<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  drop: '<path d="M8 1.4c2.6 3.2 4.3 5.5 4.3 7.7a4.3 4.3 0 0 1-8.6 0c0-2.2 1.7-4.5 4.3-7.7z" fill="currentColor"/>',
  heap: '<path d="M1.5 13a6.5 6.5 0 0 1 13 0z" fill="currentColor"/>',
  dot: '<circle cx="8" cy="8" r="4" fill="currentColor"/>',
  pause: '<path d="M5 3.5v9M11 3.5v9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  point: '<path d="M8 2.5l5 6H3z" fill="currentColor"/><path d="M8 8v5.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
} as const;

/** A drawn mark that goes beside a word, never instead of one. */
export function icon(name: keyof typeof PATHS): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("class", `icon icon-${name}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = PATHS[name];
  return svg;
}

let sayTimer = 0;
/** The page's one live region. A new message replaces the last one. */
export function say(message: string): void {
  const live = document.getElementById("live");
  if (!live) return;
  window.clearTimeout(sayTimer);
  live.textContent = "";
  sayTimer = window.setTimeout(() => (live.textContent = message), 60);
}

export const byId = <T extends HTMLElement>(id: string): T | null => document.getElementById(id) as T | null;
