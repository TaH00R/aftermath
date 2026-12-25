// The link between the page and the scene. Native scrolling only: ScrollTrigger reads the scroll position,
// it never changes it. Reading down the page moves `chapter` and `recovery`; running a plan moves the fields.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { SiteBus, World } from "./contracts.js";
import { lerp } from "./math.js";
import { ambient, recoveryAt, shownFromResult, type Shown } from "./scene-model.js";

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

/** Starts the link and returns a function that removes it. `reduced` means no camera travel and no scrubbing. */
export function initMotion(world: World, bus: SiteBus, reduced: boolean): () => void {
  const state = world.state;
  const sections = [...document.querySelectorAll<HTMLElement>(".chapter")];
  const passages = [...document.querySelectorAll<HTMLElement>(".passage:not(.closing)")];
  const stacked = matchMedia("(max-width: 60rem)");
  /** One 0..1 value per passage between chapters. Their sum is the chapter position. */
  const travel = passages.map(() => ({ v: 0 }));
  let still = 0;
  let offsets: number[] = sections.map(() => 0);
  let run: gsap.core.Timeline | null = null;

  const show = (to: Shown): void => {
    state.fields.forEach((f, i) => Object.assign(f, to.fields[i]));
    state.reservoir = to.reservoir;
  };

  function apply(): void {
    const chapter = reduced ? still : travel.reduce((sum, t) => sum + t.v, 0);
    const i = Math.min(sections.length - 2, Math.floor(chapter));
    state.chapter = chapter;
    state.recovery = recoveryAt(chapter);
    state.ox = lerp(offsets[i] ?? 0, offsets[i + 1] ?? 0, chapter - i);
    if (!state.result) show(ambient(state.recovery));
    world.invalidate();
  }

  /** Where the subject should sit so it clears each chapter's reading column. Zero when the layout is stacked. */
  function measure(): void {
    const width = document.documentElement.clientWidth;
    offsets = sections.map((section) => {
      const column = section.querySelector(".column")?.getBoundingClientRect();
      if (!column || stacked.matches) return 0;
      const fade = width * 0.08; // about where the column's ground has faded by half
      return section.dataset.side === "left" ? (column.right + fade + width) / 2 / width - 0.5 : (column.left - fade) / 2 / width - 0.5;
    });
    apply();
  }

  /** Reduced motion: the view belongs to the last chapter whose top has passed the middle of the screen. */
  function settle(): void {
    let index = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top < innerHeight * 0.6) index = i;
    });
    if (index === still) return;
    still = index;
    apply();
  }

  const ctx = gsap.context(() => {
    if (reduced) ScrollTrigger.create({ start: 0, end: "max", onUpdate: settle });
    else
      passages.forEach((passage, i) => {
        gsap.to(travel[i]!, {
          v: 1,
          ease: "sine.inOut",
          onUpdate: apply,
          scrollTrigger: {
            trigger: passage,
            // Stacked, the scene shows only through the gaps, so the camera arrives while the gap is still open.
            start: () => (stacked.matches ? "top 88%" : "top 78%"),
            end: () => (stacked.matches ? "bottom 78%" : "bottom 46%"),
            scrub: 0.6,
          },
        });
      });
  });
  ScrollTrigger.addEventListener("refresh", measure);

  // Instruments grow when they show a result; positions further down the page move with them.
  let queued = 0;
  const resized = new ResizeObserver(() => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(() => ScrollTrigger.refresh());
  });
  resized.observe(document.querySelector("main") ?? document.body);

  const stopResult = bus.on("harvest-result", (result) => {
    const to = shownFromResult(result);
    run?.kill();
    if (reduced) {
      show(to);
      world.invalidate();
      return;
    }
    // The one orchestrated moment on the page: water down the channels, then the crops, then any runoff.
    run = gsap.timeline({ onUpdate: world.invalidate }).to(state, { reservoir: to.reservoir, duration: 1.4, ease: "power1.inOut" }, 0);
    state.fields.forEach((f, i) => {
      const t = to.fields[i]!;
      run!
        .to(f, { water: t.water, reach: 1, duration: 1.3, ease: "power1.inOut" }, 0)
        .to(f, { growth: t.growth, compost: t.compost, duration: 1.5, ease: "power2.out" }, 0.8)
        .to(f, { runoff: t.runoff, duration: 0.9, ease: "power1.out" }, 1.5);
    });
  });
  const stopReset = bus.on("harvest-reset", () => {
    run?.kill();
    apply();
  });

  if (reduced) settle();
  if (state.result) show(shownFromResult(state.result));
  measure();

  return () => {
    stopResult();
    stopReset();
    run?.kill();
    resized.disconnect();
    ScrollTrigger.removeEventListener("refresh", measure);
    ctx.revert();
  };
}
