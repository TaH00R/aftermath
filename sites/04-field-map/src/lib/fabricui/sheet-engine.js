// From Fabric Kit (https://fabrickit.org), MIT License, Copyright (c) 2026 Aditya Sur. See ./LICENSE.
// Changed for Aftermath:
//  - the content is not a form (the original saved and closed on Enter in any field);
//  - a trigger is optional: focus goes back to whatever had it when the sheet opened;
//  - onBackdrop can take a click on the backdrop before it closes the sheet;
//  - the picture the cloth is drawn from also shows which radios and options are chosen;
//  - the scrolling part starts at its top each time it opens;
//  - it is pulled up from below (the original came in from the right), so it can sit beside the map.
import { ClothDrop } from "./cloth-drop";

/**
 * Sheet: modal side panel. Focus moves into the sheet and stays there (Tab
 * wraps); Escape, the backdrop or ✕ close it; focus goes back to where it was.
 * Pulled up as cloth, pushed back down plainly.
 */
export class Sheet {
  /**
   * @param {HTMLElement} root  the .sheet
   * @param {{ trigger?: HTMLElement | null, backdrop: HTMLElement, onClose?: (reason: string) => void, onBackdrop?: (e: MouseEvent) => boolean | void }} options
   */
  constructor(root, { trigger = null, backdrop, onClose, onBackdrop }) {
    Object.assign(this, { root, trigger, backdrop, onClose, onBackdrop });
    this.inner = root.querySelector(".sheet__inner");
    this.veil = new ClothDrop({
      root,
      body: root.querySelector(".sheet__body"),
      inner: this.inner,
      stage: root.querySelector(".sheet__cloth"),
      canvas: root.querySelector(".sheet__cloth canvas"),
      tuck: 0,
    });

    trigger?.addEventListener("click", () => this.open());
    // (onBackdrop returns true when it has dealt with the click: the sheet stays open)
    backdrop.addEventListener("click", e => { if (this.onBackdrop?.(e) !== true) this.close("dismiss"); });
    // any [data-close] button, including ones that arrive later, closes it with its reason
    root.addEventListener("click", e => { const b = /** @type {HTMLElement} */ (e.target).closest("[data-close]"); if (b instanceof HTMLElement && root.contains(b)) this.close(b.dataset.close); });
    root.addEventListener("keydown", e => this.#onKey(e));
  }

  get isOpen() { return this.root.hasAttribute("data-open"); }

  open() {
    if (this.isOpen) return;
    const had = document.activeElement;
    this.returnTo = had instanceof HTMLElement && had !== document.body ? had : this.trigger;
    this.root.querySelector(".sheet__form")?.scrollTo(0, 0);
    this.#syncValues();
    this.root.setAttribute("data-open", "");
    this.backdrop.dataset.state = "open";
    this.inner.inert = false;
    // up from just below the window's edge: its height plus the 12px inset
    this.veil.slide(this.root.getBoundingClientRect().height + 12 + 4, "up");
    // focus the sheet itself: no field lights up mid-pull
    this.root.focus({ preventScroll: true });
  }

  close(reason = "dismiss") {
    if (!this.isOpen) return;
    this.root.removeAttribute("data-open");
    this.backdrop.dataset.state = "closed";
    this.inner.inert = true;
    this.veil.unslide();
    if (this.returnTo?.isConnected) this.returnTo.focus({ preventScroll: true });
    this.onClose?.(reason);
  }

  /* Typed values and choices live in properties, not the markup the cloth
     texture is drawn from: write them back so the cloth shows what the fields hold. */
  #syncValues() {
    this.inner.querySelectorAll("input").forEach(i => {
      if (i.type === "radio" || i.type === "checkbox") i.toggleAttribute("checked", i.checked);
      else if (i.type !== "password") i.setAttribute("value", i.value);
    });
    this.inner.querySelectorAll("option").forEach(o => o.toggleAttribute("selected", o.selected));
    this.inner.querySelectorAll("textarea").forEach(t => { t.textContent = t.value; });
  }

  #onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); this.close("dismiss"); return; }
    if (e.key !== "Tab") return;
    // everything that can take focus (links, selects, sliders and the like too), in order
    const f = [...this.root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]')]
      .filter(el => /** @type {HTMLElement} */ (el).offsetParent !== null && !el.closest("[inert]"));
    if (!f.length) { e.preventDefault(); return; }
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  }
}
