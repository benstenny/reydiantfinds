"use client";

import { useEffect, useRef, useState } from "react";
import type { Rect } from "@/lib/photos/cutout";
import { snapPlacement, transformPlacement, type Frame, type Guides, type Placement, type Point, type Shadow } from "@/lib/photos/editor";
import { placeOnBackground, type Background } from "@/lib/photos/render";

/** Move: drag and pinch the item. Erase / Restore: one finger paints with the brush. */
export type CanvasTool = "move" | "erase" | "restore";

type Props = {
  cutout: HTMLCanvasElement;
  bounds: Rect;
  /** null = no background yet: the see-through parts show a checkerboard. */
  background: Background | null;
  frame: Frame;
  placement: Placement;
  shadow: Shadow;
  /** Called when a drag or pinch ends, with the (snapped) new placement. */
  onChange: (placement: Placement) => void;
  tool: CanvasTool;
  /** Brush radius in finished-photo pixels. */
  brushRadius: number;
  /** Brush strokes, in finished-photo pixels: start (once per stroke), then each segment. */
  onBrushStart: () => void;
  onBrush: (from: Point, to: Point) => void;
  /** Goes up when the cut-out's pixels change (the brush paints the cut-out canvas in place). */
  revision: number;
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a: Point, b: Point) => (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI;

/**
 * The live photo, edited by hand like Canva: drag with one finger (or the mouse) to move, pinch
 * with two to resize and turn. Snaps to the centre lines and to straight, with pink guides.
 * With the Erase or Restore brush, one finger paints instead, and a circle shows the brush.
 */
export function PlacementCanvas({
  cutout,
  bounds,
  background,
  frame,
  placement,
  shadow,
  onChange,
  tool,
  brushRadius,
  onBrushStart,
  onBrush,
  revision,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());
  // The unsnapped placement during a gesture, so she can drag past a guide.
  const raw = useRef<Placement | null>(null);
  const [live, setLive] = useState<{ placement: Placement; guides: Guides } | null>(null);
  // Where the brush is while she paints (drawn as a circle, never saved).
  const [brushAt, setBrushAt] = useState<Point | null>(null);
  const shown = live?.placement ?? placement;
  const guides = live?.guides;
  const painting = tool !== "move";

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const photo = placeOnBackground(cutout, bounds, background, frame, shown, shadow);
      if (canvas.width !== frame.width) canvas.width = frame.width;
      if (canvas.height !== frame.height) canvas.height = frame.height;
      ctx.clearRect(0, 0, frame.width, frame.height);
      ctx.drawImage(photo, 0, 0);

      // Editor-only marks: never in the saved photo.
      const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim() || "#e0469c";
      if (brushAt) {
        ctx.lineWidth = Math.max(2, frame.width * 0.003);
        ctx.setLineDash([]);
        ctx.strokeStyle = "rgb(255 255 255 / 0.9)";
        ctx.beginPath();
        ctx.arc(brushAt.x, brushAt.y, brushRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.beginPath();
        ctx.arc(brushAt.x, brushAt.y, brushRadius + ctx.lineWidth, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (!guides || !(guides.vertical || guides.horizontal || guides.straight)) return;
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(2, frame.width * 0.004);
      ctx.setLineDash([frame.width * 0.02, frame.width * 0.012]);
      ctx.beginPath();
      if (guides.vertical || guides.straight) {
        ctx.moveTo(frame.width / 2, 0);
        ctx.lineTo(frame.width / 2, frame.height);
      }
      if (guides.horizontal) {
        ctx.moveTo(0, frame.height / 2);
        ctx.lineTo(frame.width, frame.height / 2);
      }
      ctx.stroke();
    });
    return () => cancelAnimationFrame(frameId);
  }, [cutout, bounds, background, frame, shown, shadow, guides, brushAt, brushRadius, revision]);

  /** A pointer's position in finished-photo pixels (the canvas is shown smaller than it is). */
  function toPhoto(e: React.PointerEvent): Point {
    const rect = canvasRef.current!.getBoundingClientRect();
    const k = frame.width / rect.width;
    return { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k };
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = toPhoto(e);
    if (painting) {
      // One finger paints; a second finger is ignored.
      if (pointers.current.size > 0) return;
      pointers.current.set(e.pointerId, at);
      onBrushStart();
      onBrush(at, at);
      setBrushAt(at);
      return;
    }
    pointers.current.set(e.pointerId, at);
    raw.current ??= placement;
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = toPhoto(e);
    if (painting) {
      onBrush(prev, next);
      pointers.current.set(e.pointerId, next);
      setBrushAt(next);
      return;
    }
    if (!raw.current) return;
    let step: Parameters<typeof transformPlacement>[1];
    const otherId = [...pointers.current.keys()].find((id) => id !== e.pointerId);
    const other = otherId === undefined ? undefined : pointers.current.get(otherId);
    if (other) {
      // Pinch: the gap between the fingers sets the size, their angle the rotation; the middle moves.
      const before = distance(prev, other);
      step = {
        dx: (next.x - prev.x) / 2,
        dy: (next.y - prev.y) / 2,
        scale: before > 0 ? distance(next, other) / before : 1,
        rotate: angle(next, other) - angle(prev, other),
      };
    } else {
      step = { dx: next.x - prev.x, dy: next.y - prev.y };
    }
    pointers.current.set(e.pointerId, next);
    raw.current = transformPlacement(raw.current, step, frame);
    setLive(snapPlacement(raw.current));
  }

  function onPointerEnd(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.delete(e.pointerId)) return;
    if (painting) {
      setBrushAt(null);
      return;
    }
    if (pointers.current.size > 0 || !raw.current) return;
    onChange(snapPlacement(raw.current).placement);
    raw.current = null;
    setLive(null);
  }

  return (
    <canvas
      ref={canvasRef}
      width={frame.width}
      height={frame.height}
      role="img"
      aria-label={
        painting
          ? `Your photo. Paint to ${tool === "erase" ? "erase bits of the item" : "bring back erased bits"}.`
          : "Your photo. Drag to move the item, pinch to resize and turn it."
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      className={`mx-auto block h-auto max-h-[52dvh] w-auto max-w-full touch-none rounded-control shadow-card select-none ${
        painting ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
      }`}
      style={
        background
          ? undefined
          : { background: "repeating-conic-gradient(var(--surface-muted) 0 25%, var(--surface-raised) 0 50%) 0 0 / 20px 20px" }
      }
    />
  );
}
