// From Fabric Kit (https://fabrickit.org), MIT License, Copyright (c) 2026 Aditya Sur. See ../../lib/fabricui/LICENSE.
// Changed for Aftermath: no form and no Cancel / Save footer (it holds instruments, not a form to save);
// the trigger is optional; onBackdrop and resetKey are new (see the engine for the rest).
import * as React from "react";
import { mount } from "@/lib/fabricui/mount";
import { Sheet as Engine } from "@/lib/fabricui/sheet-engine";
import "./sheet.css";

const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

/** Why it closed: the data-close of the button that closed it, or "dismiss" (Escape, the backdrop, ✕). */
export type SheetCloseReason = "dismiss" | (string & {});

export type SheetProps = {
  /** A button that opens it (one element, rendered as it is). Leave out when `open` drives it. */
  trigger?: React.ReactElement;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** Buttons at the bottom. Mark a closing one with data-close="…". */
  footer?: React.ReactNode;
  /** Open (controlled). Leave out to let the trigger open it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Called when it closes, with the reason. */
  onClose?: (reason: SheetCloseReason) => void;
  /** A click on the backdrop. Return true to keep the sheet open. */
  onBackdrop?: (e: MouseEvent) => boolean | void;
  /** When this changes while the sheet is open, its content is new: focus and scroll go back to the top. */
  resetKey?: string;
  /** The ✕ button's name. */
  closeLabel?: string;
  className?: string;
};

/**
 * Sheet. A modal side panel at the left edge of the window. It's pulled up
 * from below like a length of fabric and pushed back down plainly. Focus
 * moves in and stays there (Tab wraps); Escape, the backdrop or ✕ close it;
 * focus goes back to where it was.
 */
export function Sheet({ trigger, title, description, children, footer, open, onOpenChange, onClose, onBackdrop, resetKey, closeLabel = "Close", className }: SheetProps) {
  const root = React.useRef<HTMLDivElement>(null);
  const backdrop = React.useRef<HTMLDivElement>(null);
  const engine = React.useRef<Engine | null>(null);
  const id = React.useId();
  const cbs = React.useRef({ onOpenChange, onClose, onBackdrop });
  const fromProp = React.useRef(false);   // opening/closing because `open` changed: not the user, so nobody's told
  useIsoLayoutEffect(() => { cbs.current = { onOpenChange, onClose, onBackdrop }; });

  useIsoLayoutEffect(() => {
    // the trigger, when there is one, renders right before the backdrop
    const before = backdrop.current!.previousElementSibling;
    const m = mount(() => new Engine(root.current!, {
      trigger: trigger && before instanceof HTMLElement ? before : null,
      backdrop: backdrop.current!,
      onClose: (reason: string) => { if (fromProp.current) return; cbs.current.onClose?.(reason); cbs.current.onOpenChange?.(false); },
      onBackdrop: (e: MouseEvent) => cbs.current.onBackdrop?.(e),
    }));
    const s = m.instance;
    // tell onOpenChange when the trigger opens it
    const o = s.open.bind(s);
    s.open = () => { const was = s.isOpen; o(); if (!was && s.isOpen && !fromProp.current) cbs.current.onOpenChange?.(true); };
    engine.current = s;
    return () => { engine.current = null; m.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // controlled
  React.useEffect(() => {
    const s = engine.current;
    if (!s || open === undefined || open === s.isOpen) return;
    fromProp.current = true;
    try { if (open) s.open(); else s.close("dismiss"); } finally { fromProp.current = false; }
  }, [open]);

  // new content in an open sheet: start again from its top
  const firstKey = React.useRef(true);
  React.useEffect(() => {
    if (firstKey.current) { firstKey.current = false; return; }
    if (!engine.current?.isOpen) return;
    root.current!.querySelector(".sheet__form")?.scrollTo(0, 0);
    root.current!.focus({ preventScroll: true });
  }, [resetKey]);

  return (
    <>
      {trigger}
      <div ref={backdrop} className="fui fui-sheet sheet-backdrop" data-state="closed" />
      <div ref={root} className={["fui fui-sheet sheet", className].filter(Boolean).join(" ")} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-desc` : undefined} tabIndex={-1}>
        <div className="cloth sheet__cloth" aria-hidden="true"><canvas /></div>
        <div className="sheet__body">
          <div className="sheet__inner" inert>
            <div className="sheet__head">
              <h2 className="sheet__title" id={`${id}-title`}>{title}</h2>
              {description && <p className="sheet__desc" id={`${id}-desc`}>{description}</p>}
              <button className="sheet__close" type="button" data-close="dismiss" aria-label={closeLabel}>
                <svg className="icon icon--sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9991 19L5 5.00098" /><path d="M19 5L5.00092 18.999" /></svg>
              </button>
            </div>
            <div className="sheet__form">{children}</div>
            {footer && <div className="sheet__foot">{footer}</div>}
          </div>
        </div>
      </div>
    </>
  );
}
