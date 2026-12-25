// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Button } from "./actions.js";
import { Dialog } from "./Dialog.js";
import { Heading } from "./layout.js";

/*
 * jsdom has no modal dialogs. These stand-ins do the two things a browser does that the component
 * relies on: showModal() opens, and close() closes and fires the close event. What only a browser
 * can show (the page behind is inert, Escape closes) is checked in the gallery, not here.
 */
const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
});
const nativeClose = (dialog: HTMLDialogElement): void => {
  if (!dialog.hasAttribute("open")) return;
  dialog.removeAttribute("open");
  dialog.dispatchEvent(new Event("close"));
};
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    nativeClose(this);
  };
});
afterEach(() => {
  cleanup();
  showModal.mockClear();
});

function Harness({ onClose, focusKeep = false }: { onClose?: () => void; focusKeep?: boolean }) {
  const [open, setOpen] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Reset the plan</Button>
      <Button>Run the season</Button>
      <Dialog
        open={open}
        onClose={() => {
          onClose?.();
          setOpen(false);
        }}
        title="Reset the plan?"
        initialFocus={focusKeep ? keep : undefined}
        actions={
          <>
            <Button ref={keep} onClick={() => setOpen(false)}>
              Keep the plan
            </Button>
            <Button variant="danger" onClick={() => setOpen(false)}>
              Reset
            </Button>
          </>
        }
      >
        <Heading>What is lost</Heading>
        <p>Every amount goes back to zero.</p>
      </Dialog>
    </>
  );
}

const dialog = (): HTMLDialogElement => document.querySelector("dialog")!;
const opener = (): HTMLElement => screen.getByRole("button", { name: "Reset the plan" });

describe("Dialog", () => {
  it("stays closed until it is asked for", () => {
    render(<Harness />);
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(showModal).not.toHaveBeenCalled();
  });

  it("opens as a modal, named by its title", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(screen.getByRole("dialog", { name: "Reset the plan?" })).toBe(dialog());
  });

  it("moves focus to its title when it opens", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Reset the plan?" }));
    expect(document.activeElement?.tagName).toBe("H2");
  });

  it("moves focus to the control it is told to instead", async () => {
    const user = userEvent.setup();
    render(<Harness focusKeep />);
    await user.click(opener());
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep the plan" }));
  });

  it("returns focus to the control that opened it when an action closes it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    await user.click(screen.getByRole("button", { name: "Keep the plan" }));
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener());
  });

  it("closes from its Close button, reports it once and returns focus", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(opener());
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener());
  });

  it("reports a close the browser made (Escape) and returns focus", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(opener());
    // What the browser does on Escape: it closes the dialog itself, then fires the close event.
    act(() => nativeClose(dialog()));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener());
  });

  it("does not report a close that the screen asked for", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(opener());
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens again after it was closed", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(opener());
    expect(showModal).toHaveBeenCalledTimes(2);
    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("starts the headings inside it one level under its title", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(opener());
    expect(screen.getByRole("heading", { name: "What is lost" }).tagName).toBe("H3");
  });
});
