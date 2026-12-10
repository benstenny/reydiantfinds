/**
 * Browser only. The Erase and Restore brushes for touching up a cut-out: erase leftover bits
 * (a piece of hanger, the mannequin stand, a scrap of old background) so the background shows
 * through, or paint back what was erased from the untouched original.
 */
import type { Point } from "./editor";

export type BrushMode = "erase" | "restore";

/**
 * Paints one stroke segment on the cut-out, as round dabs every half radius so fast strokes
 * leave no gaps. Each dab clears a circle; Restore then copies that circle back from the original.
 */
export function brushSegment(
  target: HTMLCanvasElement,
  original: HTMLCanvasElement,
  from: Point,
  to: Point,
  radius: number,
  mode: BrushMode,
): void {
  const ctx = target.getContext("2d");
  if (!ctx || radius <= 0) return;
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (radius / 2)));
  for (let i = 0; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    const box = { x: Math.floor(x - radius), y: Math.floor(y - radius), size: Math.ceil(radius * 2) + 1 };
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.clearRect(box.x, box.y, box.size, box.size);
    if (mode === "restore") ctx.drawImage(original, box.x, box.y, box.size, box.size, box.x, box.y, box.size, box.size);
    ctx.restore();
  }
}

/** A copy of a canvas: the untouched original Restore paints back from. */
export function copyCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  copy.getContext("2d")?.drawImage(source, 0, 0);
  return copy;
}
