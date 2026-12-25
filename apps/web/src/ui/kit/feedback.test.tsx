// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Announcer, Callout, EmptyState, ErrorState, StatusTag, announce } from "./feedback.js";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  // The queue belongs to the module, so each test leaves it drained.
  act(() => {
    vi.runAllTimers();
  });
  cleanup();
  vi.useRealTimers();
  delete document.documentElement.dataset.patient;
});

const region = (): HTMLElement => screen.getByRole("status");
const say = (...messages: string[]): void => act(() => messages.forEach(announce));
const wait = (ms: number): void =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe("Announcer", () => {
  it("is one polite live region that is read whole, and starts empty", () => {
    render(<Announcer />);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(region().getAttribute("aria-live")).toBe("polite");
    expect(region().getAttribute("aria-atomic")).toBe("true");
    expect(region().textContent).toBe("");
  });

  it("shows a message at once and empties after its window", () => {
    render(<Announcer />);
    say("Plan saved.");
    expect(region().textContent).toBe("Plan saved.");
    wait(1499);
    expect(region().textContent).toBe("Plan saved.");
    wait(1);
    expect(region().textContent).toBe("");
  });

  it("gives each message its own window, in the order they came", () => {
    render(<Announcer />);
    say("Tick 1 of 10.", "Terrace A is short of water.", "Season finished.");
    expect(region().textContent).toBe("Tick 1 of 10.");
    wait(1500);
    expect(region().textContent).toBe("Terrace A is short of water.");
    wait(1500);
    expect(region().textContent).toBe("Season finished.");
    wait(1500);
    expect(region().textContent).toBe("");
  });

  it("lets at most three wait, dropping the oldest of those", () => {
    render(<Announcer />);
    say("one", "two", "three", "four", "five");
    const spoken = [region().textContent];
    for (let i = 0; i < 4; i += 1) {
      wait(1500);
      spoken.push(region().textContent);
    }
    expect(spoken).toEqual(["one", "three", "four", "five", ""]);
  });

  it("skips a message that repeats the one before it", () => {
    render(<Announcer />);
    say("Plan saved.", "Plan saved.");
    wait(1500);
    expect(region().textContent).toBe("");
    say("one", "two", "two");
    wait(1500);
    expect(region().textContent).toBe("two");
    wait(1500);
    expect(region().textContent).toBe("");
  });

  it("says the same thing again once the region has emptied", () => {
    render(<Announcer />);
    say("Plan saved.");
    wait(1500);
    say("Plan saved.");
    expect(region().textContent).toBe("Plan saved.");
  });

  it("ignores an empty message and trims the rest", () => {
    render(<Announcer />);
    say("", "   ", "  Plan saved.  ");
    expect(region().textContent).toBe("Plan saved.");
  });

  it("keeps each message longer in patient mode", () => {
    document.documentElement.dataset.patient = "on";
    render(<Announcer />);
    say("one", "two");
    wait(3999);
    expect(region().textContent).toBe("one");
    wait(1);
    expect(region().textContent).toBe("two");
    wait(4000);
    expect(region().textContent).toBe("");
  });

  it("holds a message that was sent before the region was on the page", () => {
    say("Plan saved.");
    render(<Announcer />);
    expect(region().textContent).toBe("Plan saved.");
  });
});

describe("what the other feedback components say", () => {
  it("announces an error state once when it appears", () => {
    render(
      <>
        <Announcer />
        <ErrorState title="The plan was not accepted" detail="allocation exceeds reservoir: 1,150 of 1,000 L" next="Lower one amount, then run again." />
      </>,
    );
    expect(region().textContent).toBe("The plan was not accepted");
    expect(screen.getByRole("heading", { name: "The plan was not accepted" })).toBeTruthy();
    expect(screen.getByText("allocation exceeds reservoir: 1,150 of 1,000 L")).toBeTruthy();
  });

  it("does not announce an empty state, and says what to do next", () => {
    render(
      <>
        <Announcer />
        <EmptyState title="No runs to compare yet" next="Run the season once, then change one decision." />
      </>,
    );
    expect(region().textContent).toBe("");
    expect(screen.getByText("Run the season once, then change one decision.")).toBeTruthy();
  });

  it("writes a status as a word, replacing the engine's symbol with the drawn one", () => {
    render(
      <>
        <StatusTag status="critical">▲ Failing</StatusTag>
        <StatusTag status="ok" />
      </>,
    );
    expect(screen.getByText("Failing")).toBeTruthy();
    expect(screen.getByText("OK")).toBeTruthy();
    expect(screen.queryByText(/▲/)).toBeNull();
  });

  it("writes the kind of a callout in words", () => {
    render(<Callout tone="model">Water above what a field needs runs off.</Callout>);
    const note = screen.getByRole("note");
    expect(note.textContent).toBe("Model noteWater above what a field needs runs off.");
  });
});
