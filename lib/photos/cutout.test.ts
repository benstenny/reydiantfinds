import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, fitSubject, hasTransparency, scaleToFit, subjectBounds, type Pixels } from "./cutout";

/** A width x height image, fully clear, with a solid box at (x, y, w, h). */
function image(width: number, height: number, box?: { x: number; y: number; w: number; h: number }): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = box && x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
      data[(y * width + x) * 4 + 3] = inside ? 255 : 0;
    }
  }
  return { data, width, height };
}
const solid = (width: number, height: number) => image(width, height, { x: 0, y: 0, w: width, h: height });

describe("hasTransparency", () => {
  it("is true for a cut-out (item on a clear background)", () => {
    expect(hasTransparency(image(10, 10, { x: 3, y: 3, w: 4, h: 4 }))).toBe(true);
  });

  it("is false for a normal photo pasted by mistake", () => {
    expect(hasTransparency(solid(10, 10))).toBe(false);
  });

  it("ignores a few stray see-through pixels", () => {
    const px = solid(20, 20);
    px.data[3] = 0; // one clear pixel out of 400
    expect(hasTransparency(px)).toBe(false);
  });

  it("is false for an empty image", () => {
    expect(hasTransparency({ data: new Uint8ClampedArray(0), width: 0, height: 0 })).toBe(false);
  });
});

describe("subjectBounds", () => {
  it("finds the box around the item", () => {
    expect(subjectBounds(image(20, 30, { x: 4, y: 6, w: 10, h: 12 }))).toEqual({ x: 4, y: 6, width: 10, height: 12 });
  });

  it("is null when there's nothing there", () => {
    expect(subjectBounds(image(8, 8))).toBeNull();
  });
});

describe("scaleToFit", () => {
  it("shrinks a huge cut-out (48MP iPhone photo) to the longest side, keeping its shape", () => {
    expect(scaleToFit(8064, 6048)).toEqual({ width: 2000, height: 1500 });
    expect(scaleToFit(3000, 6000)).toEqual({ width: 1000, height: 2000 });
  });

  it("leaves a small cut-out alone (never enlarges)", () => {
    expect(scaleToFit(900, 1200)).toEqual({ width: 900, height: 1200 });
  });

  it("never returns an empty size", () => {
    expect(scaleToFit(10000, 1)).toEqual({ width: 2000, height: 1 });
  });
});

describe("fitSubject", () => {
  const layout = { ...DEFAULT_LAYOUT, width: 1000, height: 1000, padding: 0.1 };

  it("fills the space inside the padding without stretching (tall item)", () => {
    // 200x400 item into an 800x800 inner area: limited by height, so 400x800.
    expect(fitSubject({ x: 0, y: 0, width: 200, height: 400 }, layout)).toEqual({ x: 300, y: 100, width: 400, height: 800 });
  });

  it("limits a wide item by its width", () => {
    expect(fitSubject({ x: 0, y: 0, width: 400, height: 100 }, layout)).toEqual({ x: 100, y: 400, width: 800, height: 200 });
  });

  it("stands the item on the bottom edge when anchored to the bottom", () => {
    const dest = fitSubject({ x: 0, y: 0, width: 400, height: 100 }, { ...layout, anchor: "bottom" });
    expect(dest.y + dest.height).toBe(900);
  });

  it("puts every item at the same size and position, wherever it sat in the cut-out", () => {
    const a = fitSubject({ x: 0, y: 0, width: 300, height: 600 }, layout);
    const b = fitSubject({ x: 120, y: 75, width: 300, height: 600 }, layout);
    expect(a).toEqual(b);
  });

  it("refuses an empty cut-out", () => {
    expect(() => fitSubject({ x: 0, y: 0, width: 0, height: 10 }, layout)).toThrow();
  });
});
