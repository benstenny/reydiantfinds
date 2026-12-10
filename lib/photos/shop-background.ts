/**
 * The shop's photo style, in one place: the background every edited photo sits on, and the
 * standard look "Auto edit" applies. All her photos match, and changing the style later is an
 * edit here.
 */
import { DEFAULT_SHADOW, type Look } from "./editor";

/**
 * The original background: her pastel holographic picture, `public/photo-background.jpg`. It fills
 * the photo and is cropped (never stretched) to the photo's shape. She can swap in her own picture
 * in Settings > Photo background (see background-store.ts); "Use the original" comes back here.
 * Set `image: null` for a plain `color` instead; `color` also shows while the picture loads.
 */
export const SHOP_BACKGROUND: { image: string | null; color: string } = {
  image: "/photo-background.jpg",
  color: "#eeedf8", // pale lavender from the picture, shown while it loads
};

/**
 * What "Auto edit" does: tall 4:5 photo, the item as big as fits with 8% empty around it,
 * centred, soft shadow. When she settles on a look in the editor, copy its summary line here
 * (anchor "bottom" stands the item on the bottom edge; shadow numbers match the editor's sliders).
 */
export const SHOP_LOOK: Look = {
  shape: "tall",
  margin: 0.08,
  anchor: "center",
  shadow: DEFAULT_SHADOW,
};
