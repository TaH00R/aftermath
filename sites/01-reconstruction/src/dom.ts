type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | undefined>;

/** Create an element. `false` and `undefined` attributes are skipped, `true` sets an empty attribute. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === undefined) continue;
    el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) el.append(child);
  return el;
}

/** Whole numbers the way the copy writes them: 1,000. */
export const n = (x: number): string => x.toLocaleString("en");

// 16 px symbols that sit beside a word, so no state is carried by colour alone. Always decorative: the word is the label.
const ICONS = {
  check: '<path d="M3 8.6l3.2 3.2L13 4.6" fill="none" stroke="currentColor" stroke-width="2"/>',
  cross: '<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2"/>',
  water: '<path d="M8 1.8c2.6 3.2 4.2 5.3 4.2 7.6a4.2 4.2 0 0 1-8.4 0c0-2.3 1.6-4.4 4.2-7.6z" fill="currentColor"/>',
  nutrients: '<circle cx="8" cy="4.4" r="2.3" fill="currentColor"/><circle cx="4.3" cy="11" r="2.3" fill="currentColor"/><circle cx="11.7" cy="11" r="2.3" fill="currentColor"/>',
  none: '<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/>',
} as const;
export type IconName = keyof typeof ICONS;

export const iconMarkup = (name: IconName): string =>
  `<svg class="icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;

export function icon(name: IconName): HTMLElement {
  const wrap = h("span", { class: "icon-wrap" });
  wrap.innerHTML = iconMarkup(name);
  return wrap;
}

/** The page's one live region. Each instrument says one short thing per action. */
export function announce(text: string): void {
  const region = document.querySelector("#announce");
  if (!region) return;
  region.textContent = "";
  // A fresh text node after a tick, so the same sentence twice in a row is still announced.
  setTimeout(() => (region.textContent = text), 50);
}
