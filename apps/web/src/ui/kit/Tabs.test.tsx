// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Tabs } from "./Tabs.js";

afterEach(cleanup);

function Harness({ start = "plan" }: { start?: string }) {
  const [view, setView] = useState(start);
  return (
    <Tabs
      label="Views of the plan"
      value={view}
      onChange={setView}
      tabs={[
        { id: "plan", label: "Plan", content: <input aria-label="Name this plan" /> },
        { id: "result", label: "Result", content: <p>1,668 kg</p> },
        { id: "model", label: "Model notes", content: <p>Water above what a field needs runs off.</p> },
      ]}
    />
  );
}

const tab = (name: string): HTMLElement => screen.getByRole("tab", { name });
const selected = (): string[] => screen.getAllByRole("tab").map((el) => el.getAttribute("aria-selected") ?? "");
const press = async (keys: string): Promise<void> => userEvent.setup().keyboard(keys);

describe("Tabs", () => {
  it("names the set, and ties each tab to its panel", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Views of the plan" })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    const panel = screen.getByRole("tabpanel", { name: "Plan" });
    expect(tab("Plan").getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.getAttribute("aria-labelledby")).toBe(tab("Plan").id);
  });

  it("shows one panel and keeps the others mounted but hidden", () => {
    render(<Harness />);
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(screen.getByText("1,668 kg").closest("[role=tabpanel]")?.hasAttribute("hidden")).toBe(true);
  });

  it("puts only the open tab in the tab order", () => {
    render(<Harness start="result" />);
    expect(selected()).toEqual(["false", "true", "false"]);
    expect(screen.getAllByRole("tab").map((el) => el.tabIndex)).toEqual([-1, 0, -1]);
  });

  it("falls back to the first tab when the value names none", () => {
    render(<Harness start="nothing" />);
    expect(selected()).toEqual(["true", "false", "false"]);
  });

  it("opens a tab on a press", async () => {
    render(<Harness />);
    await userEvent.setup().click(tab("Result"));
    expect(selected()).toEqual(["false", "true", "false"]);
    expect(screen.getByRole("tabpanel", { name: "Result" }).hasAttribute("hidden")).toBe(false);
  });

  it("moves with Right and Left, opening the tab it lands on and taking focus there", async () => {
    render(<Harness />);
    tab("Plan").focus();
    await press("{ArrowRight}");
    expect(document.activeElement).toBe(tab("Result"));
    expect(selected()).toEqual(["false", "true", "false"]);
    await press("{ArrowRight}");
    expect(document.activeElement).toBe(tab("Model notes"));
    await press("{ArrowLeft}");
    expect(document.activeElement).toBe(tab("Result"));
    expect(selected()).toEqual(["false", "true", "false"]);
  });

  it("wraps at both ends", async () => {
    render(<Harness />);
    tab("Plan").focus();
    await press("{ArrowLeft}");
    expect(document.activeElement).toBe(tab("Model notes"));
    expect(selected()).toEqual(["false", "false", "true"]);
    await press("{ArrowRight}");
    expect(document.activeElement).toBe(tab("Plan"));
    expect(selected()).toEqual(["true", "false", "false"]);
  });

  it("jumps with Home and End", async () => {
    render(<Harness start="result" />);
    tab("Result").focus();
    await press("{End}");
    expect(document.activeElement).toBe(tab("Model notes"));
    await press("{Home}");
    expect(document.activeElement).toBe(tab("Plan"));
    expect(selected()).toEqual(["true", "false", "false"]);
  });

  it("leaves other keys alone", async () => {
    render(<Harness />);
    tab("Plan").focus();
    await press("{ArrowDown}a");
    expect(document.activeElement).toBe(tab("Plan"));
    expect(selected()).toEqual(["true", "false", "false"]);
  });

  it("goes from the open tab into its panel with Tab", async () => {
    const user = userEvent.setup();
    render(<Harness start="result" />);
    await user.tab();
    expect(document.activeElement).toBe(tab("Result"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("tabpanel", { name: "Result" }));
  });

  it("keeps what was typed in a panel while another is open", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByRole("textbox", { name: "Name this plan" }), "By need");
    await user.click(tab("Result"));
    await user.click(tab("Plan"));
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Name this plan" }).value).toBe("By need");
  });
});
