# Plan: guided background cut-out

Status: **Built into the item photo tiles**, with a Canva-style editor. Waiting on her background picture and favourite look.

## Why
She photographs each item, cuts it out of its background, and places it on the same background every time. It's her tried-and-true routine, so all her photos match. Doing that by hand in another app is slow.

We chose this split:
- **Her iPhone does the cut-out.** It's free, on the device, and high quality.
- **The app guides her and composites the result.** It places the item on her standard background, at the same size and position, with the same shadow, every time.

There are no new libraries, no AI service and no per-photo cost.

Options we considered and set aside:
- **Canva Connect API round trip.** Canva's editor can't run inside the app, and fully automatic editing in Canva needs Canva Enterprise.
- **An in-app AI cut-out model.** It adds a 40–150 MB download and a new dependency, and the model licence needs checking.
- **Paid cut-out services.** They charge per photo.
- **Gemini image editing.** It can subtly change the item, which is risky when all sales are final.

## How it works for her
1. On the item, below the inventory photos (Front, Back, Styled: plain, no editor), she taps the **Listing** tile and takes or picks a photo, taps **From front photo** to start from the front, or taps **Edit** under a listing photo already there. Only the listing photo (`photo_listing_path`, migration 0007) opens the editor.
2. The photo opens large: *"Press and hold the item until it lights up, tap **Copy Subject**, then tap Paste cut-out."*
3. She taps **Paste cut-out**. iPhone shows its Paste bubble and she taps it.
4. The app checks the paste is see-through:
   - If it is, the editing page opens with the cut-out on its own (checkerboard). **Auto adjust** puts it on the shop
     background in the shop look (`SHOP_LOOK` in `lib/photos/shop-background.ts`: shape, margin, position, shadow).
     She can still drag, pinch, resize, turn and change the shadow, then taps **Use photo** and it uploads as that tile's photo.
   - If not: *"That still has its background. Press and hold the item until it lights up, then tap Copy Subject."*
5. **Use photo as it is** skips the background (for example, for the styled mannequin shot).
6. **Settings > Photo background** lets her choose her own background (saved in the photo bucket under `settings/`,
   see `lib/photos/background-store.ts`) or go back to the original (`public/photo-background.jpg`).

This needs iOS 16 or later (about iPhone XS and newer).

## What's built
- **Where:** the Listing photo tile on the add/edit item form (`components/item-form/photo-picker.tsx` with `editable`). Picking a photo opens
  `components/photos/photo-editor.tsx` full screen (in a portal, so the glass card behind can't trap it).
  - **Step 1:** the photo as a real `<img>` (Copy Subject only works on real images), then **Paste cut-out**
    (`navigator.clipboard.read()`, preferring `image/png`; Ctrl+V or Cmd+V on a computer), **Choose cut-out**
    (a see-through PNG saved from the Photos app: hold the item, Share, Save Image) or **Use photo as it is**.
    Copy Subject doesn't always appear in the browser, so the hint points to the Photos app, where it's reliable.
  - **Step 2, Canva-style editing** on `components/photos/placement-canvas.tsx`:
    - drag to move; pinch to resize and turn; snaps to the centre lines and to straight, with pink guides;
    - Fit, Centre, Bottom and Straighten buttons; Size and Turn sliders; shape (tall 4:5 or square);
    - drop shadow like Canva's: offset, direction, blur, transparency;
    - a one-line summary of the look, so a favourite can be made the default.
  - **Use photo** makes a 1200×1500 (or 1500×1500) JPEG; the tile uploads it with `uploadItemPhoto` as before.
- **Logic** (`lib/photos/`):
  - `cutout.ts`: `hasTransparency`, `subjectBounds`, `scaleToFit` (cut-outs are worked on at 2000px max, under
    iPhone Safari's canvas limit), `fitSubject`. Tested.
  - `editor.ts`: placement (move, resize, rotate, snap, Fit, Bottom), shadow maths, `describeLook`. Tested.
  - `paste.ts`: reading the pasted cut-out (browser only). `render.ts`: `placeOnBackground` (browser only).
- **Shop background:** her original in `public/photo-background.jpg` (set in `lib/photos/shop-background.ts`), or her own from Settings > Photo background. Was a plain colour until her picture was added as
  `public/photo-background.jpg` (then set `image` there). Every photo uses it, so they match; changing it later
  is replacing that file. No database change.

## Next
- Add her background picture (above).
- When she has a favourite look, make it the starting point: `fitPlacement` / `DEFAULT_SHADOW` in `editor.ts`
  (send the summary line from the editor).
- If the Photos-app route is still too fiddly: automatic background removal in the browser (a model of
  about 40-80 MB, one new dependency; check the model's licence allows a business).
- Later, only if she wants to change the background herself: a Settings > Photos upload and a `settings` column.

### Bring from the interview
- Her background image (or colour).
- 2 or 3 finished photos next to their originals, to match the size, position and shadow.
- Mannequin or flat lay.
- Her iPhone model and iOS version.

## Picking this up on another computer
Chat history doesn't move between computers, but this file does.
1. Run `git pull` and `npm install`.
2. Ask Claude Code: "Read docs/plans/photo-background.md and continue with step 2."

If `npm test` fails with a rolldown "Cannot find native binding" error on Windows, run `npm install --no-save @rolldown/binding-win32-x64-msvc@<rolldown version>`. The lockfile is missing the Windows entry.
