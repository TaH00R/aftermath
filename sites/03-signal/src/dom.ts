// Small DOM helpers. Everything the instruments show is built as real elements and text nodes,
// so engine strings are never parsed as markup.

type Attr = string | number | boolean | null | undefined;
type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, Attr> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    el.setAttribute(name, value === true ? "" : String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  return el;
}

export function need<T extends Element>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`missing element: ${selector}`);
  return el;
}

/** 1668 becomes "1,668", the way the copy writes quantities. */
export const fmt = (n: number): string => n.toLocaleString("en-GB");
export const pct = (share: number): string => `${Math.round(share * 100)}%`;

/** A symbol that never stands alone: it is hidden from assistive technology and always followed by a word. */
export const mark = (symbol: string): HTMLElement => h("span", { class: "mark", "aria-hidden": "true" }, symbol);

/**
 * A quantity set in signs: dense signs for the share that is there, faint ones for the rest.
 * Decoration only. The number it shows is always written next to it.
 */
export function meter(share: number, cells = 10): HTMLElement {
  const on = Math.max(0, Math.min(cells, Math.round(share * cells)));
  return h("span", { class: "meter", "aria-hidden": "true" }, h("span", { class: "meter__on" }, "#".repeat(on)), "·".repeat(cells - on));
}
