// @vitest-environment jsdom
import { DEFAULT_PREFS, type AccessibilityPrefs } from "@aftermath/contracts";
import { describe, expect, it } from "vitest";
import { applyPrefs } from "./prefs.js";

const attributes = (prefs: Partial<AccessibilityPrefs>, root = document.documentElement): Record<string, string | undefined> => {
  applyPrefs({ ...DEFAULT_PREFS, ...prefs }, root);
  return { ...root.dataset };
};

describe("applyPrefs", () => {
  it("writes every mode on the root element, the defaults included", () => {
    expect(attributes({})).toEqual({ contrast: "normal", focus: "normal", motion: "full", patient: "off", textScale: "1", lineSpacing: "normal", font: "default" });
  });

  it("uses the attribute names the stylesheet reads", () => {
    attributes({ textScale: 1.5, lineSpacing: "loose" });
    expect(document.documentElement.getAttribute("data-text-scale")).toBe("1.5");
    expect(document.documentElement.getAttribute("data-line-spacing")).toBe("loose");
  });

  it("turns on each accommodation by itself", () => {
    expect(attributes({ highContrast: true }).contrast).toBe("high");
    expect(attributes({ enhancedFocus: true }).focus).toBe("enhanced");
    expect(attributes({ reducedMotion: true }).motion).toBe("reduced");
    expect(attributes({ patient: true }).patient).toBe("on");
    expect(attributes({ textScale: 2 }).textScale).toBe("2");
    expect(attributes({ lineSpacing: "relaxed" }).lineSpacing).toBe("relaxed");
    expect(attributes({ font: "readable" }).font).toBe("readable");
  });

  it("combines all of them", () => {
    expect(attributes({ highContrast: true, enhancedFocus: true, reducedMotion: true, patient: true, textScale: 1.25, lineSpacing: "loose", font: "mono" })).toEqual({
      contrast: "high",
      focus: "enhanced",
      motion: "reduced",
      patient: "on",
      textScale: "1.25",
      lineSpacing: "loose",
      font: "mono",
    });
  });

  it("turns a mode off again", () => {
    attributes({ highContrast: true, patient: true });
    expect(attributes({})).toMatchObject({ contrast: "normal", patient: "off" });
  });

  it("leaves other attributes of the root alone, and can write to another element", () => {
    document.documentElement.dataset.scheme = "dark";
    const other = document.createElement("div");
    expect(attributes({ highContrast: true }, other).contrast).toBe("high");
    expect(document.documentElement.dataset.scheme).toBe("dark");
    delete document.documentElement.dataset.scheme;
  });
});
