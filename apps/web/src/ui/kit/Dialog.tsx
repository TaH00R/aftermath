import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import "../../styles/index.js";
import "./dialog.css";
import { IconButton } from "./actions.js";
import { HeadingLevel } from "./layout.js";

export interface DialogProps {
  open: boolean;
  /** Called when the learner closes it: the Close button or Escape. Set `open` to false here. */
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** The buttons that end the dialog. Put the choice that changes nothing first. */
  actions?: ReactNode;
  /** What gets focus when it opens. Default: the title, so a screen reader starts at the top. */
  initialFocus?: RefObject<HTMLElement | null>;
}

/**
 * A question or a task that must be finished before the screen behind can be used again. Native
 * dialog element: the page behind is inert and Escape closes it. Focus moves in when it opens and
 * goes back to the control that opened it when it closes. It never closes by itself, and a press
 * outside it does nothing.
 * <Dialog open={asking} onClose={() => setAsking(false)} title="Reset the plan?" actions={...}>...</Dialog>
 */
export function Dialog({ open, onClose, title, children, actions, initialFocus }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    const opener = document.activeElement;
    if (!element.open) element.showModal();
    (initialFocus?.current ?? heading.current)?.focus();
    return () => {
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open, initialFocus]);

  return (
    <dialog
      ref={dialog}
      className="k-dialog"
      aria-labelledby={titleId}
      // The native close event also follows our own close() above; only a close the learner started is reported.
      onClose={() => {
        if (open) onClose();
      }}
    >
      <header className="k-dialog__head">
        <h2 ref={heading} id={titleId} className="k-heading k-dialog__title" tabIndex={-1}>
          {title}
        </h2>
        <IconButton icon="close" label="Close" onClick={() => dialog.current?.close()} />
      </header>
      <div className="k-dialog__body">
        <HeadingLevel level={3}>{children}</HeadingLevel>
      </div>
      {actions && <footer className="k-dialog__actions">{actions}</footer>}
    </dialog>
  );
}
