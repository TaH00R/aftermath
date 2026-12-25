/*
 * map-engine.js: a folded cloth map. From Fabric Kit (https://fabrickit.org),
 * MIT License, Copyright (c) 2026 Aditya Sur. See ./LICENSE.
 *
 * Changed for Aftermath (sites/04-field-map). The original prints San Francisco.
 * The city in Aftermath is fictional, so this copy prints a made-up survey sheet:
 *  - San Francisco's outline, hills, parks, lake, bridges, places and notes are removed.
 *    The coast, river, reservoir, hills, terraces and quarters below are invented.
 *  - The sheet's size comes from FoldMap.size(width). The drawing scales with it.
 *  - The relief is printed in three inks (relief, water, crop) in place of one.
 *  - The open sea is ruled with short strokes, so land and water read apart.
 *  - A place is a real button with a build-state mark. Choosing one calls onChoose.
 *  - Labels name the water and the terraces (options.labels).
 *  - The pin reports where it lands (onPlace) and opens a place with Enter or Space.
 *  - The card has no live role (the page keeps one live region) and offers a button.
 *  - There is no scale bar and no distance: the sheet is not to scale.
 *  - The dashed line runs in straight legs from place to place.
 *  - Opening moves focus only when the packet button had it.
 *  - Reduced motion (./reduce) skips the fold, the hop and the grab.
 *  - Without WebGL the flat map is marked open, so its pin and card work.
 *
 *   const map = new FoldMap(el, { places, trail, onChoose: id => … });
 *   map.open(); map.close();          // unfold / fold back up
 *   map.goTo("fields", { choose: true });
 */
import { ClothDrop } from "./cloth-drop";
import { Dither } from "./dither";
import { reduce } from "./reduce";

// text that goes into HTML (the title and places can come from data)
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export class FoldMap {
  // The sheet in px. The drawing below is authored on a 600 × 400 sheet and scaled by S.
  static W = 600;
  static H = 400;
  static S = 1;

  /** Set the sheet's width before a map is built (3:2, whole px). */
  static size(width) {
    const W = Math.max(280, Math.round(width)), H = Math.round((W * 2) / 3);
    Object.assign(FoldMap, { W, H, S: W / 600, maskData: null });
  }

  // ---- The city. All of it is invented: it is nowhere on Earth. ----
  // Land: the whole sheet but the sea in the south-west corner.
  static LAND = [
    [-10, -10, 610, -10, 610, 410, 246, 410, 242, 392, 230, 380, 234, 364, 216, 352, 198, 356, 186, 342, 166, 336,
      158, 318, 140, 312, 124, 296, 100, 292, 84, 276, 60, 274, 40, 262, 20, 264, -10, 254],
  ];
  // The river's centre line, from the reservoir down to the sea.
  static RIVER = [438, 70, 416, 84, 392, 98, 370, 124, 356, 156, 340, 184, 312, 204, 286, 228, 262, 256, 234, 280, 206, 300, 180, 322, 164, 338];
  static LAKES = [[474, 68, 36, 17]];      // the reservoir: [x, y, rx, ry]
  // the hills, as soft bumps: [x, y, radius, height]
  static HILLS = [
    [112, 86, 46, 0.38], [168, 56, 34, 0.18], [60, 140, 34, 0.14], [36, 214, 34, 0.16],
    [560, 40, 56, 0.4], [440, 20, 44, 0.24], [590, 110, 36, 0.26], [584, 200, 44, 0.14],
    [566, 384, 64, 0.34], [400, 396, 44, 0.14], [250, 140, 42, 0.12], [310, 56, 34, 0.14],
  ];
  // The three terraces below the reservoir, widths in the ratio of their water needs (2 : 3 : 5): [x0, y0, x1, y1]
  static PLOTS = [[440, 108, 488, 130], [440, 136, 512, 158], [440, 164, 560, 186]];
  // ruined quarters, printed as a loose grid of blocks: [x0, y0, x1, y1]
  static BLOCKS = [[138, 222, 226, 252], [256, 158, 322, 192], [424, 280, 552, 350]];
  // the channel from the reservoir, with an offtake to each terrace: [x, y, …] per stroke
  static CHANNEL = [[452, 82, 434, 98, 434, 175], [434, 119, 440, 119], [434, 147, 440, 147], [434, 175, 440, 175]];
  static PIN = { drag: { w: 34, z: 0.78 }, glide: { w: 17, z: 0.85 }, lift: 12, g: 1900,
                 squash: { w: 23, z: 0.28 }, lean: { w: 17, z: 0.42 } };

  /**
   * @param {HTMLElement} root
   * @param {{ places: { id: string, name: string, kind: string, state: string, x: number, y: number, note: string, short?: string, side?: string }[],
   *   labels?: { text: string, x: number, y: number, tone?: string }[],
   *   trail?: string[], title?: string, kind?: string, label?: string, note?: string, openLabel?: string,
   *   keyTitle?: string, key?: { mark: string, label: string }[], startOpen?: boolean,
   *   onChange?: (open: boolean) => void, onPlace?: (id: string) => void, onChoose?: (id: string) => void }} options
   *   places and labels are given on the 600 × 400 sheet. state is "built", "in-progress" or "planned".
   *   labels name what is printed besides the places (water, the terraces). They are for the eye:
   *   the page says the same in text.
   */
  constructor(root, { places, labels = [], trail = [], title = "Map", kind = "", label, note = "", openLabel = "Open the sheet",
                      keyTitle = "Key", key = [], startOpen = false, onChange, onPlace, onChoose }) {
    const S = FoldMap.S;
    this.root = root;
    this.places = places.map(p => ({ ...p, x: p.x * S, y: p.y * S }));
    this.labels = labels.map(l => ({ ...l, x: l.x * S, y: l.y * S }));
    this.trail = trail.map(id => this.places.find(p => p.id === id)).filter(Boolean);
    Object.assign(this, { title, kind, label: label ?? title, note, openLabel, keyTitle, key, startOpen, onChange, onPlace, onChoose });
    this.reduce = reduce;
    this.#build();
    this.#pinInit();
    this.#cardInit();

    const { W, H } = FoldMap;
    this.veil = new ClothDrop({ root, body: this.body, inner: this.inner, stage: this.stage, canvas: this.stage.firstChild,
                                tuck: 0, mesh: ClothDrop.foldMesh(W, H), shade: "smooth", pad: 260 });
    this.veil.onFoldShape = b => this.#shape(b);
    this.veil.onUnfolded = () => { this.root.setAttribute("data-open", ""); this.#focusPin(); };
    this.veil.onFolded = () => { this.root.setAttribute("data-folded", ""); this.#packetAt(this.box); };

    this.packet.addEventListener("click", () => this.open());
    this.#grabbing();
    this.packet.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && !this.reduce.matches) this.veil.peek(true); });
    this.packet.addEventListener("pointerleave", () => this.veil.peek(false));
    this.ready = this.#start();
  }

  get isOpen() { return this.wantOpen === true; }

  /** The map's inks, from its CSS (--map-* and the theme's text). */
  #pal() {
    const cs = getComputedStyle(this.root), v = n => cs.getPropertyValue(n).trim();
    const rgb = (v("--map-ink-rgb") || "232 232 232").split(/\s+/).join(",");
    return {
      ink: v("--map-ink") || "#e8e8e8", inkRgb: rgb, relief: v("--map-relief") || v("--map-ink") || "#e6e6e6",
      water: v("--map-water") || v("--map-ink") || "#e6e6e6", crop: v("--map-crop") || v("--map-ink") || "#e6e6e6",
      back: v("--map-back") || "#272727", cover: v("--map-cover") || "#2e2e2e", coverInk: v("--map-cover-ink") || "#d8d8d8",
      threadA: v("--map-thread-a") || "rgba(255,255,255,0.022)", threadB: v("--map-thread-b") || "rgba(0,0,0,0.05)",
      text: v("--fabric-text") || "#e0e0e0", mid: v("--fabric-text-mid") || "rgba(224,224,224,0.6)", dim: v("--fabric-text-dim") || "rgba(224,224,224,0.38)",
      head: v("--map-font-head") || "system-ui, sans-serif", body: v("--map-font-body") || "system-ui, sans-serif",
    };
  }

  async #start() {
    const P = this.#pal();
    await Promise.all([document.fonts.load(`500 16px ${P.head}`), document.fonts.load(`400 12px ${P.body}`)]).catch(() => {});
    await this.terrain.decode?.().catch(() => {});
    if (this.destroyed) return;                              // (taken down while it was getting ready)
    if (this.veil.gl) this.veil.setBack(this.#back());
    if (!this.veil.gl || this.startOpen) {                   // no WebGL, or asked to start open: just the map
      this.root.setAttribute("data-ready", "");
      this.root.setAttribute("data-open", "");
      this.#shape([0, 0, FoldMap.W, FoldMap.H]);
      this.wantOpen = true;
      return;
    }
    await this.veil.folded();
    if (this.destroyed) return;
    this.root.setAttribute("data-folded", "");
    this.root.setAttribute("data-ready", "");
    this.#packetAt(this.box);
  }

  /**
   * Stop everything it has running (the pin, the cloth's frames and timers)
   * and let its two WebGL contexts go. The component calls it on unmount.
   */
  destroy() {
    this.destroyed = true;
    this.#pinStop();
    for (const c of [this.veil, this.card]) {
      c.token++;                                             // anything it was getting ready for: dropped
      cancelAnimationFrame(c.raf); cancelAnimationFrame(c.craf); cancelAnimationFrame(c.uraf);
      clearTimeout(c.fadeT); clearTimeout(c.preT);
      c.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
    // (the element may get a new map: leave none of this one's state on it)
    for (const a of ["data-ready", "data-open", "data-folded", "data-held", "data-dragging", "data-cloth", "data-visible"]) this.root.removeAttribute(a);
  }

  /** Unfold it. */
  async open() {
    await this.ready;
    if (this.destroyed || this.wantOpen) return;   // (taken down while it was getting ready)
    this.wantOpen = true;
    // The packet is about to go. If it had the focus, the map holds it while it unfolds, then the pin takes it.
    this.toPin = document.activeElement === this.packet;
    if (this.toPin) { this.root.tabIndex = -1; this.root.focus({ preventScroll: true }); }
    this.root.removeAttribute("data-folded");
    this.onChange?.(true);
    if (this.reduce.matches || !this.veil.gl) {
      this.veil.cut(); this.#shape([0, 0, FoldMap.W, FoldMap.H]); this.root.setAttribute("data-open", "");
      this.#focusPin();
      return;
    }
    this.veil.unfold();
  }

  #focusPin() {
    if (!this.toPin) return;
    this.toPin = false;
    this.drop.focus({ preventScroll: true });
  }

  /** Fold it back up. */
  async close() {
    await this.ready;
    if (this.destroyed || !this.wantOpen || !this.veil.gl) return;   // (without WebGL there is no packet to fold into)
    this.wantOpen = false;
    const hadFocus = this.root.contains(document.activeElement);
    this.root.removeAttribute("data-open");
    this.onChange?.(false);
    this.card.unpop();
    this.#pinStop();
    if (this.reduce.matches) { await this.veil.folded(); this.root.setAttribute("data-folded", ""); this.#packetAt(this.box); }
    else this.veil.fold();
    if (hadFocus) this.packet.focus({ preventScroll: true });
  }

  /**
   * Move the pin to a place. With choose, onChoose is called once it has landed
   * (at once when the sheet is folded or motion is reduced).
   */
  goTo(id, { choose = false } = {}) {
    const p = this.places.find(q => q.id === id);
    if (!p) return;
    this.choosing = choose ? p : null;
    const P = this.pin;
    if (!this.root.hasAttribute("data-open") || (P.at === p && !P.raf)) {
      if (P.at !== p) this.#pinSet(p);
      this.#arrive(p, true);
      return;
    }
    this.#hop(p);
  }

  /**
   * Once open, the map is cloth to grab and pull: press anywhere on it (not
   * the pin or a place) and that point of the sheet follows your hand, lifting
   * as you pull; on release it relaxes and lies flat. Mouse and pen only: a
   * finger on the map scrolls the page.
   */
  #grabbing() {
    this.root.addEventListener("pointerdown", async e => {
      if (e.button !== 0 || e.pointerType === "touch" || this.reduce.matches || !this.root.hasAttribute("data-open")) return;
      if (e.target.closest(".fmap__drop, .fmap__place, .fmap-card, .fmap__packet")) return;
      e.preventDefault();
      const id = e.pointerId, at = ev => { const r = this.root.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
      let last = at(e), up = false;
      const move = ev => { if (ev.pointerId === id) { last = at(ev); this.veil.drag(...last); } };
      const end = ev => {
        if (ev.pointerId !== id) return;
        up = true;
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", end, true);
        removeEventListener("pointercancel", end, true);
        this.root.removeAttribute("data-held");
        this.veil.release();
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", end, true);
      addEventListener("pointercancel", end, true);
      this.root.setAttribute("data-held", "");
      this.card.unpop();
      const ok = await this.veil.grab(...last);
      if (!ok) { this.root.removeAttribute("data-held"); return; }
      this.veil.drag(...last);
      if (up) this.veil.release();                   // let go while it was getting ready
    });
  }

  // ---------------------------------------------------------------- the sheet's footprint

  /** Where the sheet lies on the table right now (the folded packet is what you click). */
  #shape(b) { this.box = b; }

  #packetAt(b) {
    if (!b) return;
    Object.assign(this.packet.style, {
      left: b[0] + "px", top: b[1] + "px", width: b[2] - b[0] + "px", height: b[3] - b[1] + "px",
    });
  }

  // ---------------------------------------------------------------- markup

  #build() {
    const { W, H, S } = FoldMap, r = this.root, el = (tag, cls, html = "") => {
      const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e;
    };
    r.setAttribute("role", "region");
    r.setAttribute("aria-label", this.label);
    r.style.width = W + "px"; r.style.height = H + "px";
    r.toggleAttribute("data-small", W < 480);
    const P = this.#pal();
    this.body = el("div", "fmap__body");
    this.inner = el("div", "fmap__inner");
    this.terrain = el("img", "fmap__terrain"); this.terrain.alt = "";
    this.terrain.src = FoldMap.relief(W, H, P);
    const stroke = pts => "M" + pts.map((v, i) => (v * S).toFixed(1) + (i % 2 ? (i < pts.length - 1 ? " L" : "") : " ")).join("");
    const channel = FoldMap.CHANNEL.map(stroke).join(" ");
    const trail = `<svg class="fmap__trail" viewBox="0 0 ${W} ${H}" aria-hidden="true">` +
      `<path class="channel-halo" d="${channel}"/><path class="channel" d="${channel}"/>` +
      `<path class="halo" d="${FoldMap.#trail(this.trail)}"/><path class="line" d="${FoldMap.#trail(this.trail)}"/></svg>`;
    this.inner.append(this.terrain);
    this.inner.insertAdjacentHTML("beforeend", trail +
      `<div class="fmap__title" aria-hidden="true"><span class="fmap__name">${esc(this.title)}</span><span class="fmap__kind">${esc(this.kind)}</span></div>` +
      `<div class="fmap__north" aria-hidden="true"><svg viewBox="0 0 12 18"><path d="M6 1 L10.5 16 L6 12.5 L1.5 16 Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M6 1 L6 12.5 L1.5 16 Z" fill="currentColor"/></svg>N</div>`);
    for (const l of this.labels) {
      const t = el("span", "fmap__label", esc(l.text));
      t.setAttribute("aria-hidden", "true");
      if (l.tone) t.dataset.tone = l.tone;
      t.style.left = l.x + "px"; t.style.top = l.y + "px";
      this.inner.append(t);
    }
    // Places: real buttons for a pointer. They stay out of the Tab order: the pin's arrow keys
    // and the page's own list of places do the same job for a keyboard.
    for (const p of this.places) {
      const b = el("button", "fmap__place", `<i class="fmap__mark"></i><span>${esc(p.short ?? p.name)}</span>`);
      b.type = "button"; b.tabIndex = -1;
      b.setAttribute("aria-label", `${p.name}, ${p.kind}`);
      b.dataset.state = p.state;
      b.dataset.place = p.id;
      b.style.left = p.x + "px"; b.style.top = p.y + "px";
      if (p.side) b.dataset.side = p.side;
      b.addEventListener("click", () => this.goTo(p.id, { choose: true }));
      this.inner.append(b);
    }
    this.body.append(this.inner);
    this.stage = el("div", "cloth fmap__cloth", "<canvas></canvas>"); this.stage.setAttribute("aria-hidden", "true");
    this.packet = el("button", "fmap__packet"); this.packet.type = "button";
    this.packet.setAttribute("aria-label", `Unfold ${this.label}`);
    r.append(this.body, this.stage, this.packet);
  }

  /** The survey line: straight legs from place to place, in order (the original drew a smooth walk). */
  static #trail(ps) {
    return ps.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  }

  // ---------------------------------------------------------------- the city (dither)

  /** The weave's two thread colours (the theme's: set from the map's CSS before it's drawn). */
  static threads = ["rgba(255,255,255,0.022)", "rgba(0,0,0,0.05)"];

  /**
   * The cloth's weave: very faint threads both ways, so it reads as fabric
   * up close and as a plain surface from a step back. (The live map has the
   * same weave in CSS, so the cloth and the live map match at the hand-off.)
   */
  static weave(g, W, H, x = 0, y = 0, w = W, h = H) {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = FoldMap.threads[0];
    for (let k = Math.ceil(y / 3) * 3; k < y + h; k += 3) g.fillRect(x, k, w, 1);
    g.fillStyle = FoldMap.threads[1];
    for (let k = Math.ceil(x / 3) * 3 + 1; k < x + w; k += 3) g.fillRect(k, y, 1, h);
    g.restore();
  }

  /** The land as a mask: the outline filled, with the reservoir and the river cut out of it, at 2× and softened. */
  static #mask() {
    if (FoldMap.maskData) return FoldMap.maskData;
    const { W, H, S } = FoldMap, cv = document.createElement("canvas");
    cv.width = W * 2; cv.height = H * 2;
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.scale(2 * S, 2 * S);
    g.filter = "blur(0.6px)";
    g.fillStyle = g.strokeStyle = "#fff"; g.lineJoin = g.lineCap = "round";
    for (const r of FoldMap.LAND) {
      g.beginPath();
      for (let k = 0; k < r.length; k += 2) { if (k) g.lineTo(r[k], r[k + 1]); else g.moveTo(r[k], r[k + 1]); }
      g.closePath(); g.fill();
    }
    g.globalCompositeOperation = "destination-out";
    for (const [x, y, rx, ry] of FoldMap.LAKES) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); }
    // the river: a band wide enough to print at any sheet size, widening to its mouth
    const R = FoldMap.RIVER, n = R.length / 2;
    for (let k = 0; k < n - 1; k++) {
      g.lineWidth = (4.4 + 3 * (k / (n - 2)) ** 2) / Math.min(1, S * 1.15);
      g.beginPath(); g.moveTo(R[k * 2], R[k * 2 + 1]); g.lineTo(R[k * 2 + 2], R[k * 2 + 3]); g.stroke();
    }
    const d = g.getImageData(0, 0, W * 2, H * 2).data, m = new Float32Array(W * 2 * H * 2);
    for (let k = 0; k < m.length; k++) m[k] = d[k * 4 + 3] / 255;
    return (FoldMap.maskData = m);
  }

  /** Height at (x, y) on the sheet: water below 0.3, land above it, with the hills. Deterministic. */
  static elevation(x, y) {
    const { W, H, S } = FoldMap, m = FoldMap.#mask(), MW = W * 2, MH = H * 2;
    const fx = Math.max(0, Math.min(MW - 1.001, x * 2 - 0.5)), fy = Math.max(0, Math.min(MH - 1.001, y * 2 - 0.5));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * MW + i;
    const land = m[k] * (1 - u) * (1 - v) + m[k + 1] * u * (1 - v) + m[k + MW] * (1 - u) * v + m[k + MW + 1] * u * v;
    if (land < 0.5) return 0.2 + land * 0.18;                     // water (and the shallow edge)
    let e = 0.302 + (land - 0.5) * 0.02;
    for (const [cx, cy, r, h] of FoldMap.HILLS) { const dx = (x / S - cx) / r, dy = (y / S - cy) / r; e += h * Math.exp(-(dx * dx + dy * dy)); }
    return e;
  }

  /** Is (x, y), on the 600 × 400 sheet, off the land's outline? (The open sea: not the river, not the reservoir.) */
  static #atSea(x, y) {
    const r = FoldMap.LAND[0];
    let onLand = false;
    for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2) {
      const xi = r[k], yi = r[k + 1], xj = r[j], yj = r[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) onLand = !onLand;
    }
    return !onLand;
  }

  /** Which box of a list holds (x, y) on the 600 × 400 sheet, or -1. */
  static #boxAt(list, x, y) { return list.findIndex(([a, b, c, d]) => x >= a && x < c && y >= b && y < d); }

  /**
   * The city as a light 1-bit dither in three inks: the water's edge and the
   * reservoir (water), land stippled by height and light with contours and the
   * ruined quarters (relief), and the three terraces (crop).
   */
  static relief(W, H, ink) {
    const dpr = Math.max(1, Math.min(2, devicePixelRatio || 1)), cell = 2, T = 0.3, S = FoldMap.S;
    const cv = document.createElement("canvas");
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    const BAYER = Dither.T4;
    const E = FoldMap.elevation, nx = Math.ceil(W / cell), ny = Math.ceil(H / cell);
    const grid = new Float32Array((nx + 1) * (ny + 1));
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) grid[j * (nx + 1) + i] = E((i + 0.5) * cell, (j + 0.5) * cell);
    const at = (i, j) => grid[Math.min(ny, Math.max(0, j)) * (nx + 1) + Math.min(nx, Math.max(0, i))];
    // bands: below the water line, water; above it, contours.
    // A line is drawn where a cell's band differs from a neighbour's: one cell wide, everywhere.
    const band = e => e < T ? -1 - Math.floor((T - e) / 0.045) : Math.floor((e - T) / 0.06);
    const edge = (i, j) => { const b = band(at(i, j)); return b !== band(at(i + 1, j)) || b !== band(at(i, j + 1)); };
    const dots = { relief: [], water: [], crop: [] };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const e = at(i, j), x = i * cell, y = j * cell, b = band(e), bx = x / S, by = y / S;
      let f, on = "relief";
      if (e < T) {
        // water: its edge, a few ripples on the reservoir, and the open sea ruled with short strokes
        const shore = band(at(i + 1, j)) >= 0 || band(at(i, j + 1)) >= 0 || band(at(i - 1, j)) >= 0 || band(at(i, j - 1)) >= 0;
        const lake = FoldMap.LAKES.some(([cx, cy, rx, ry]) => ((bx - cx) / rx) ** 2 + ((by - cy) / ry) ** 2 < 1);
        const rule = lake ? j % 4 === 0 && (i + j) % 6 < 3 : j % 5 === 0 && (i + (j / 5) * 4) % 11 < 6 && FoldMap.#atSea(bx, by);
        f = shore ? 1 : rule ? (lake ? 0.9 : 0.6) : 0;
        on = "water";
      } else {
        // land: a light stipple, a little denser up high and on the shaded side
        const gx = at(i + 1, j) - at(i - 1, j), gy = at(i, j + 1) - at(i, j - 1);
        const shade = Math.max(-0.06, Math.min(0.08, (-gx * 0.75 - gy) * 3)); // light from the north-west
        f = 0.02 + 0.2 * ((e - T) / 0.4) + shade;             // flat ground stays plain; the hills stipple
        if (b > 0 && edge(i, j)) f = Math.max(f, 0.5);         // contours
        const q = FoldMap.#boxAt(FoldMap.BLOCKS, bx, by);
        if (q >= 0) {                                          // a ruined quarter: blocks with streets between
          const [x0, y0] = FoldMap.BLOCKS[q], u = Math.floor((bx - x0) / (cell / S)) % 6, v = Math.floor((by - y0) / (cell / S)) % 5;
          f = u < 4 && v < 3 ? (u === 0 || u === 3 || v === 0 || v === 2 ? 0.9 : 0.12) : 0;
        }
        const t = FoldMap.#boxAt(FoldMap.PLOTS, bx, by);
        if (t >= 0) {                                          // a terrace: an edge all round, and crop rows inside
          const [x0, y0, x1, y1] = FoldMap.PLOTS[t], c = cell / S;
          f = bx - x0 < c || x1 - bx <= c || by - y0 < c || y1 - by <= c ? 1 : j % 2 === 0 && i % 2 === 0 ? 0.9 : 0;
          on = "crop";
        }
      }
      if (f > BAYER[(j % 4) * 4 + (i % 4)]) dots[on].push(x, y);
    }
    for (const k of ["relief", "water", "crop"]) {
      g.fillStyle = ink[k];
      const d = dots[k];
      for (let n = 0; n < d.length; n += 2) g.fillRect(d[n] + 0.3, d[n + 1] + 0.3, cell - 0.6, cell - 0.6);
    }
    return cv.toDataURL();
  }

  /** A key mark on a canvas, centred on (x, y): a place's state, the survey line, water or a terrace. */
  static #mark(g, mark, x, y, P) {
    g.fillStyle = g.strokeStyle = P.ink; g.lineWidth = 1.5;
    if (mark === "built") { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
    else if (mark === "in-progress") { g.beginPath(); g.moveTo(x, y - 4.5); g.lineTo(x + 4.5, y); g.lineTo(x, y + 4.5); g.lineTo(x - 4.5, y); g.closePath(); g.fill(); }
    else if (mark === "planned") { g.beginPath(); g.arc(x, y, 3, 0, 7); g.stroke(); }
    else if (mark === "line") { g.fillStyle = `rgba(${P.inkRgb},0.9)`; for (let k = 0; k < 3; k++) g.fillRect(x - 7 + k * 6, y - 0.8, 3.5, 1.6); }
    else if (mark === "water") { g.strokeStyle = P.water; g.beginPath(); g.moveTo(x - 7, y + 2); g.bezierCurveTo(x - 2, y - 5, x + 2, y + 5, x + 7, y - 2); g.stroke(); }
    else if (mark === "crop") { g.fillStyle = P.crop; for (let v = -4; v <= 4; v += 4) for (let u = -6; u <= 6; u += 4) g.fillRect(u + x - 0.8, v + y - 0.8, 1.6, 1.6); }
  }

  /**
   * The sheet's back, printed like a real folded map's: the cover, a key and a
   * note, each on the panel that shows while it unfolds. A panel's back is
   * seen after it has turned over, so each one is drawn the way it will be
   * seen: the thirds turn side to side (mirrored), the cover end over end
   * (upside down). It is a picture: everything on it is also on the page as text.
   */
  #back() {
    const { W, H } = FoldMap, F = ClothDrop.FOLD, dpr = Math.max(1, devicePixelRatio || 1);
    const cv = document.createElement("canvas");
    cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr);
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    const P = this.#pal();
    FoldMap.threads = [P.threadA, P.threadB];
    g.beginPath(); g.roundRect(0, 0, W, H, 10); g.clip();
    g.fillStyle = P.back; g.fillRect(0, 0, W, H);
    FoldMap.weave(g, W, H);
    const BAYER = Dither.T4;
    const head = px => `500 ${px}px ${P.head}`, body = px => `400 ${px}px ${P.body}`;
    // a third, seen after turning side to side: drawn mirrored about its middle
    const mirrored = (x0, x1, draw) => { g.save(); g.translate(x0 + x1, 0); g.scale(-1, 1); draw(x0, x1 - x0); g.restore(); };
    // (the half fold runs across y H/2 … H/2 + wy, and the top wy shows on the folded packet: nothing printed there)
    const top = F.wy + 24, stop = H / 2 - 10;
    g.textBaseline = "alphabetic";

    // ---- the right third's back (shows first, once the half is open): the key
    mirrored((2 * W) / 3 + F.wr, W, x => {
      const L = x + 20;
      let y = top;
      g.fillStyle = P.text; g.font = head(13); g.fillText(this.keyTitle, L, y);
      for (const row of this.key) {
        y += 18;
        if (y > stop) break;
        FoldMap.#mark(g, row.mark, L + 8, y - 4, P);
        g.fillStyle = P.mid; g.font = body(11.5); g.fillText(row.label, L + 26, y);
      }
    });

    // ---- the left third's back (shows next): the note
    mirrored(0, W / 3 - F.wl, (x, w) => {
      const L = x + 20;
      let y = top, line = "";
      g.fillStyle = P.mid; g.font = body(11.5);
      const flush = () => { if (line && y <= stop) g.fillText(line, L, y); y += 17; line = ""; };
      for (const word of this.note.split(" ")) {
        if (line && g.measureText(line + " " + word).width > w - 40) flush();
        line = line ? line + " " + word : word;
      }
      flush();
    });

    // ---- the cover: the bottom-middle panel's back, seen end over end (upside down)
    const x0 = W / 3, y0 = H / 2 + F.wy, cw = W / 3, ch = H - y0;
    g.save();
    g.translate(0, y0 + H); g.scale(1, -1);
    g.fillStyle = P.cover; g.fillRect(x0, y0, cw, ch);
    FoldMap.weave(g, W, H, x0, y0, cw, ch);
    const s = Math.min(0.17, (ch - 62) / H), ex = x0 + (cw - W * s) / 2, ey = y0 + 14, cell = 1.5;
    g.fillStyle = P.coverInk;
    if (s > 0.06) for (let j = 0; j * cell < H * s; j++) for (let i = 0; i * cell < W * s; i++) {
      const e = FoldMap.elevation((i * cell + 0.75) / s, (j * cell + 0.75) / s);
      const f = e < 0.3 ? 0 : e < 0.315 ? 0.9 : 0.2 + (e - 0.3) * 1.2;
      if (f > BAYER[(j % 4) * 4 + (i % 4)]) g.fillRect(ex + i * cell + 0.2, ey + j * cell + 0.2, cell - 0.4, cell - 0.4);
    }
    g.fillStyle = P.text; g.font = head(16);
    g.fillText(this.title, x0 + 16, y0 + ch - 34);
    g.fillStyle = P.mid; g.font = body(11);
    g.fillText(this.kind, x0 + 16, y0 + ch - 17);
    g.restore();
    return cv;
  }

  // ---------------------------------------------------------------- the pin (goo)

  #pinInit() {
    const home = this.places[0];
    this.pin = { x: home.x, y: home.y, vx: 0, vy: 0, tx: home.x, ty: home.y, lift: 0, vl: 0, s: 0, vs: 0,
                 lean: 0, vlean: 0, held: false, at: home, raf: 0 };
    this.pinEl = document.createElement("div");
    this.pinEl.className = "fmap__pin";
    this.pinEl.innerHTML =
      `<span class="fmap__pin-shadow"></span>` +
      `<button class="fmap__drop" type="button">` +
      `<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 31.2C12 31.2 2 19.6 2 12A10 10 0 0 1 22 12C22 19.6 12 31.2 12 31.2Z" style="fill: var(--map-ink)"/>` +
      `<circle cx="12" cy="12" r="3.6" style="fill: var(--map-bg)"/></svg></button>`;
    this.inner.append(this.pinEl);
    this.drop = this.pinEl.querySelector(".fmap__drop");
    this.pinShadow = this.pinEl.querySelector(".fmap__pin-shadow");
    this.pinTick = this.#pinFrame.bind(this);
    this.#pinLabel();
    this.#pinDraw();

    this.drop.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !this.root.hasAttribute("data-open")) return;
      e.preventDefault();
      this.drop.focus({ preventScroll: true, focusVisible: false });
      const P = this.pin, id = e.pointerId, o = this.root.getBoundingClientRect();
      const gx = e.clientX - o.left - P.x, gy = e.clientY - o.top - P.y;   // where on the pin it was grabbed
      P.held = true; P.landed = 0;
      this.choosing = null;
      this.root.setAttribute("data-dragging", "");
      this.card.unpop();
      const move = ev => {
        if (ev.pointerId !== id) return;
        const r = this.root.getBoundingClientRect();
        P.tx = Math.min(FoldMap.W - 14, Math.max(14, ev.clientX - r.left - gx));
        P.ty = Math.min(FoldMap.H - 8, Math.max(36, ev.clientY - r.top - gy));
        this.#pinGo();
      };
      const up = ev => {
        if (ev.pointerId !== id) return;
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", up, true);
        removeEventListener("pointercancel", up, true);
        this.root.removeAttribute("data-dragging");
        this.#pinLand();
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", up, true);
      addEventListener("pointercancel", up, true);
      this.#pinGo();
    });
    this.drop.addEventListener("keydown", e => {
      if (!this.root.hasAttribute("data-open")) return;
      const i = this.places.indexOf(this.pin.at);
      this.choosing = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); this.#hop(this.places[(Math.max(0, i) + 1) % this.places.length]); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); this.#hop(this.places[(i - 1 + this.places.length) % this.places.length]); }
      else if (e.key === "Escape" && this.cardRoot.hasAttribute("data-visible")) { e.stopPropagation(); this.card.unpop(); }
    });
    // Enter / Space on the pin (a pointer press lands it instead): open the place it is on
    this.drop.addEventListener("click", e => { if (e.detail === 0 && this.pin.at) this.goTo(this.pin.at.id, { choose: true }); });
  }

  /** Let go: it hops onto a place if one is close, else drops where it is. */
  #pinLand() {
    const P = this.pin;
    P.held = false;
    let best = null, bd = 34;
    for (const p of this.places) { const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < bd) { bd = d; best = p; } }
    P.at = best;
    if (best) { P.tx = best.x; P.ty = best.y; P.vl = Math.max(P.vl, 150); }   // a little hop over to it
    else { P.tx = P.x; P.ty = P.y; }
    this.#pinLabel();
    this.#pinGo();
  }

  /** Put the pin on a place, no motion. */
  #pinSet(p) {
    this.#pinStop();
    Object.assign(this.pin, { x: p.x, y: p.y, tx: p.x, ty: p.y, vx: 0, vy: 0, lift: 0, vl: 0, s: 0, vs: 0, lean: 0, vlean: 0, landed: 0, at: p });
    this.#pinLabel();
    this.#pinDraw();
    this.veil.prerender();
  }

  #hop(p) {
    const P = this.pin;
    this.card.unpop();
    if (this.reduce.matches) { this.#pinSet(p); this.#arrive(p); return; }
    P.at = p; P.tx = p.x; P.ty = p.y;
    P.vl = Math.max(P.vl, 260 + Math.min(160, Math.hypot(p.x - P.x, p.y - P.y) * 0.9));
    this.#pinLabel();
    this.#pinGo();
  }

  /** The pin is on a place: open it if that was asked for, else say where it is and show its card. */
  #arrive(p, quiet = false) {
    if (this.choosing === p) { this.choosing = null; this.card.unpop(); this.onChoose?.(p.id); return; }
    if (quiet) return;
    this.onPlace?.(p.id);
    this.#showCard(p);
  }

  #pinLabel() {
    const at = this.pin.at ? `on ${this.pin.at.name}` : "between places";
    this.drop.setAttribute("aria-label", `Pin, ${at}. Arrow keys move it between places. Enter opens a place.`);
  }

  #pinGo() { if (!this.pin.raf) { this.pin.last = performance.now(); this.pin.raf = requestAnimationFrame(this.pinTick); } }
  #pinStop() { cancelAnimationFrame(this.pin.raf); this.pin.raf = 0; }

  #pinFrame(now) {
    const P = this.pin, C = FoldMap.PIN;
    const dt = Math.min(1 / 30, Math.max(0, (now - P.last) / 1000));
    P.last = now;
    const sub = Math.max(1, Math.ceil(dt * 480)), h = dt / sub;
    const sp = P.held ? C.drag : C.glide;
    for (let k = 0; k < sub; k++) {
      // where it is: chases its target, a touch behind (it's a drop, not a cursor)
      P.vx += (-(sp.w * sp.w) * (P.x - P.tx) - 2 * sp.z * sp.w * P.vx) * h;
      P.vy += (-(sp.w * sp.w) * (P.y - P.ty) - 2 * sp.z * sp.w * P.vy) * h;
      P.x += P.vx * h; P.y += P.vy * h;
      // how high: lifted while held; let go, it falls, and lands
      if (P.held) {
        P.vl += (-(26 * 26) * (P.lift - C.lift) - 2 * 0.8 * 26 * P.vl) * h;
        P.lift += P.vl * h;
      } else if (P.lift > 0 || P.vl > 0) {
        P.vl -= C.g * h;
        P.lift += P.vl * h;
        if (P.lift <= 0) {
          P.vs += Math.min(6, -P.vl * 0.012);               // the landing squashes it
          P.lift = 0; P.vl = 0;
          P.landed = now;                                   // its card comes out as it lands, not after the wobble
        }
      }
      // the squash and the lean wobble back on their own springs
      P.vs += (-(C.squash.w * C.squash.w) * P.s - 2 * C.squash.z * C.squash.w * P.vs) * h;
      P.s += P.vs * h;
      const leanTo = Math.max(-22, Math.min(22, P.vx * 0.014));
      P.vlean += (-(C.lean.w * C.lean.w) * (P.lean - leanTo) - 2 * C.lean.z * C.lean.w * P.vlean) * h;
      P.lean += P.vlean * h;
    }
    const speed = Math.hypot(P.vx, P.vy);
    const rest = !P.held && P.lift === 0 && Math.abs(P.s) < 0.002 && Math.abs(P.vs) < 0.03 && speed < 1.5 &&
      Math.abs(P.lean) < 0.05 && Math.abs(P.vlean) < 0.2 && Math.hypot(P.x - P.tx, P.y - P.ty) < 0.15;
    if (P.landed && !P.held && now - P.landed > 110 && Math.hypot(P.x - P.tx, P.y - P.ty) < 1.5) {
      P.landed = 0;
      if (P.at) this.#arrive(P.at);
    }
    if (rest) {
      P.x = P.tx; P.y = P.ty; P.vx = P.vy = P.s = P.vs = P.lean = P.vlean = 0;
      P.raf = 0;
      this.#pinDraw();
      this.veil.prerender();                                // the cloth's picture of the map, with the pin where it is now
      if (P.landed && P.at) { P.landed = 0; this.#arrive(P.at); }
      return;
    }
    this.#pinDraw();
    P.raf = requestAnimationFrame(this.pinTick);
  }

  #pinDraw() {
    const P = this.pin, speed = Math.hypot(P.vx, P.vy);
    const st = Math.min(0.3, speed / 2600), dir = Math.atan2(P.vy, P.vx);
    const sq = Math.max(-0.35, Math.min(0.35, P.s));
    this.pinEl.style.transform = `translate(${P.x.toFixed(2)}px, ${P.y.toFixed(2)}px)`;
    const moving = st > 0.0005 || Math.abs(sq) > 0.0005 || Math.abs(P.lean) > 0.01 || P.lift > 0.01;
    this.drop.style.transform = moving
      ? `translateY(${(-P.lift).toFixed(2)}px) rotate(${P.lean.toFixed(2)}deg) rotate(${dir.toFixed(3)}rad) ` +
        `scale(${(1 + st).toFixed(4)}, ${(1 / (1 + st)).toFixed(4)}) rotate(${(-dir).toFixed(3)}rad) ` +
        `scale(${(1 + sq * 0.8).toFixed(4)}, ${(1 - sq).toFixed(4)})`
      : "";
    const k = Math.min(1, P.lift / 24);
    this.pinShadow.style.transform = k ? `scale(${(1 - 0.35 * k).toFixed(3)})` : "";
    this.pinShadow.style.opacity = k ? (1 - 0.6 * k).toFixed(3) : "";
  }

  // ---------------------------------------------------------------- a place's card (fabric)

  #cardInit() {
    const r = this.cardRoot = document.createElement("div");
    r.className = "fmap-card";
    r.innerHTML = `<div class="cloth" aria-hidden="true"><canvas></canvas></div>` +
      `<div class="fmap-card__body"><div class="fmap-card__inner"></div></div>`;
    this.root.append(r);
    this.cardBody = r.querySelector(".fmap-card__body");
    this.cardInner = r.querySelector(".fmap-card__inner");
    this.card = new ClothDrop({ root: r, body: this.cardBody, inner: this.cardInner, stage: r.querySelector(".cloth"),
                                canvas: r.querySelector("canvas"), tuck: 0 });
    this.card.popAmount = 0.8;
    // (the card goes as the place opens: the pin takes the focus first, so there is somewhere for it to come back to)
    r.addEventListener("click", e => {
      if (!e.target.closest(".fmap-card__open") || !this.pin.at) return;
      this.drop.focus({ preventScroll: true });
      this.goTo(this.pin.at.id, { choose: true });
    });
    r.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); this.card.unpop(); this.drop.focus({ preventScroll: true }); } });
  }

  #showCard(p) {
    if (!this.root.hasAttribute("data-open")) return;
    this.cardInner.innerHTML = `<div class="fmap-card__name">${esc(p.name)}</div><div class="fmap-card__meta">${esc(p.kind)}</div>` +
      `<p class="fmap-card__note">${esc(p.note)}</p><button class="fmap-card__open" type="button">${esc(this.openLabel)}</button>`;
    const w = Math.min(232, FoldMap.W - 20), h = this.cardBody.offsetHeight || 96;
    const left = Math.min(FoldMap.W - w - 10, Math.max(10, p.x - w / 2));
    let top = p.y - 32 - 12 - h;                            // above the pin's head
    if (top < 10) top = p.y + 14;                           // no room: below it
    this.cardRoot.style.left = left + "px";
    this.cardRoot.style.top = top + "px";
    this.card.pop();
  }
}
