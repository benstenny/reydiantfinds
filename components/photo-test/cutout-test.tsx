"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, GelTick } from "@/components/icons";
import { groupClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { DEFAULT_LAYOUT, hasTransparency, placeOnBackground, subjectBounds } from "@/lib/photos/cutout";

type Result =
  | { kind: "none" }
  | { kind: "error"; message: string }
  | { kind: "done"; transparent: boolean; width: number; height: number; cutoutUrl: string; placedUrl: string | null };

/** Reads a pasted picture: is the background gone, and how does the item look placed on one? */
async function readCutout(blob: Blob): Promise<Result> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0);
    const pixels = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const transparent = hasTransparency(pixels);
    const bounds = subjectBounds(pixels);
    // Preview on the page colour from the design tokens (her real backdrop comes later).
    const color = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "white";
    const placed = transparent && bounds ? placeOnBackground(canvas, bounds, { color }, DEFAULT_LAYOUT).toDataURL("image/jpeg", 0.85) : null;
    return { kind: "done", transparent, width: bitmap.width, height: bitmap.height, cutoutUrl: canvas.toDataURL("image/png"), placedUrl: placed };
  } finally {
    bitmap.close();
  }
}

/**
 * Test screen for the background cut-out (Settings > Try background cut-out). Proves on her own
 * phone that "Copy Subject" and Paste work inside the app, before the full flow is built.
 * The photo is a plain <img> on purpose: iPhone only offers Copy Subject on real images.
 */
export function CutoutTest() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [result, setResult] = useState<Result>({ kind: "none" });
  const [busy, setBusy] = useState(false);

  // Desktop fallback: Ctrl+V / Cmd+V a transparent PNG.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) void readCutout(file).then(setResult);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  function pick(file: File | undefined) {
    if (!file) return;
    setPhotoUrl(URL.createObjectURL(file));
    setResult({ kind: "none" });
  }

  async function pasteCutout() {
    setResult({ kind: "none" });
    if (!navigator.clipboard?.read) {
      setResult({ kind: "error", message: "This browser can't paste pictures here. Try Safari on the iPhone." });
      return;
    }
    setBusy(true);
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) return setResult(await readCutout(await item.getType(type)));
      }
      setResult({ kind: "error", message: "Nothing to paste yet. Press and hold the item until it lights up, tap Copy Subject, then try again." });
    } catch (err) {
      const denied = err instanceof DOMException && err.name === "NotAllowedError";
      setResult({ kind: "error", message: denied ? "Tap Paste when your phone asks, so the app can see the cut-out." : "Couldn't paste. Copy the item again, then try once more." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className={`${groupClass} flex flex-col gap-3 p-4`}>
        <h2 className="text-[17px] font-bold">1. Take or pick a photo</h2>
        <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        <button type="button" onClick={() => inputRef.current?.click()} className={`${secondaryButtonClass} w-full gap-2`}>
          <CameraIcon size={20} />
          {photoUrl ? "Pick a different photo" : "Take or pick a photo"}
        </button>
      </section>

      {photoUrl && (
        <section className={`${groupClass} flex flex-col gap-3 p-4`}>
          <h2 className="text-[17px] font-bold">2. Copy the item</h2>
          <p className="text-[15px]">
            Press and hold the item until it lights up, then tap <b>Copy Subject</b>.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a real <img> is what iPhone's Copy Subject works on */}
          <img src={photoUrl} alt="Your photo" className="w-full rounded-control bg-surface-muted object-contain" />
        </section>
      )}

      {photoUrl && (
        <section className={`${groupClass} flex flex-col gap-3 p-4`}>
          <h2 className="text-[17px] font-bold">3. Paste it here</h2>
          <button type="button" onClick={pasteCutout} disabled={busy} className={primaryButtonClass}>
            {busy ? "Pasting…" : "Paste cutout"}
          </button>
          {result.kind === "error" && (
            <p role="alert" className="text-[15px] font-medium text-danger">
              {result.message}
            </p>
          )}
          {result.kind === "done" && (
            <div className="flex flex-col gap-3">
              <p className="flex items-center gap-1.5 text-[15px] font-semibold" role="status">
                {result.transparent ? (
                  <>
                    <GelTick size={18} className="text-ink-aqua" /> Background removed
                  </>
                ) : (
                  <span className="text-danger">That still has its background. Press and hold the item until it lights up, then tap Copy Subject.</span>
                )}
              </p>
              <p className="tabular text-[13px] text-muted">
                Transparent: {result.transparent ? "yes" : "no"} · {result.width} × {result.height} px
              </p>
              <div className="grid grid-cols-2 gap-3">
                <figure className="flex flex-col gap-1">
                  {/* Checkerboard behind the cut-out so the see-through parts show. */}
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                  <img
                    src={result.cutoutUrl}
                    alt="The pasted cut-out"
                    className="aspect-[4/5] w-full rounded-control object-contain"
                    style={{ background: "repeating-conic-gradient(var(--surface-muted) 0 25%, var(--surface-raised) 0 50%) 0 0 / 16px 16px" }}
                  />
                  <figcaption className="text-center text-[13px] text-muted">Pasted</figcaption>
                </figure>
                {result.placedUrl && (
                  <figure className="flex flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                    <img src={result.placedUrl} alt="The item placed on a background" className="aspect-[4/5] w-full rounded-control object-cover" />
                    <figcaption className="text-center text-[13px] text-muted">On a background</figcaption>
                  </figure>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
