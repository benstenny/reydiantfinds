"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeftIcon } from "@/components/icons";
import { Chips } from "@/components/ui/chips";
import { chipClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { loadShopBackground } from "@/lib/photos/background-store";
import {
  MAX_ITEM_WIDTH,
  MIN_ITEM_WIDTH,
  PHOTO_SHAPES,
  autoPlacement,
  bottomPlacement,
  cutoutScale,
  describeLook,
  fitPlacement,
  frameToCutout,
  type Placement,
  type PhotoShape,
  type Point,
  type Shadow,
} from "@/lib/photos/editor";
import { NOT_SAVED_CUT_OUT, PasteProblem, readClipboardCutout, readCutout, type Cutout } from "@/lib/photos/paste";
import { canvasToJpegFile, placeOnBackground, type Background } from "@/lib/photos/render";
import { SHOP_BACKGROUND, SHOP_LOOK } from "@/lib/photos/shop-background";
import { brushSegment, copyCanvas } from "@/lib/photos/brush";
import { PlacementCanvas, type CanvasTool } from "./placement-canvas";

/** Undo keeps the last few strokes (each is a full copy of the cut-out, so not too many). */
const MAX_UNDO = 6;
const TOOL_OPTIONS = [
  { value: "move", label: "Move" },
  { value: "erase", label: "Erase" },
  { value: "restore", label: "Restore" },
];

type Props = {
  /** The photo she just took or picked. */
  file: File;
  /** "Front", "Back" or "Styled". */
  label: string;
  /** The finished photo (or the original, if she skips the background). */
  onUse: (file: File) => void;
  onCancel: () => void;
};

/** A saved photo is a JPEG, which can't be see-through: with no background, it's on white. */
const NO_BACKGROUND_FILL: Background = { color: "#ffffff" };

const SHAPE_OPTIONS = (Object.keys(PHOTO_SHAPES) as PhotoShape[]).map((s) => ({ value: s, label: PHOTO_SHAPES[s].label }));
/** Shop: the one from Settings. Custom: a picture she picks for this photo only. */
type BackgroundMode = "shop" | "custom" | "none";
const BACKGROUND_OPTIONS = [
  { value: "shop", label: "Shop background" },
  { value: "custom", label: "Custom" },
  { value: "none", label: "None" },
];
const SHADOW_OPTIONS = [
  { value: "on", label: "Drop shadow" },
  { value: "off", label: "None" },
];

/**
 * Full screen, over the item form. Step 1: the photo large, so she can press and hold the item
 * and tap Copy Subject, then Paste cut-out (or use the photo as it is). Step 2: the editing page,
 * like Canva: the cut-out on its own, then "Auto adjust" puts it on the shop background in the
 * shop look; she can still move, resize, turn and shadow it. "Use photo" hands the JPEG to the tile.
 */
export function PhotoEditor({ file, label, onUse, onCancel }: Props) {
  const [photoUrl] = useState(() => URL.createObjectURL(file));
  const [cutout, setCutout] = useState<Cutout | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shopBackground, setShopBackground] = useState<Background>({ color: SHOP_BACKGROUND.color });
  const [backgroundMode, setBackgroundMode] = useState<BackgroundMode>("none");
  const [customBackground, setCustomBackground] = useState<Background | null>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const cutoutInputRef = useRef<HTMLInputElement>(null);
  // Touch-up brush: the untouched cut-out (for Restore), Undo snapshots, and a counter that
  // tells the canvas to redraw after the brush paints the cut-out in place.
  const [tool, setTool] = useState<CanvasTool>("move");
  const [brushRadius, setBrushRadius] = useState(36);
  const [revision, setRevision] = useState(0);
  const [undoCount, setUndoCount] = useState(0);
  const originalRef = useRef<HTMLCanvasElement | null>(null);
  const undoRef = useRef<ImageData[]>([]);
  const [shape, setShape] = useState<PhotoShape>(SHOP_LOOK.shape);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [shadow, setShadow] = useState<Shadow>({ ...SHOP_LOOK.shadow, on: false });
  const frame = PHOTO_SHAPES[shape];
  const background = backgroundMode === "shop" ? shopBackground : backgroundMode === "custom" ? customBackground : null;

  useEffect(() => () => URL.revokeObjectURL(photoUrl), [photoUrl]);
  useEffect(() => void loadShopBackground().then(setShopBackground), []);

  // Full screen: stop the form behind from scrolling.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  /** Auto adjust: the shop background, with the shop look (shape, size, position, shadow). */
  function autoAdjust(target: Cutout) {
    setShape(SHOP_LOOK.shape);
    setShadow(SHOP_LOOK.shadow);
    setPlacement(autoPlacement(target.bounds, SHOP_LOOK));
    // Keeps her custom picture if she chose one; otherwise the shop background.
    setBackgroundMode(backgroundMode === "custom" && customBackground ? "custom" : "shop");
  }

  /** A custom background for this photo only (Settings changes the shop one). */
  async function pickCustomBackground(picked: File | undefined) {
    if (customInputRef.current) customInputRef.current.value = "";
    if (!picked) return;
    try {
      const image = await createImageBitmap(picked);
      setCustomBackground({ image, width: image.width, height: image.height });
      setBackgroundMode("custom");
      setProblem(null);
    } catch {
      setProblem("Couldn't open that picture. Try a different one.");
    }
  }

  function chooseBackground(mode: BackgroundMode) {
    setBackgroundMode(mode);
    // First time on Custom: ask for the picture straight away.
    if (mode === "custom" && !customBackground) customInputRef.current?.click();
  }

  /** A fresh paste: the cut-out on its own, fitted, ready to edit. */
  function start(next: Cutout) {
    setCutout(next);
    setPlacement(fitPlacement(next.bounds, frame));
    setShadow((s) => ({ ...s, on: false }));
    setBackgroundMode("none");
    setProblem(null);
    originalRef.current = copyCanvas(next.canvas);
    undoRef.current = [];
    setUndoCount(0);
    setTool("move");
  }

  /** Before each brush stroke: remember the cut-out, so Undo can bring it back. */
  function brushStart() {
    const ctx = cutout?.canvas.getContext("2d");
    if (!cutout || !ctx) return;
    undoRef.current = [...undoRef.current, ctx.getImageData(0, 0, cutout.canvas.width, cutout.canvas.height)].slice(-MAX_UNDO);
    setUndoCount(undoRef.current.length);
  }

  /** One brush segment, from finished-photo pixels to the cut-out's own pixels. */
  function brush(from: Point, to: Point) {
    if (!cutout || !placement || !originalRef.current || tool === "move") return;
    const a = frameToCutout(from, cutout.bounds, placement, frame);
    const b = frameToCutout(to, cutout.bounds, placement, frame);
    const radius = brushRadius * cutoutScale(cutout.bounds, placement, frame);
    brushSegment(cutout.canvas, originalRef.current, a, b, radius, tool);
    setRevision((r) => r + 1);
  }

  function undoBrush() {
    const last = undoRef.current.at(-1);
    if (!cutout || !last) return;
    cutout.canvas.getContext("2d")?.putImageData(last, 0, 0);
    undoRef.current = undoRef.current.slice(0, -1);
    setUndoCount(undoRef.current.length);
    setRevision((r) => r + 1);
  }

  async function paste(read: () => Promise<Cutout>) {
    setBusy(true);
    setProblem(null);
    try {
      start(await read());
    } catch (err) {
      setProblem(err instanceof PasteProblem ? err.message : "Couldn't paste. Copy the item again, then try once more.");
    } finally {
      setBusy(false);
    }
  }

  /** A cut-out saved from the Photos app (hold the item, Share, Save Image): no clipboard needed. */
  function chooseCutout(picked: File | undefined) {
    if (cutoutInputRef.current) cutoutInputRef.current.value = "";
    if (picked) void paste(() => readCutout(picked, NOT_SAVED_CUT_OUT));
  }

  // On a computer: Ctrl+V / Cmd+V a cut-out PNG.
  useEffect(() => {
    if (cutout) return;
    const onPaste = (e: ClipboardEvent) => {
      const pasted = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!pasted) return;
      e.preventDefault();
      void paste(() => readCutout(pasted));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- paste only uses state setters and `frame`
  }, [cutout, frame]);

  /** The finished photo as a JPEG (synchronous, see canvasToJpegFile). */
  function finishedPhoto(): File | null {
    if (!cutout || !placement) return null;
    const photo = placeOnBackground(cutout.canvas, cutout.bounds, background ?? NO_BACKGROUND_FILL, frame, placement, shadow);
    return canvasToJpegFile(photo, `${label.toLowerCase()}.jpg`);
  }

  /** Phones that can share files: Use photo also opens Save Image, so the photo lands in the camera roll. */
  const canSaveToPhone = typeof navigator !== "undefined" && typeof navigator.canShare === "function";

  /** The finished JPEG, or null after showing a problem. */
  function makePhoto(): File | null {
    setProblem(null);
    try {
      const photo = finishedPhoto();
      if (photo) return photo;
    } catch {
      // Falls through to the problem below.
    }
    setProblem("Couldn't make the photo. Try once more.");
    return null;
  }

  /**
   * Adds the photo to the item. On iPhone it first opens the share sheet, where Save Image puts it in
   * the camera roll. The sheet must open straight from the tap, so the JPEG is made synchronously.
   * Closing the sheet without saving still uses the photo.
   */
  async function usePhoto() {
    const photo = makePhoto();
    if (!photo) return;
    setBusy(true);
    if (navigator.canShare?.({ files: [photo] })) {
      try {
        await navigator.share({ files: [photo] });
      } catch {
        // Closing the sheet (or a failed share) shouldn't stop the photo being used.
      }
    }
    onUse(photo);
  }

  /** Computer: downloads a copy. */
  function downloadPhoto() {
    const photo = makePhoto();
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    Object.assign(document.createElement("a"), { href: url, download: photo.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const editing = cutout && placement;
  const setShadowPart = (patch: Partial<Shadow>) => setShadow((s) => ({ ...s, ...patch }));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${label} photo`}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-bg pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+16px)]"
    >
      <header className="sticky top-0 z-10 flex min-h-touch items-center justify-between gap-2 bg-bar-glass px-2 backdrop-blur-md">
        <button
          type="button"
          onClick={editing ? () => setCutout(null) : onCancel}
          className="flex min-h-touch items-center gap-1 px-2 text-[17px] font-semibold text-ink-violet"
        >
          {editing ? (
            <>
              <ChevronLeftIcon size={22} /> Back
            </>
          ) : (
            "Cancel"
          )}
        </button>
        <h2 className="text-[17px] font-bold">{label} photo</h2>
        <span className="w-[72px]" aria-hidden />
      </header>

      <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col gap-5 px-gutter pt-3">
        {!editing ? (
          <>
            {/* Edge to edge and as tall as fits, so the clothing is easy to hold and iPhone has more to work with. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- a real <img> is what iPhone's Copy Subject works on */}
            <img
              src={photoUrl}
              alt={`Your ${label.toLowerCase()} photo`}
              className="-mx-gutter h-auto max-h-[62dvh] w-[calc(100%+2*var(--spacing-gutter))] max-w-none object-contain"
            />
            <div className="flex flex-col gap-1">
              <p className="text-[15px] text-pretty">
                <b>To remove the background:</b> press and hold the item until it lights up, tap <b>Copy Subject</b>, then tap Paste cut-out.
              </p>
              <p className="text-[13px] text-pretty text-muted">
                No Copy Subject? Open the photo in the Photos app instead, hold the item and tap Copy, then come back and tap Paste cut-out.
                Or tap Share, then Save Image, and use Choose cut-out.
              </p>
            </div>
            {problem && (
              <p role="alert" className="text-[15px] font-medium text-danger">
                {problem}
              </p>
            )}
            <div className="mt-auto flex flex-col gap-3">
              <button type="button" onClick={() => paste(readClipboardCutout)} disabled={busy} className={primaryButtonClass}>
                {busy ? "Pasting…" : "Paste cut-out"}
              </button>
              <input ref={cutoutInputRef} type="file" accept="image/png,image/*" className="sr-only" onChange={(e) => chooseCutout(e.target.files?.[0])} />
              <button type="button" onClick={() => cutoutInputRef.current?.click()} disabled={busy} className={secondaryButtonClass}>
                Choose cut-out
              </button>
              <button type="button" onClick={() => onUse(file)} disabled={busy} className={secondaryButtonClass}>
                Use photo as it is
              </button>
            </div>
          </>
        ) : (
          <>
            <PlacementCanvas
              cutout={cutout.canvas}
              bounds={cutout.bounds}
              background={background}
              frame={frame}
              placement={placement}
              shadow={shadow}
              onChange={setPlacement}
              tool={tool}
              brushRadius={brushRadius}
              onBrushStart={brushStart}
              onBrush={brush}
              revision={revision}
            />
            <p className="-mt-2 text-center text-[13px] text-muted">
              {tool === "move"
                ? "Drag to move · pinch to resize and turn"
                : tool === "erase"
                  ? "Paint over leftover bits to erase them"
                  : "Paint over erased parts to bring them back"}
            </p>

            {/* Touch-up: erase leftover bits (hanger, stand, old background) or bring them back. */}
            <div className="flex flex-col gap-2">
              <Chips
                key={`tool-${tool}`}
                name="photo-tool"
                label="Touch up"
                options={TOOL_OPTIONS}
                defaultValue={tool}
                onChange={(v) => setTool(v as CanvasTool)}
              />
              {tool !== "move" && (
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <Slider id="brush-size" label="Brush size" value={brushRadius} min={8} max={120} onChange={setBrushRadius} />
                  </div>
                  <button type="button" onClick={undoBrush} disabled={undoCount === 0} className={`${chipClass} mb-0.5 disabled:opacity-50`}>
                    Undo
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <button type="button" onClick={() => autoAdjust(cutout)} className={secondaryButtonClass}>
                Auto adjust
              </button>
              <p className="text-center text-[13px] text-muted">Puts it on the shop background, sized and centred, with a soft shadow.</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <ToolButton onClick={() => setPlacement(fitPlacement(cutout.bounds, frame))}>Fit</ToolButton>
              <ToolButton onClick={() => setPlacement({ ...placement, cx: 0.5, cy: 0.5 })}>Centre</ToolButton>
              <ToolButton onClick={() => setPlacement(bottomPlacement(cutout.bounds, placement, frame))}>Bottom</ToolButton>
              <ToolButton onClick={() => setPlacement({ ...placement, rotation: 0 })}>Straighten</ToolButton>
            </div>

            <Slider
              id="item-width"
              label="Size"
              value={Math.round(placement.width * 100)}
              min={MIN_ITEM_WIDTH * 100}
              max={MAX_ITEM_WIDTH * 100}
              unit="%"
              onChange={(v) => setPlacement({ ...placement, width: v / 100 })}
            />
            <Slider id="item-rotation" label="Turn" value={Math.round(placement.rotation)} min={-180} max={180} unit="°" onChange={(v) => setPlacement({ ...placement, rotation: v })} />

            {/* Keyed by their value, so Auto adjust updates the chips too. */}
            <div className="flex flex-col gap-2">
              <Chips
                key={`bg-${backgroundMode}`}
                name="photo-background"
                label="Background"
                options={BACKGROUND_OPTIONS}
                defaultValue={backgroundMode}
                onChange={(v) => chooseBackground(v as BackgroundMode)}
              />
              <input ref={customInputRef} type="file" accept="image/*" className="sr-only" onChange={(e) => pickCustomBackground(e.target.files?.[0])} />
              {backgroundMode === "custom" && (
                <button type="button" onClick={() => customInputRef.current?.click()} className={`${chipClass} w-fit`}>
                  {customBackground ? "Change picture" : "Upload a picture"}
                </button>
              )}
            </div>

            <Chips
              key={`shape-${shape}`}
              name="photo-shape"
              label="Shape"
              options={SHAPE_OPTIONS}
              defaultValue={shape}
              onChange={(v) => {
                const next = v as PhotoShape;
                setShape(next);
                setPlacement(fitPlacement(cutout.bounds, PHOTO_SHAPES[next]));
              }}
            />

            <Chips
              key={`shadow-${shadow.on}`}
              name="photo-shadow"
              label="Shadow"
              options={SHADOW_OPTIONS}
              defaultValue={shadow.on ? "on" : "off"}
              onChange={(v) => setShadowPart({ on: v === "on" })}
            />
            {shadow.on && (
              <div className="-mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                <Slider id="shadow-offset" label="Offset" value={shadow.offset} min={0} max={100} onChange={(v) => setShadowPart({ offset: v })} />
                <Slider id="shadow-direction" label="Direction" value={shadow.direction} min={-180} max={180} unit="°" onChange={(v) => setShadowPart({ direction: v })} />
                <Slider id="shadow-blur" label="Blur" value={shadow.blur} min={0} max={100} onChange={(v) => setShadowPart({ blur: v })} />
                <Slider id="shadow-transparency" label="Transparency" value={shadow.transparency} min={0} max={100} onChange={(v) => setShadowPart({ transparency: v })} />
              </div>
            )}

            <p className="tabular text-center text-[13px] text-muted">{describeLook(shape, placement, shadow)}</p>
            {!background && <p className="text-center text-[13px] text-muted">No background yet: it saves on white.</p>}
            {problem && (
              <p role="alert" className="text-[15px] font-medium text-danger">
                {problem}
              </p>
            )}
            <div className="mt-auto flex flex-col gap-3">
              <button type="button" onClick={usePhoto} disabled={busy} className={primaryButtonClass}>
                {busy ? "Saving…" : "Use photo"}
              </button>
              {canSaveToPhone ? (
                <p className="-mt-1 text-center text-[13px] text-muted">Then tap Save Image to keep a copy in your camera roll.</p>
              ) : (
                <button type="button" onClick={downloadPhoto} disabled={busy} className={secondaryButtonClass}>
                  Download a copy
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

function ToolButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={chipClass}>
      {children}
    </button>
  );
}

function Slider(props: { id: string; label: string; value: number; min: number; max: number; unit?: string; onChange: (value: number) => void }) {
  return (
    <div className="flex flex-col">
      <label htmlFor={props.id} className={`${labelClass} flex justify-between`}>
        {props.label}
        <span className="tabular font-semibold text-muted">
          {props.value}
          {props.unit}
        </span>
      </label>
      <input
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="h-11 w-full accent-accent"
      />
    </div>
  );
}
