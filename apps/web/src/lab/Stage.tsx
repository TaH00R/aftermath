// What the game is drawn on: the design wrapper, the tuning layer under it, and, while two designs are
// being compared, a copy of the same screen in the second design with a seam between them.
//
//   .stage
//     .app[data-design=A]              the design's tokens; also data-restored and --recovery (0 to 1),
//                                      how much of the city is back, for a design that changes with it
//       .app__body                     density, corners and accent hue applied to those tokens
//         <App />
//     .app.app--mirror[data-design=B]  inert copy of the screen, clipped to the right of the seam
//     .stage__seam
//   <DesignLab />                      the bar, outside every design so it always looks the same
import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { DESIGNS, designIndex } from "../designs/index.js";
import { cityRecovery } from "../game/session.js";
import { useGame } from "../game/store.js";
import { DesignLab } from "./DesignLab.js";
import "./lab.css";
import { mirror } from "./mirror.js";
import { useLab } from "./store.js";

/** Is this colour nearer white than black? Used to tell the browser which scrollbars and form controls to draw. */
function isLight(color: string): boolean {
  const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

export function Stage({ children }: { children: ReactNode }) {
  const lab = useLab();
  const live = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const tune = { "--tune-density": lab.density / 100, "--tune-round": lab.round / 100, "--tune-hue": lab.hue } as CSSProperties;
  const hued = lab.hue !== 0 || undefined;
  // Read only so that a change of contrast draws this component again and the effect below re-reads the ground.
  useGame((g) => g.session.prefs.highContrast);
  const session = useGame((g) => g.session);
  const city = cityRecovery(session);
  const world = { "data-restored": city.restored, style: { "--recovery": city.share.toFixed(3) } as CSSProperties };

  useEffect(() => {
    if (lab.compare && live.current && copy.current) return mirror(live.current, copy.current);
  }, [lab.compare]);

  // The page behind the app takes the app's ground, so an overscroll or a short screen never shows a second colour.
  // Runs after the app's own effects, so a contrast setting made in the same render is already on the root.
  useEffect(() => {
    if (!live.current) return;
    const ground = getComputedStyle(live.current).backgroundColor;
    const root = document.documentElement;
    root.style.setProperty("--page-ground", ground);
    root.dataset.scheme = isLight(ground) ? "light" : "dark";
  });

  const drag = (event: PointerEvent<HTMLDivElement>): void => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    lab.set({ split: Math.round(Math.min(100, Math.max(0, (event.clientX / document.documentElement.clientWidth) * 100))) });
  };

  return (
    <>
      <div className="stage" data-compare={lab.compare || undefined} style={{ "--split": `${lab.split}%` } as CSSProperties}>
        <div className="app" data-design={lab.a} {...world}>
          <div className="app__body" ref={live} style={tune} data-hue={hued}>
            {children}
          </div>
        </div>
        {lab.compare && (
          <>
            <div className="app app--mirror" data-design={lab.b} {...world} inert aria-hidden="true">
              <div className="app__body" ref={copy} style={tune} data-hue={hued} />
            </div>
            <div className="stage__seam">
              <span className="stage__side" data-side="a" aria-hidden="true">
                <b>A</b> {DESIGNS[designIndex(lab.a)]?.name}
              </span>
              <span className="stage__side" data-side="b" aria-hidden="true">
                <b>B</b> {DESIGNS[designIndex(lab.b)]?.name}
              </span>
              {/* Pointer only: the Split slider in the bar does the same from the keyboard. */}
              <div className="stage__grip" aria-hidden="true" onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag} />
            </div>
          </>
        )}
      </div>
      {lab.bar !== "off" && <DesignLab />}
    </>
  );
}
