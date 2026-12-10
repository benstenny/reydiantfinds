/**
 * Browser only. Reading the cut-out she copied with iPhone's "Copy Subject": from the clipboard
 * (Paste button) or a pasted file (Ctrl+V / Cmd+V on a laptop).
 */
import { hasTransparency, scaleToFit, subjectBounds, type Rect } from "./cutout";

export type Cutout = { canvas: HTMLCanvasElement; bounds: Rect };

/** Plain-language reasons a paste didn't work, shown to her as-is. */
export class PasteProblem extends Error {}

export const NOT_CUT_OUT = "That still has its background. Press and hold the item until it lights up, then tap Copy Subject.";
/** For a picture chosen from the camera roll (Choose cut-out) that isn't see-through. */
export const NOT_SAVED_CUT_OUT =
  "That picture still has its background. In the Photos app, hold the item until it lights up, tap Share, then Save Image, and choose that one.";

/**
 * Reads a pasted or chosen picture on a shrunk copy (iPhone Safari refuses canvases as big as a
 * 48MP photo) and finds the item. Throws a PasteProblem if it isn't a cut-out.
 */
export async function readCutout(blob: Blob, notCutOut = NOT_CUT_OUT): Promise<Cutout> {
  const bitmap = await createImageBitmap(blob).catch(() => {
    throw new PasteProblem("Couldn't read that picture. Copy the item again, then try once more.");
  });
  try {
    const { width, height } = scaleToFit(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PasteProblem("Couldn't prepare the photo. Try once more.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    const bounds = subjectBounds(pixels);
    if (!hasTransparency(pixels) || !bounds) throw new PasteProblem(notCutOut);
    return { canvas, bounds };
  } finally {
    bitmap.close();
  }
}

/** The picture on the clipboard (iPhone shows its Paste bubble first). Must run from a tap. */
export async function readClipboardCutout(): Promise<Cutout> {
  if (!navigator.clipboard?.read) {
    throw new PasteProblem("This browser can't paste pictures here. Use Safari on the iPhone, or press Ctrl+V on a computer.");
  }
  let items: ClipboardItems;
  try {
    items = await navigator.clipboard.read();
  } catch (err) {
    const denied = err instanceof DOMException && err.name === "NotAllowedError";
    throw new PasteProblem(denied ? "Tap Paste when your phone asks, so the app can see the cut-out." : "Couldn't paste. Copy the item again, then try once more.");
  }
  // A copied subject can arrive in more than one format; PNG is the one that keeps it see-through.
  const images = items.flatMap((item) => item.types.filter((t) => t.startsWith("image/")).map((type) => ({ item, type })));
  const best = images.find((i) => i.type === "image/png") ?? images[0];
  if (best) {
    const blob = await best.item.getType(best.type).catch(() => {
      throw new PasteProblem("Couldn't paste. Copy the item again, then try once more.");
    });
    return readCutout(blob);
  }
  throw new PasteProblem("Nothing to paste yet. Press and hold the item until it lights up, tap Copy Subject, then try again.");
}
