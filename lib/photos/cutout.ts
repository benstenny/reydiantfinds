/**
 * Background cut-out helpers. Her iPhone does the cut-out itself ("Copy Subject": press and hold
 * the item in a photo); the app reads the pasted image, checks it really has a transparent
 * background, and places the item on her standard background at the same size and position
 * every time. The maths here is pure (testable); placeOnBackground is browser only.
 */

/** The parts of ImageData these helpers need (plain objects work in tests). */
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** A pixel counts as background when it's at least this see-through (0 = clear, 255 = solid). */
const CLEAR_ALPHA = 16;

/**
 * True when a real share of the image is see-through, which is what a Copy Subject cut-out
 * looks like. A plain photo pasted by mistake is fully solid. `minShare` ignores a few stray
 * soft-edged pixels.
 */
export function hasTransparency(pixels: Pixels, minShare = 0.02): boolean {
  const total = pixels.width * pixels.height;
  if (total === 0) return false;
  let clear = 0;
  for (let i = 3; i < pixels.data.length; i += 4) if (pixels.data[i] < CLEAR_ALPHA) clear++;
  return clear / total >= minShare;
}

/** The smallest box around the item (every pixel that isn't see-through), or null if there's none. */
export function subjectBounds(pixels: Pixels): Rect | null {
  const { data, width, height } = pixels;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= CLEAR_ALPHA) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export type Layout = {
  /** Output size in pixels, e.g. 1200x1500 for 4:5. */
  width: number;
  height: number;
  /** Empty space kept around the item, as a share of the output (0.08 = 8% on each side). */
  padding: number;
  /** Centre the item, or stand it on the bottom edge (like a mannequin on a floor). */
  anchor: "center" | "bottom";
  /** A soft drop shadow under the item. */
  shadow: boolean;
};

/** Default until her own preset is known: 4:5 like Depop, centred, a little breathing room. */
export const DEFAULT_LAYOUT: Layout = { width: 1200, height: 1500, padding: 0.08, anchor: "center", shadow: true };

/**
 * Where to draw the item so it fills the space inside the padding without stretching.
 * Returns the destination box in output pixels; the source box is the item's bounds.
 */
export function fitSubject(bounds: Rect, layout: Layout): Rect {
  if (bounds.width <= 0 || bounds.height <= 0) throw new Error("The cut-out is empty.");
  const pad = Math.min(Math.max(layout.padding, 0), 0.45);
  const room = { width: layout.width * (1 - 2 * pad), height: layout.height * (1 - 2 * pad) };
  const scale = Math.min(room.width / bounds.width, room.height / bounds.height);
  const width = Math.round(bounds.width * scale);
  const height = Math.round(bounds.height * scale);
  const x = Math.round((layout.width - width) / 2);
  const y = layout.anchor === "bottom" ? Math.round(layout.height * (1 - pad) - height) : Math.round((layout.height - height) / 2);
  return { x, y, width, height };
}

export type Background = { color: string } | { image: CanvasImageSource; width: number; height: number };

/**
 * Browser only. Draws her background (a colour, or her backdrop photo filling the frame),
 * then the item, sized and placed by fitSubject, with an optional soft shadow. Returns a canvas
 * so the caller can preview it or turn it into a file.
 */
export function placeOnBackground(cutout: CanvasImageSource, bounds: Rect, background: Background, layout: Layout = DEFAULT_LAYOUT) {
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't prepare the photo.");
  ctx.imageSmoothingQuality = "high";

  if ("color" in background) {
    ctx.fillStyle = background.color;
    ctx.fillRect(0, 0, layout.width, layout.height);
  } else {
    // Cover the frame, cropping the backdrop rather than stretching it.
    const scale = Math.max(layout.width / background.width, layout.height / background.height);
    const w = background.width * scale, h = background.height * scale;
    ctx.drawImage(background.image, (layout.width - w) / 2, (layout.height - h) / 2, w, h);
  }

  const dest = fitSubject(bounds, layout);
  if (layout.shadow) {
    ctx.shadowColor = "rgb(0 0 0 / 0.22)";
    ctx.shadowBlur = Math.round(layout.width * 0.03);
    ctx.shadowOffsetY = Math.round(layout.width * 0.012);
  }
  ctx.drawImage(cutout, bounds.x, bounds.y, bounds.width, bounds.height, dest.x, dest.y, dest.width, dest.height);
  return canvas;
}
