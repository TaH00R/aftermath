// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NumberField, SelectField, Stepper, TextField, numberProblem, stepNumber, type NumberFieldProps } from "./fields.js";

afterEach(cleanup);

describe("stepNumber", () => {
  const water = { min: 0, max: 1000, step: 10 };
  it("moves by one step", () => {
    expect(stepNumber(300, 1, water)).toBe(310);
    expect(stepNumber(300, -1, water)).toBe(290);
  });
  it("lands on a multiple of the step from a number between two", () => {
    expect(stepNumber(333, 1, water)).toBe(340);
    expect(stepNumber(333, -1, water)).toBe(330);
  });
  it("never passes a bound", () => {
    expect(stepNumber(1000, 1, water)).toBe(1000);
    expect(stepNumber(995, 1, water)).toBe(1000);
    expect(stepNumber(0, -1, water)).toBe(0);
    expect(stepNumber(4, -1, water)).toBe(0);
  });
  it("comes back inside the bounds from outside them", () => {
    expect(stepNumber(5000, -1, water)).toBe(1000);
    expect(stepNumber(-40, 1, water)).toBe(0);
  });
  it("starts from zero, or from the nearest bound, when the box is empty", () => {
    expect(stepNumber(null, 1, water)).toBe(0);
    expect(stepNumber(null, -1, { min: 5, max: 30 })).toBe(5);
    expect(stepNumber(null, 1, { max: -2 })).toBe(-2);
  });
  it("defaults to a step of one and has no bounds unless given", () => {
    expect(stepNumber(7, 1, {})).toBe(8);
    expect(stepNumber(0, -1, {})).toBe(-1);
  });
  it("does not drift on decimal steps", () => {
    expect(stepNumber(0.1, 1, { step: 0.1 })).toBe(0.2);
    expect(stepNumber(0.3, -1, { step: 0.1 })).toBe(0.2);
  });
});

describe("numberProblem", () => {
  const water = { min: 0, max: 1000, step: 10 };
  it("has nothing to say about a number in range, or about an empty box", () => {
    expect(numberProblem(640, water, "L")).toBeNull();
    expect(numberProblem(0, water)).toBeNull();
    expect(numberProblem(1000, water)).toBeNull();
    expect(numberProblem(null, water)).toBeNull();
  });
  it("names the bound that was passed, with the unit", () => {
    expect(numberProblem(-1, water, "L")).toBe("The least you can enter is 0 L.");
    expect(numberProblem(1001, water, "L")).toBe("The most you can enter is 1,000 L.");
    expect(numberProblem(1001, water)).toBe("The most you can enter is 1,000.");
  });
  it("takes any whole number, whatever the buttons move by", () => {
    expect(numberProblem(333, water)).toBeNull();
    expect(numberProblem(333.5, water)).toBe("Enter a whole number.");
  });
  it("can ask for multiples of something else, or for any number", () => {
    expect(numberProblem(2.5, { multipleOf: 0.5 })).toBeNull();
    expect(numberProblem(2.3, { multipleOf: 0.5 })).toBe("Enter a number in steps of 0.5, counting from 0.");
    expect(numberProblem(0.3, { multipleOf: 0.1 })).toBeNull();
    expect(numberProblem(2.345, { multipleOf: "any" })).toBeNull();
    expect(numberProblem(-3, { min: 0, multipleOf: "any" }, "kg")).toBe("The least you can enter is 0 kg.");
  });
});

function Harness({ start = 300, ...rest }: Partial<NumberFieldProps> & { start?: number | null }) {
  const [value, setValue] = useState<number | null>(start);
  return (
    <>
      <Stepper label="Water for Terrace A" unit="L" unitLabel="litres" min={0} max={1000} step={10} {...rest} value={value} onChange={setValue} />
      <button type="button" onClick={() => setValue(0)}>
        Clear the plan
      </button>
    </>
  );
}

const box = (): HTMLInputElement => screen.getByRole("spinbutton", { name: "Water for Terrace A" });
const more = (): HTMLElement => screen.getByRole("button", { name: "Increase Water for Terrace A" });
const less = (): HTMLElement => screen.getByRole("button", { name: "Decrease Water for Terrace A" });
const described = (el: Element): string =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" | ");
const enter = async (user: ReturnType<typeof userEvent.setup>, digits: string): Promise<void> => {
  await user.clear(box());
  await user.type(box(), digits);
};

describe("Stepper", () => {
  it("is a native number box with its unit, between a decrease and an increase button", () => {
    render(<Harness />);
    expect(box().type).toBe("number");
    expect(box().value).toBe("300");
    expect(described(box())).toBe("Llitres");
    expect(less().compareDocumentPosition(box()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box().compareDocumentPosition(more()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("puts the box and both buttons in the tab order", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    expect(document.activeElement).toBe(less());
    await user.tab();
    expect(document.activeElement).toBe(box());
    await user.tab();
    expect(document.activeElement).toBe(more());
  });

  it("moves by the step from its buttons", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(more());
    expect(box().value).toBe("310");
    await user.click(less());
    await user.click(less());
    expect(box().value).toBe("290");
  });

  it("moves by the step from the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(box());
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(box().value).toBe("320");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(box().value).toBe("290");
  });

  it("stops at the top, and says so without leaving the tab order", async () => {
    const user = userEvent.setup();
    render(<Harness start={990} />);
    expect(more().getAttribute("aria-disabled")).toBeNull();
    await user.click(more());
    expect(box().value).toBe("1000");
    expect(more().getAttribute("aria-disabled")).toBe("true");
    expect(more().hasAttribute("disabled")).toBe(false);
    await user.click(more());
    await user.click(box());
    await user.keyboard("{ArrowUp}");
    expect(box().value).toBe("1000");
    expect(less().getAttribute("aria-disabled")).toBeNull();
  });

  it("stops at the bottom", async () => {
    const user = userEvent.setup();
    render(<Harness start={10} />);
    await user.click(less());
    expect(box().value).toBe("0");
    expect(less().getAttribute("aria-disabled")).toBe("true");
    await user.click(less());
    await user.click(box());
    await user.keyboard("{ArrowDown}");
    expect(box().value).toBe("0");
  });

  it("starts from the bottom when the box is empty", async () => {
    const user = userEvent.setup();
    render(<Harness start={null} />);
    expect(box().value).toBe("");
    await user.click(more());
    expect(box().value).toBe("0");
  });

  it("takes a typed whole number that the buttons would step over", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await enter(user, "333");
    expect(box().value).toBe("333");
    expect(box().getAttribute("aria-invalid")).toBeNull();
    await user.click(more());
    expect(box().value).toBe("340");
  });

  it("keeps a typed number that is out of range and says what the limit is", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await enter(user, "5000");
    await user.keyboard("{Enter}");
    expect(box().value).toBe("5000");
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(described(box())).toBe("The most you can enter is 1,000 L. | Llitres");
    expect(more().getAttribute("aria-disabled")).toBe("true");
    await user.click(less());
    expect(box().value).toBe("1000");
    expect(box().getAttribute("aria-invalid")).toBeNull();
  });

  it("does not show a problem while the learner is still typing, and clears it as soon as the entry is taken", async () => {
    const user = userEvent.setup();
    render(<Harness min={100} />);
    await enter(user, "5");
    expect(box().getAttribute("aria-invalid")).toBeNull();
    await user.tab();
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("The least you can enter is 100 L.")).toBeTruthy();
    await user.type(box(), "0");
    expect(box().getAttribute("aria-invalid")).toBe("true");
    await user.type(box(), "0");
    expect(box().value).toBe("500");
    expect(box().getAttribute("aria-invalid")).toBeNull();
  });

  it("shows a problem found outside the field in place of its own check", () => {
    render(<Harness error="The reservoir holds 1,000 L. This plan uses 1,150 L." />);
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("The reservoir holds 1,000 L. This plan uses 1,150 L.")).toBeTruthy();
  });

  it("can be put out of service", () => {
    render(<Harness disabled />);
    expect(box().disabled).toBe(true);
    expect(more().hasAttribute("disabled")).toBe(true);
    expect(less().hasAttribute("disabled")).toBe(true);
  });
});

describe("onCommit", () => {
  it("is not called while the learner types, and is called once when they leave the box", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await enter(user, "320");
    expect(onCommit).not.toHaveBeenCalled();
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[320]]);
  });

  it("is called on Enter, and not again on leaving", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await enter(user, "320");
    await user.keyboard("{Enter}");
    expect(onCommit.mock.calls).toEqual([[320]]);
    await user.keyboard("{Enter}");
    await user.tab();
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("is not called when nothing changed", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await user.click(box());
    await user.keyboard("{Enter}");
    await user.tab();
    await enter(user, "300");
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("is called at once for each press of a step button", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await user.click(more());
    await user.click(more());
    await user.click(less());
    expect(onCommit.mock.calls).toEqual([[310], [320], [310]]);
  });

  it("is not called for a press of a step button that is stopped at a bound", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness start={1000} onCommit={onCommit} />);
    await user.click(more());
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("treats a run of arrow keys as one edit", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await user.click(box());
    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
    expect(onCommit).not.toHaveBeenCalled();
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[330]]);
  });

  it("reports what was typed before a step button is pressed, then the step", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await enter(user, "333");
    await user.click(more());
    expect(onCommit.mock.calls).toEqual([[333], [340]]);
  });

  it("does not report an entry the field refuses, and reports it once it is fixed", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await enter(user, "5000");
    await user.keyboard("{Enter}");
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
    await enter(user, "500");
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[500]]);
  });

  it("does not report going back to the last reported value after a refused entry", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await enter(user, "5000");
    await user.tab();
    await enter(user, "300");
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("reports an emptied box as null", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await user.clear(box());
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[null]]);
  });

  it("does not report a change the screen made", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    await user.click(screen.getByRole("button", { name: "Clear the plan" }));
    expect(box().value).toBe("0");
    await user.click(box());
    await user.tab();
    expect(onCommit).not.toHaveBeenCalled();
    await user.click(more());
    expect(onCommit.mock.calls).toEqual([[10]]);
  });
});

describe("NumberField", () => {
  function Guess(props: Partial<NumberFieldProps>) {
    const [value, setValue] = useState<number | null>(null);
    return <NumberField label="Total harvest" unit="kg" unitLabel="kilograms" min={0} hint="A whole number of kilograms." {...props} value={value} onChange={setValue} />;
  }
  const guess = (): HTMLInputElement => screen.getByRole("spinbutton", { name: "Total harvest" });

  it("starts empty and ties the hint and the unit to the box", () => {
    render(<Guess />);
    expect(guess().value).toBe("");
    expect(described(guess())).toBe("A whole number of kilograms. | kgkilograms");
  });

  it("asks for a whole number by default", async () => {
    const user = userEvent.setup();
    render(<Guess />);
    await user.type(guess(), "1668.5");
    expect(guess().getAttribute("aria-invalid")).toBeNull();
    await user.tab();
    expect(screen.getByText("Enter a whole number.")).toBeTruthy();
    expect(guess().getAttribute("aria-invalid")).toBe("true");
  });

  it("takes a decimal when it is told any number will do", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Guess multipleOf="any" onCommit={onCommit} />);
    await user.type(guess(), "0.75");
    await user.tab();
    expect(guess().getAttribute("aria-invalid")).toBeNull();
    expect(onCommit.mock.calls).toEqual([[0.75]]);
  });

  it("moves by one with the arrow keys and does not go under its least value", async () => {
    const user = userEvent.setup();
    render(<Guess />);
    await user.click(guess());
    // From empty the first press lands on the least value (stepNumber), then each press moves by one.
    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}{ArrowDown}");
    expect(guess().value).toBe("1");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(guess().value).toBe("0");
  });
});

describe("TextField and SelectField", () => {
  it("labels a text box and marks it when there is a problem", () => {
    render(<TextField label="Name this plan" hint="Only you see it." error="Give the plan a name." defaultValue="" />);
    const input = screen.getByRole("textbox", { name: "Name this plan" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(described(input)).toBe("Only you see it. | Give the plan a name.");
  });

  it("is a native select that reports the chosen value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const runs = [
      { value: "run-1", label: "First run, 1,668 kg" },
      { value: "run-2", label: "Second run, 2,000 kg" },
      { value: "run-3", label: "Third run, not finished", disabled: true },
    ] as const;
    render(<SelectField label="Compare with" options={runs} value="run-1" onChange={onChange} />);
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Compare with" });
    expect(select.tagName).toBe("SELECT");
    expect(select.value).toBe("run-1");
    await user.selectOptions(select, "run-2");
    expect(onChange).toHaveBeenCalledWith("run-2");
    expect(screen.getByRole<HTMLOptionElement>("option", { name: "Third run, not finished" }).disabled).toBe(true);
  });
});
