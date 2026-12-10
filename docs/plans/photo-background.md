# Plan: guided background cut-out

Status: **Step 1 built** (test screen). **Step 2 waits on the owner's interview** with the seller.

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
1. She takes or picks a photo.
2. A "Remove background" screen shows the photo large: *"Press and hold the item until it lights up, then tap **Copy Subject**."* The first time, a short animation shows where to press.
3. She taps **Paste cutout**. iPhone shows its Paste bubble and she taps it.
4. The app checks the paste is see-through:
   - If it is, the app places the item on her background and shows the result. **Save** uploads it as the item's photo.
   - If not: *"That still has its background. Press and hold the item until it lights up, then tap Copy Subject."*
5. **Skip for now** keeps the original photo.

This needs iOS 16 or later (about iPhone XS and newer).

## Step 1: device test screen (done)
- **Settings > Try background cut-out (test)** opens `/settings/photo-test`.
  - `app/(app)/settings/photo-test/page.tsx` holds the page.
  - `components/photo-test/cutout-test.tsx` holds the screen.
  - It shows the photo as a real `<img>`, because Copy Subject only works on real images.
  - Paste uses `navigator.clipboard.read()`. On a desktop, Ctrl+V or Cmd+V works too.
  - It reports "Transparent: yes/no" and the size, and previews the cut-out on a checkerboard and on a background.
  - Nothing is saved.
- `lib/photos/cutout.ts` holds the logic:
  - `hasTransparency`, `subjectBounds` and `fitSubject`: pure functions, tested in `cutout.test.ts`.
  - `placeOnBackground`: the browser canvas composite.
  - `DEFAULT_LAYOUT`: 1200×1500 (4:5), 8% padding, centred, soft shadow.
- **To do at the interview:** open the installed home-screen app on her iPhone, go to Settings > Try background cut-out, then pick a photo, hold, Copy Subject and Paste. Note whether it says "Transparent: yes".
  - If Copy Subject doesn't appear inside the installed app, try the same page in Safari. If it works there, Step 2 needs the Safari fallback below.

## Step 2: full guided flow (after the interview)
- **Settings > Photos:**
  - Her background image, uploaded to the `item-photos` bucket.
  - Her layout preset: shape (square or 4:5), item size %, centred or standing on the bottom edge, shadow on or off.
  - Migration `0007_photo_background.sql` adds `photo_background_path` (text) and `photo_layout` (jsonb) to `settings`.
- **Photo slot flow** in `components/item-form/photo-picker.tsx`:
  - After a photo is taken or picked, a "Remove background" sheet opens, with the steps from "How it works for her".
  - **Paste cutout** calls `placeOnBackground` with her background and layout, then shows a preview.
  - **Save** uploads with the existing `uploadItemPhoto` (`lib/photo-upload.ts`), which already compresses to about 1600px.
  - **Skip for now** keeps the original.
  - She can turn off the first-time animation.
- **Fallback** only if Step 1 shows Copy Subject fails in the installed app: a button that opens the photo in Safari for the cut-out, then back to Paste.
- Update the How to use page (`app/(app)/settings/help/page.tsx`), the README and DESIGN.md.
- Tests:
  - the layout preset schema (Zod);
  - `fitSubject` with her real preset;
  - the transparency check on a non-cut-out paste.

### Bring from the interview
- Her background image (or colour).
- 2 or 3 finished photos next to their originals, to match the size, position and shadow.
- Mannequin or flat lay.
- Her iPhone model and iOS version.
- The result of the Step 1 test on her phone.

## Picking this up on another computer
Chat history doesn't move between computers, but this file does.
1. Run `git pull` and `npm install`.
2. Ask Claude Code: "Read docs/plans/photo-background.md and continue with step 2."

If `npm test` fails with a rolldown "Cannot find native binding" error on Windows, run `npm install --no-save @rolldown/binding-win32-x64-msvc@<rolldown version>`. The lockfile is missing the Windows entry.
