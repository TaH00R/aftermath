// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheckField, ChoiceList, Switch } from "./choices.js";

afterEach(cleanup);

const LEVELS = [
  { value: "low", label: "Not sure" },
  { value: "medium", label: "Fairly sure", description: "You would not be surprised either way." },
  { value: "never", label: "Cannot say", disabled: true },
  { value: "high", label: "Very sure" },
] as const;
type Level = (typeof LEVELS)[number]["value"];

function Harness({ onPick, start = null, error, disabled }: { onPick?: (level: Level) => void; start?: Level | null; error?: string; disabled?: boolean }) {
  const [value, setValue] = useState<Level | null>(start);
  return (
    <>
      <ChoiceList
        legend="How sure are you?"
        hint="This is for you. It is not scored."
        options={LEVELS}
        value={value}
        onChange={(level) => {
          onPick?.(level);
          setValue(level);
        }}
        error={error}
        disabled={disabled}
      />
      <button type="button">Record the prediction</button>
    </>
  );
}

const radio = (name: string): HTMLInputElement => screen.getByRole("radio", { name });
const checked = (): string[] =>
  screen
    .getAllByRole<HTMLInputElement>("radio")
    .filter((el) => el.checked)
    .map((el) => el.value);
const text = (ids: string | null): string =>
  (ids ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" | ");

describe("ChoiceList", () => {
  it("is a named group of native radio buttons with nothing chosen for the learner", () => {
    render(<Harness />);
    const group = screen.getByRole("group", { name: "How sure are you?" });
    expect(group.tagName).toBe("FIELDSET");
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(checked()).toEqual([]);
    expect(text(group.getAttribute("aria-describedby"))).toBe("This is for you. It is not scored.");
  });

  it("names each option by its label and describes it by its second line", () => {
    render(<Harness />);
    expect(text(radio("Fairly sure").getAttribute("aria-describedby"))).toBe("You would not be surprised either way.");
    expect(radio("Not sure").hasAttribute("aria-describedby")).toBe(false);
  });

  it("is one stop in the tab order", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    expect(document.activeElement).toBe(radio("Not sure"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Record the prediction" }));
  });

  it("does not choose on focus alone", async () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    await userEvent.setup().tab();
    expect(onPick).not.toHaveBeenCalled();
    expect(checked()).toEqual([]);
  });

  it("chooses the focused option with Space", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    await user.tab();
    await user.keyboard(" ");
    expect(onPick).toHaveBeenCalledWith("low");
    expect(checked()).toEqual(["low"]);
  });

  it("moves and chooses with the arrow keys, passing over an option that is out of service", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Harness onPick={onPick} start="low" />);
    await user.tab();
    expect(document.activeElement).toBe(radio("Not sure"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(radio("Fairly sure"));
    expect(checked()).toEqual(["medium"]);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(radio("Very sure"));
    expect(checked()).toEqual(["high"]);
    await user.keyboard("{ArrowUp}");
    expect(checked()).toEqual(["medium"]);
    expect(onPick.mock.calls.map(([level]) => level)).toEqual(["medium", "high", "medium"]);
  });

  it("wraps from the last option to the first and back", async () => {
    const user = userEvent.setup();
    render(<Harness start="high" />);
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(checked()).toEqual(["low"]);
    await user.keyboard("{ArrowUp}");
    expect(checked()).toEqual(["high"]);
  });

  it("starts the tab order at the chosen option", async () => {
    render(<Harness start="high" />);
    await userEvent.setup().tab();
    expect(document.activeElement).toBe(radio("Very sure"));
  });

  it("chooses on a press anywhere in the row", async () => {
    render(<Harness />);
    await userEvent.setup().click(screen.getByText("You would not be surprised either way."));
    expect(checked()).toEqual(["medium"]);
  });

  it("cannot choose an option that is out of service", async () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    expect(radio("Cannot say").disabled).toBe(true);
    await userEvent.setup().click(screen.getByText("Cannot say"));
    expect(onPick).not.toHaveBeenCalled();
  });

  it("can put the whole group out of service", async () => {
    const onPick = vi.fn();
    render(<Harness disabled onPick={onPick} />);
    expect(screen.getByRole<HTMLFieldSetElement>("group", { name: "How sure are you?" }).disabled).toBe(true);
    await userEvent.setup().click(screen.getByText("Very sure"));
    expect(onPick).not.toHaveBeenCalled();
  });

  it("shows a problem in words and ties it to the group", () => {
    render(<Harness error="Choose one before you record the prediction." />);
    const group = screen.getByRole("group", { name: "How sure are you?" });
    expect(text(group.getAttribute("aria-describedby"))).toBe("This is for you. It is not scored. | Choose one before you record the prediction.");
  });
});

describe("CheckField and Switch", () => {
  function Toggles() {
    const [worked, setWorked] = useState(false);
    const [motion, setMotion] = useState(true);
    return (
      <>
        <CheckField label="Show the worked example first" checked={worked} onChange={setWorked} />
        <Switch label="Reduce motion" description="State still changes; nothing travels." checked={motion} onChange={setMotion} />
      </>
    );
  }

  it("is a native checkbox that Space turns on and off", async () => {
    const user = userEvent.setup();
    render(<Toggles />);
    const box = screen.getByRole<HTMLInputElement>("checkbox", { name: "Show the worked example first" });
    await user.tab();
    expect(document.activeElement).toBe(box);
    await user.keyboard(" ");
    expect(box.checked).toBe(true);
    await user.keyboard(" ");
    expect(box.checked).toBe(false);
  });

  it("is a switch that says its state in words as well as in its position", async () => {
    const user = userEvent.setup();
    render(<Toggles />);
    const control = screen.getByRole<HTMLInputElement>("switch", { name: "Reduce motion" });
    expect(control.checked).toBe(true);
    expect(screen.getByText("On")).toBeTruthy();
    expect(text(control.getAttribute("aria-describedby"))).toBe("State still changes; nothing travels.");
    await user.click(control);
    expect(control.checked).toBe(false);
    expect(screen.getByText("Off")).toBeTruthy();
  });
});
