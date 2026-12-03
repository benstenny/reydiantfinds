import { describe, expect, it } from "vitest";
import { COLORS, colorOptions, selectedColor } from "./options";

describe("selectedColor", () => {
  it("is empty when the item has no color", () => {
    expect(selectedColor(null)).toBe("");
    expect(selectedColor(undefined)).toBe("");
    expect(selectedColor("  ")).toBe("");
  });

  it("matches a basic color ignoring case and spaces", () => {
    expect(selectedColor(" black ")).toBe("Black");
    expect(selectedColor("NAVY")).toBe("Navy");
  });

  it("keeps an older color that isn't in the list", () => {
    expect(selectedColor("Light wash")).toBe("Light wash");
  });
});

describe("colorOptions", () => {
  it("is the basic colors when the item's color is one of them or empty", () => {
    expect(colorOptions("black")).toEqual([...COLORS]);
    expect(colorOptions(null)).toEqual([...COLORS]);
  });

  it("puts an older color first so editing doesn't lose it", () => {
    expect(colorOptions("Navy/White")).toEqual(["Navy/White", ...COLORS]);
  });
});
