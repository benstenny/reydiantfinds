/**
 * Browser only. The shop photo background she can change in Settings > Photo background.
 *
 * Her own picture is kept in the private `item-photos` bucket under `settings/`, named
 * `photo-background-<id>.<ext>`; the newest one wins and older ones are deleted. No database
 * column: the bucket's existing rules already let the logged-in admin read and write it.
 * Without one, the original in `public/` (SHOP_BACKGROUND) is used.
 */
import { compressPhoto } from "@/lib/photo";
import { uuid } from "@/lib/photo-upload";
import { createClient } from "@/lib/supabase/client";
import type { Background } from "./render";
import { SHOP_BACKGROUND } from "./shop-background";

const BUCKET = "item-photos";
const FOLDER = "settings";
const PREFIX = "photo-background-";

/** Her uploaded backgrounds, newest first. */
async function listCustom(): Promise<string[]> {
  const { data, error } = await createClient()
    .storage.from(BUCKET)
    .list(FOLDER, { search: PREFIX, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  return (data ?? []).filter((f) => f.name.startsWith(PREFIX)).map((f) => `${FOLDER}/${f.name}`);
}

/** A URL for the background to show or draw: hers if she's uploaded one, otherwise the original. */
export async function shopBackgroundUrl(): Promise<{ url: string | null; custom: boolean }> {
  try {
    const [newest] = await listCustom();
    if (newest) {
      const { data } = await createClient().storage.from(BUCKET).createSignedUrl(newest, 60 * 60);
      if (data?.signedUrl) return { url: data.signedUrl, custom: true };
    }
  } catch {
    // Offline or not allowed: fall back to the original.
  }
  return { url: SHOP_BACKGROUND.image, custom: false };
}

let cached: Promise<Background> | null = null;

/** The background the photo editor draws on, loaded once per visit. */
export function loadShopBackground(): Promise<Background> {
  const plain: Background = { color: SHOP_BACKGROUND.color };
  cached ??= shopBackgroundUrl()
    .then(async ({ url }) => {
      if (!url) return plain;
      const response = await fetch(url);
      if (!response.ok) throw new Error("missing");
      const image = await createImageBitmap(await response.blob());
      return { image, width: image.width, height: image.height } satisfies Background;
    })
    .catch(() => {
      cached = null;
      return plain;
    });
  return cached;
}

/** Saves a new background picture (shrunk like item photos) and removes the older ones. */
export async function uploadShopBackground(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't a picture.");
  const older = await listCustom().catch(() => []);
  const { blob, extension } = await compressPhoto(file);
  const path = `${FOLDER}/${PREFIX}${uuid()}.${extension}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: extension === "webp" ? "image/webp" : "image/jpeg",
    upsert: false,
  });
  if (error) throw new Error("The background didn't upload. Check your connection and try again.");
  if (older.length) await supabase.storage.from(BUCKET).remove(older);
  cached = null;
}

/** Goes back to the original background. */
export async function resetShopBackground(): Promise<void> {
  const older = await listCustom();
  if (older.length) {
    const { error } = await createClient().storage.from(BUCKET).remove(older);
    if (error) throw new Error("Couldn't change it back. Check your connection and try again.");
  }
  cached = null;
}
