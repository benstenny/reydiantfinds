import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHADOW,
  MAX_ITEM_WIDTH,
  MIN_ITEM_WIDTH,
  PHOTO_SHAPES,
  autoPlacement,
  bottomPlacement,
  cutoutScale,
  describeLook,
  frameToCutout,
  fitPlacement,
  normalizeAngle,
  placementRect,
  shadowPixels,
  snapPlacement,
  transformPlacement,
  type Placement,
} from "./editor";

const tall = PHOTO_SHAPES.tall; // 1200 x 1500
const item = { x: 0, y: 0, width: 400, height: 800 }; // a tall dress, 1:2
const centred: Placement = { cx: 0.5, cy: 0.5, width: 0.5, rotation: 0 };

describe("fitPlacement", () => {
  it("starts the item centred, straight and as big as fits inside the 8% margin", () => {
    // Room is 1008 x 1260; a 1:2 item is limited by height: 630 wide = 52.5% of 1200.
    expect(fitPlacement(item, tall)).toEqual({ cx: 0.5, cy: 0.5, width: 0.525, rotation: 0 });
  });
});

describe("autoPlacement", () => {
  const look = { shape: "tall" as const, margin: 0.08, anchor: "center" as const, shadow: DEFAULT_SHADOW };

  it("matches Fit for the default look", () => {
    expect(autoPlacement(item, look)).toEqual(fitPlacement(item, tall));
  });

  it("uses the look's margin", () => {
    // 20% margin: room is 720 x 900; a 1:2 item is 450 wide = 37.5% of 1200.
    expect(autoPlacement(item, { ...look, margin: 0.2 }).width).toBe(0.375);
  });

  it("stands the item on the bottom margin when the look says so", () => {
    const p = autoPlacement(item, { ...look, anchor: "bottom", margin: 0.1 });
    const r = placementRect(item, p, tall);
    expect(Math.round(r.y + r.height)).toBe(1350);
  });

  it("works for square photos", () => {
    const p = autoPlacement(item, { ...look, shape: "square" });
    expect(placementRect(item, p, PHOTO_SHAPES.square).height).toBeCloseTo(1260, 0);
  });
});

describe("placementRect", () => {
  it("turns the placement into a box in pixels, keeping the item's shape", () => {
    expect(placementRect(item, centred, tall)).toEqual({ x: 300, y: 150, width: 600, height: 1200 });
  });
});

describe("bottomPlacement", () => {
  it("stands the item on the bottom margin, centred across, same size", () => {
    const p = bottomPlacement(item, { ...centred, cx: 0.2, width: 0.25 }, tall);
    const r = placementRect(item, p, tall);
    expect(p.cx).toBe(0.5);
    expect(p.width).toBe(0.25);
    expect(Math.round(r.y + r.height)).toBe(1380); // 8% above the 1500px bottom
  });
});

describe("frameToCutout", () => {
  // The item sits at x 300–900, y 150–1350 on the photo; on the cut-out it's 400 x 800 at (0, 0).
  it("maps the photo back onto the cut-out", () => {
    expect(frameToCutout({ x: 300, y: 150 }, item, centred, tall)).toEqual({ x: 0, y: 0 });
    expect(frameToCutout({ x: 600, y: 750 }, item, centred, tall)).toEqual({ x: 200, y: 400 });
    expect(frameToCutout({ x: 900, y: 1350 }, item, centred, tall)).toEqual({ x: 400, y: 800 });
  });

  it("allows for where the item sits inside its cut-out", () => {
    const offset = { ...item, x: 50, y: 20 };
    expect(frameToCutout({ x: 300, y: 150 }, offset, centred, tall)).toEqual({ x: 50, y: 20 });
  });

  it("undoes the turn", () => {
    // Turned 90° clockwise, the item's top-left corner ends up at the photo's top-right of the box.
    const turned = { ...centred, rotation: 90 };
    const p = frameToCutout({ x: 600 + 600, y: 750 - 300 }, item, turned, tall);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });

  it("gives the brush scale", () => {
    expect(cutoutScale(item, centred, tall)).toBeCloseTo(400 / 600, 6);
  });
});

describe("transformPlacement", () => {
  it("moves by pixels on the finished photo", () => {
    expect(transformPlacement(centred, { dx: 120, dy: -150 }, tall)).toMatchObject({ cx: 0.6, cy: 0.4 });
  });

  it("keeps the centre on the photo", () => {
    expect(transformPlacement(centred, { dx: 5000, dy: -5000 }, tall)).toMatchObject({ cx: 1, cy: 0 });
  });

  it("resizes within limits", () => {
    expect(transformPlacement(centred, { scale: 2 }, tall).width).toBe(1);
    expect(transformPlacement(centred, { scale: 100 }, tall).width).toBe(MAX_ITEM_WIDTH);
    expect(transformPlacement(centred, { scale: 0.01 }, tall).width).toBe(MIN_ITEM_WIDTH);
  });

  it("rotates and wraps the angle", () => {
    expect(transformPlacement({ ...centred, rotation: 170 }, { rotate: 20 }, tall).rotation).toBe(-170);
  });
});

describe("normalizeAngle", () => {
  it("keeps angles between -180 and 180", () => {
    expect(normalizeAngle(190)).toBe(-170);
    expect(normalizeAngle(-190)).toBe(170);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(-180)).toBe(180);
  });
});

describe("snapPlacement", () => {
  it("snaps to the centre lines and straight when close, and shows the guides", () => {
    const { placement, guides } = snapPlacement({ cx: 0.51, cy: 0.492, width: 0.5, rotation: 2 });
    expect(placement).toEqual({ cx: 0.5, cy: 0.5, width: 0.5, rotation: 0 });
    expect(guides).toEqual({ vertical: true, horizontal: true, straight: true });
  });

  it("leaves it alone when it's not close", () => {
    const p = { cx: 0.3, cy: 0.7, width: 0.5, rotation: 12 };
    expect(snapPlacement(p)).toEqual({ placement: p, guides: { vertical: false, horizontal: false, straight: false } });
  });
});

describe("shadowPixels", () => {
  it("matches the first test screen's soft shadow by default", () => {
    expect(shadowPixels(DEFAULT_SHADOW, tall)).toEqual({ offsetX: 0, offsetY: 14, blur: 36, alpha: 0.22 });
  });

  it("casts the shadow in its direction", () => {
    const s = shadowPixels({ ...DEFAULT_SHADOW, offset: 100, direction: 0 }, tall);
    expect(s).toMatchObject({ offsetX: 96, offsetY: 0 });
  });

  it("is null when off or fully transparent", () => {
    expect(shadowPixels({ ...DEFAULT_SHADOW, on: false }, tall)).toBeNull();
    expect(shadowPixels({ ...DEFAULT_SHADOW, transparency: 100 }, tall)).toBeNull();
  });
});

describe("describeLook", () => {
  it("says the look in one line", () => {
    expect(describeLook("tall", { cx: 0.5, cy: 0.62, width: 0.48, rotation: -4 }, DEFAULT_SHADOW)).toBe(
      "Tall (4:5) · width 48% · at 50% across, 62% down · turned -4° · shadow 15/90°/50/78%",
    );
    expect(describeLook("square", centred, { ...DEFAULT_SHADOW, on: false })).toContain("straight · no shadow");
  });
});
