// The window beside the text: it knows which chapter is being read, shows that chapter's figure,
// and keeps the same thing in words. The words are always in the page; the canvas is decoration.
import { h, need } from "../dom.js";
import type { createStage, Form, Stage } from "./stage.js";

/** The written equivalent of a figure. It carries the quantities the figure is drawn from. */
export interface Reading {
  title: string;
  /** What the figure shows now, in a sentence or two. */
  brief: string;
  /** One line per part of the figure. */
  lines: string[];
}

export interface Scene {
  form: Form;
  reading: Reading;
}

export interface FigureWindow {
  /** Set what a chapter's figure shows. The figure re-forms if that chapter is the one being read. */
  publish(chapter: string, scene: Scene): void;
  /** Hand over the engine once it has loaded. */
  attach(create: typeof createStage): void;
  setView(view: "scene" | "text"): void;
  hold(on: boolean): void;
}

export function createWindow(onUnavailable: () => void): FigureWindow {
  const root = document.documentElement;
  const host = need<HTMLElement>("[data-stage]");
  const turn = need<HTMLInputElement>("[data-turn]");
  const caption = need<HTMLElement>("[data-caption]");
  const legend = need<HTMLElement>("[data-legend]");
  const scenes = new Map<string, Scene>();
  let active = "top";
  let view: "scene" | "text" = "scene";
  let held = false;
  let create: typeof createStage | null = null;
  let stage: Stage | null = null;
  let staged: Form | null = null;

  const lines = (r: Reading): HTMLElement => h("ul", {}, ...r.lines.map((line) => h("li", {}, line)));

  /** No WebGL2, or a driver that refused the shader: the text view carries everything. */
  function gaveUp(err: unknown): void {
    console.warn("[signal] the figure could not be drawn:", err);
    create = null;
    stage = null;
    onUnavailable();
  }

  /** Bring the canvas in line with the chapter being read. Does nothing while the text view is on. */
  function sync(): void {
    const scene = scenes.get(active);
    if (!scene) return;
    // The caption and key under the canvas repeat the chapter's reading for people looking at the figure.
    caption.textContent = scene.reading.title;
    legend.replaceChildren(lines(scene.reading));
    if (view !== "scene" || scene.form === staged) return;
    try {
      if (stage) stage.show(scene.form);
      else if (create) {
        stage = create(host, scene.form, { held, onLost: onUnavailable });
        stage.turn(Number(turn.value));
      } else return;
      staged = scene.form;
    } catch (err) {
      gaveUp(err);
    }
  }

  // The chapter that crosses the middle of the viewport is the one being read.
  let settle = 0;
  const watcher = new IntersectionObserver(
    (entries) => {
      const entry = entries.find((e) => e.isIntersecting);
      const chapter = (entry?.target as HTMLElement | undefined)?.dataset.chapter;
      if (!chapter) return;
      window.clearTimeout(settle);
      // Wait until the reader settles, so a fast scroll does not re-form the figure five times.
      settle = window.setTimeout(() => {
        active = chapter;
        sync();
      }, 140);
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  document.querySelectorAll<HTMLElement>("[data-chapter]").forEach((section) => watcher.observe(section));

  // Turning: the slider is the control. Dragging across the figure moves the same slider.
  const applyTurn = (): void => stage?.turn(Number(turn.value));
  turn.addEventListener("input", applyTurn);
  let drag: { x: number; from: number } | null = null;
  host.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, from: Number(turn.value) };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    turn.value = String(Math.round(drag.from + (e.clientX - drag.x) * 0.35));
    applyTurn();
  });
  const release = (): void => void (drag = null);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  return {
    publish(chapter, scene) {
      scenes.set(chapter, scene);
      const target = document.querySelector<HTMLElement>(`.reading[data-reading="${chapter}"]`);
      // The opening has no second-level heading above it, so its reading takes that level itself.
      target?.replaceChildren(h(chapter === "top" ? "h2" : "h3", {}, `The figure, as text: ${scene.reading.title}`), h("p", {}, scene.reading.brief), lines(scene.reading));
      if (chapter === active) sync();
    },
    attach(make) {
      create = make;
      sync();
    },
    setView(next) {
      view = next;
      root.dataset.view = next;
      sync();
    },
    hold(on) {
      held = on;
      try {
        stage?.hold(on);
      } catch (err) {
        gaveUp(err);
      }
    },
  };
}
