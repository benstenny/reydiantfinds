/** Browser only: draws the finished photo. Kept apart from the pure maths in cutout.ts and editor.ts. */
import type { Rect } from "./cutout";
import { placementRect, shadowPixels, type Frame, type Placement, type Shadow } from "./editor";

export type Background = { color: string } | { image: CanvasImageSource; width: number; height: number };

/**
 * Browser only. Draws the background (a colour, a picture filling the frame, or none), then the item
 * where `placement` puts it, turned by its rotation, with the drop shadow. Returns a canvas so
 * the caller can preview it or turn it into a file.
 */
export function placeOnBackground(
  cutout: CanvasImageSource,
  bounds: Rect,
  background: Background | null,
  frame: Frame,
  placement: Placement,
  shadow: Shadow,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't prepare the photo.");
  ctx.imageSmoothingQuality = "high";

  if (!background) {
    // No background yet (before Auto adjust): leave it see-through.
  } else if ("color" in background) {
    ctx.fillStyle = background.color;
    ctx.fillRect(0, 0, frame.width, frame.height);
  } else {
    // Cover the frame, cropping the backdrop rather than stretching it.
    const scale = Math.max(frame.width / background.width, frame.height / background.height);
    const w = background.width * scale, h = background.height * scale;
    ctx.drawImage(background.image, (frame.width - w) / 2, (frame.height - h) / 2, w, h);
  }

  const dest = placementRect(bounds, placement, frame);
  const drop = shadowPixels(shadow, frame);
  if (drop) {
    // Canvas shadow offsets ignore the rotation below, so the shadow always falls the same way.
    ctx.shadowColor = `rgb(0 0 0 / ${drop.alpha})`;
    ctx.shadowBlur = drop.blur;
    ctx.shadowOffsetX = drop.offsetX;
    ctx.shadowOffsetY = drop.offsetY;
  }
  ctx.translate(dest.x + dest.width / 2, dest.y + dest.height / 2);
  ctx.rotate((placement.rotation * Math.PI) / 180);
  ctx.drawImage(cutout, bounds.x, bounds.y, bounds.width, bounds.height, -dest.width / 2, -dest.height / 2, dest.width, dest.height);
  return canvas;
}

/**
 * The finished photo as a JPEG file, made without waiting (no toBlob callback), so the iPhone
 * still counts the tap when the share sheet opens straight after.
 */
export function canvasToJpegFile(canvas: HTMLCanvasElement, name: string, quality = 0.92): File {
  const base64 = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], name, { type: "image/jpeg" });
}
