/**
 * The photo editor's maths, Canva style: where the item sits on the background (move, resize,
 * rotate, snap to the centre), and the drop shadow. Pure functions, so they're tested; drawing
 * happens in `placeOnBackground` (cutout.ts).
 */
import { DEFAULT_LAYOUT, fitSubject, type Rect } from "./cutout";

/** The finished photo's size in pixels. */
export type Frame = { width: number; height: number };

/** The photo shapes she can pick. 4:5 is Depop's tall photo and matches the app's photo tiles. */
export const PHOTO_SHAPES = {
  tall: { width: 1200, height: 1500, label: "Tall (4:5)" },
  square: { width: 1500, height: 1500, label: "Square" },
} as const;
export type PhotoShape = keyof typeof PHOTO_SHAPES;

/**
 * Where the item sits, like Canva's Position panel, as shares of the frame so it keeps its place
 * when the shape changes: its centre (cx across, cy down), its width, and its rotation in degrees.
 */
export type Placement = { cx: number; cy: number; width: number; rotation: number };

export const MIN_ITEM_WIDTH = 0.1;
export const MAX_ITEM_WIDTH = 1.5;

/** Empty space kept above/below the item by "Fit" and "Bottom" (8% of the frame, like DEFAULT_LAYOUT). */
const EDGE = DEFAULT_LAYOUT.padding;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const round = (v: number, places = 4) => Math.round(v * 10 ** places) / 10 ** places;

/** Keeps an angle between -180 and 180 degrees. */
export function normalizeAngle(deg: number): number {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
}

/** The item's height as a share of the frame's height, for a given placement. */
function heightShare(bounds: Rect, p: Placement, frame: Frame): number {
  return (p.width * frame.width * (bounds.height / bounds.width)) / frame.height;
}

/** The starting placement: as big as fits inside an 8% margin, centred, straight. */
export function fitPlacement(bounds: Rect, frame: Frame): Placement {
  const r = fitSubject(bounds, { ...DEFAULT_LAYOUT, ...frame, anchor: "center" });
  return { cx: 0.5, cy: 0.5, width: round(r.width / frame.width), rotation: 0 };
}

/** Centre it across and stand it on the bottom margin, keeping its size and angle. */
export function bottomPlacement(bounds: Rect, p: Placement, frame: Frame, margin = EDGE): Placement {
  return { ...p, cx: 0.5, cy: round(1 - margin - heightShare(bounds, p, frame) / 2) };
}

/**
 * The shop's standard look, applied by "Auto edit": photo shape, the empty margin kept around
 * the item (0.08 = 8% each side), centred or standing on the bottom, and the shadow.
 * The shop's own look is set in lib/photos/shop-background.ts.
 */
export type Look = { shape: PhotoShape; margin: number; anchor: "center" | "bottom"; shadow: Shadow };

/** Where "Auto edit" puts the item: as big as fits inside the look's margin, straight. */
export function autoPlacement(bounds: Rect, look: Look): Placement {
  const frame = PHOTO_SHAPES[look.shape];
  const margin = clamp(look.margin, 0, 0.45);
  const r = fitSubject(bounds, { ...DEFAULT_LAYOUT, ...frame, padding: margin, anchor: "center" });
  const centred: Placement = { cx: 0.5, cy: 0.5, width: round(r.width / frame.width), rotation: 0 };
  return look.anchor === "bottom" ? bottomPlacement(bounds, centred, frame, margin) : centred;
}

/** The item's box in output pixels, before rotation (it rotates around the box's centre). */
export function placementRect(bounds: Rect, p: Placement, frame: Frame): Rect {
  const width = p.width * frame.width;
  const height = width * (bounds.height / bounds.width);
  return { x: p.cx * frame.width - width / 2, y: p.cy * frame.height - height / 2, width, height };
}

export type Point = { x: number; y: number };

/** How many cut-out pixels one finished-photo pixel covers (for the brush size). */
export function cutoutScale(bounds: Rect, p: Placement, frame: Frame): number {
  return bounds.width / (p.width * frame.width);
}

/**
 * Where a point on the finished photo lands on the cut-out, undoing the move, resize and turn,
 * so the Erase and Restore brushes paint the right pixels.
 */
export function frameToCutout(point: Point, bounds: Rect, p: Placement, frame: Frame): Point {
  const dest = placementRect(bounds, p, frame);
  const dx = point.x - (dest.x + dest.width / 2);
  const dy = point.y - (dest.y + dest.height / 2);
  const a = (-p.rotation * Math.PI) / 180;
  const localX = dx * Math.cos(a) - dy * Math.sin(a);
  const localY = dx * Math.sin(a) + dy * Math.cos(a);
  const scale = cutoutScale(bounds, p, frame);
  return { x: bounds.x + (localX + dest.width / 2) * scale, y: bounds.y + (localY + dest.height / 2) * scale };
}

/**
 * One step of a gesture: move by (dx, dy) output pixels, grow by `scale` (1 = same size) and turn
 * by `rotate` degrees. The centre stays on the frame and the size stays within limits.
 */
export function transformPlacement(
  p: Placement,
  step: { dx?: number; dy?: number; scale?: number; rotate?: number },
  frame: Frame,
): Placement {
  return {
    cx: clamp(p.cx + (step.dx ?? 0) / frame.width, 0, 1),
    cy: clamp(p.cy + (step.dy ?? 0) / frame.height, 0, 1),
    width: clamp(p.width * (step.scale ?? 1), MIN_ITEM_WIDTH, MAX_ITEM_WIDTH),
    rotation: normalizeAngle(p.rotation + (step.rotate ?? 0)),
  };
}

/** How close (share of the frame, degrees) the item has to be before it snaps, like Canva's guides. */
export const SNAP_DISTANCE = 0.015;
export const SNAP_ANGLE = 3;

export type Guides = { vertical: boolean; horizontal: boolean; straight: boolean };

/** Snaps the item to the centre lines and to straight when it's close, and says which guides to show. */
export function snapPlacement(p: Placement): { placement: Placement; guides: Guides } {
  const vertical = Math.abs(p.cx - 0.5) <= SNAP_DISTANCE;
  const horizontal = Math.abs(p.cy - 0.5) <= SNAP_DISTANCE;
  const straight = p.rotation !== 0 && Math.abs(p.rotation) <= SNAP_ANGLE;
  return {
    placement: {
      ...p,
      cx: vertical ? 0.5 : p.cx,
      cy: horizontal ? 0.5 : p.cy,
      rotation: straight || p.rotation === 0 ? 0 : p.rotation,
    },
    guides: { vertical, horizontal, straight },
  };
}

/**
 * Drop shadow, with Canva's controls: offset (how far, 0–100), direction (degrees, 0 = right,
 * 90 = straight down), blur (0–100) and transparency (0–100, 100 = invisible).
 */
export type Shadow = { on: boolean; offset: number; direction: number; blur: number; transparency: number };

/** A soft shadow just under the item, the same look the first test screen used. */
export const DEFAULT_SHADOW: Shadow = { on: true, offset: 15, direction: 90, blur: 50, transparency: 78 };

/** The shadow in canvas terms (pixels and opacity) for this frame size, or null when it's off. */
export function shadowPixels(s: Shadow, frame: Frame): { offsetX: number; offsetY: number; blur: number; alpha: number } | null {
  const alpha = round(1 - clamp(s.transparency, 0, 100) / 100, 2);
  if (!s.on || alpha <= 0) return null;
  const distance = (clamp(s.offset, 0, 100) / 100) * 0.08 * frame.width;
  const angle = (s.direction * Math.PI) / 180;
  return {
    offsetX: Math.round(Math.cos(angle) * distance) || 0,
    offsetY: Math.round(Math.sin(angle) * distance) || 0,
    blur: Math.round((clamp(s.blur, 0, 100) / 100) * 0.06 * frame.width),
    alpha,
  };
}

/** One line describing the look, so a favourite can be made the standard later. */
export function describeLook(shape: PhotoShape, p: Placement, s: Shadow): string {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return [
    PHOTO_SHAPES[shape].label,
    `width ${pct(p.width)}`,
    `at ${pct(p.cx)} across, ${pct(p.cy)} down`,
    p.rotation ? `turned ${Math.round(p.rotation)}°` : "straight",
    s.on ? `shadow ${s.offset}/${s.direction}°/${s.blur}/${s.transparency}%` : "no shadow",
  ].join(" · ");
}
