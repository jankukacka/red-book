# Red Book — Spec

Living document. Captures intent and big picture so each small slice is built with the next ones in mind.
Update it when a decision is made or changed. Keep it short.

## Vision

A digital diary of outdoor trips (mainly bikepacking). GPX tracks on a map, a diary text per track, and photos/videos tied to places along the way.

- **No backend.** Static client-side app (Cloudflare Pages). Diaries are shared as a single zip file plus a link to the app.
- **Create** a diary: import GPX, write text, add photos/videos, export a zip bundle.
- **View** a diary: open the zip, read the story, browse the map and media.
- **Many diaries at once**: open several bundles and see all trips overlaid. Navigate between them.

Typical diaries:
- Multi-day trip: one GPX per day, one entry per day.
- Collection ("Biking memories 2026"): many unrelated one-day rides in one diary.

## Concepts

| Concept | Meaning |
|---|---|
| **Diary** | One bundle (zip). Title, description, list of entries. Can be one trip or a loose collection. |
| **Entry** | One GPX track + one diary text + media. Ordered within the diary (default: by start time). |
| **Track** | Geometry from the GPX (with timestamps and elevation if present). Original GPX kept in the bundle. |
| **Media item** | Photo or video belonging to an entry. Has an optional position (lat/lon) and time. |
| **Embedded media** | Media referenced from the entry text. Shown as an inline thumbnail strip in the text. |
| **Map-only media** | Media not referenced in the text. Shown only as a marker on the map. |

All media of an entry (embedded or not) can appear on the map if it has a position.

## UI

Single app. Viewing and editing share the same layout. Editing = the viewer plus edit controls (WYSIWYG-ish), not a separate app.

```
+---------------------------+---------------------------+
|                           |  Diary title              |
|                           |                           |
|          MAP              |  Entry 1 — date, stats    |
|  tracks, media markers    |  text… [thumb][thumb]…    |
|                           |                           |
|                           |  Entry 2 — …              |
|                           |  (scrollable "book")      |
+---------------------------+---------------------------+
| RED BOOK                  status  Open Edit Export ✕  |
+-------------------------------------------------------+
```

A slim app bar spans the bottom of the page: name on the left, status and actions on the right.

- **Left half: map.** All tracks of the loaded diaries. Media with a position shown as markers. Click a marker → open the media in the lightbox.
- **Right half: book.** One continuous scrollable page, no paging. Book-like typography. One section per entry: heading, date, stats (distance, elevation gain, duration), then the text with embedded thumbnail strips.
- **Lightbox.** Click a thumbnail → full-size view, browse left/right through the entry's media, zoom photos, play videos.
- **Map ↔ book linking** (later slice): the entry currently scrolled into view is highlighted on the map. Clicking a track scrolls the book to its entry.
- **Book look:** a red notebook. Closed, the pane shows the cover with the diary title and description embossed in off-white at the golden section. Click (or scroll/swipe down) turns the cover and shows the dotted page, which sits on the red back board (wider red margin left and top) with a stack of sheet edges on its left.
- **Narrow screens:** map on top, book below. Not a priority, but don't block it.

## Bundle format (v1)

```
diary.zip
  manifest.json          # format, schemaVersion, diary metadata, entries
  entries/<entryId>.md   # entry text (Markdown)
  tracks/<entryId>.gpx   # original GPX
  media/<mediaId>.jpg    # photo, max 2560 px longest side
  thumbs/<mediaId>.jpg   # thumbnail, max 480 px
```

`manifest.json` as implemented (`src/lib/model/manifest.ts`):

```json
{
  "format": "red-book-diary",
  "schemaVersion": 1,
  "id": "sample-sumava-2024",
  "title": "Across Šumava",
  "description": "optional",
  "entries": [
    {
      "id": "day-1",
      "title": "optional, overrides GPX name",
      "track": "tracks/day-1.gpx",
      "text": "entries/day-1.md",
      "media": [
        {
          "id": "img-2034",
          "type": "photo",
          "file": "media/img-2034.jpg",
          "thumb": "thumbs/img-2034.jpg",
          "fileName": "IMG_2034.JPG",
          "width": 2560, "height": 1920,
          "time": "2024-06-14T09:12:44.000Z",
          "position": { "lat": 48.91, "lon": 13.88 },
          "placement": "gps"
        }
      ]
    }
  ]
}
```

- `placement` says how `position` was found: `gps` (EXIF), `time` (matched to the track) or `manual` (placed by hand on the map). An unknown value is dropped; the position still counts.
- Media fields other than `id`, `type`, `file` are optional. No `position` → the photo is not on the map. Media ids are unique across the whole diary.
- Unknown media `type` (e.g. `video` in a newer bundle) is skipped with a warning, not rejected. A missing `thumb` is generated on the fly.

- Validated on load (valibot). Unknown fields are ignored, so v1 can gain optional fields without a version bump. A higher `schemaVersion` than the app knows is rejected with "update the app".
- File locations are explicit paths in the manifest, not derived from ids, so hand-made bundles can keep original file names. Paths must be relative, with no `..`.
- Entries appear in manifest order. The author decides the order.
- The zip may wrap everything in one top-level folder (what "Compress folder" produces).
- A missing or broken track skips that entry with a warning, not the whole diary. Missing text → entry without text.
- Size limits on read: manifest and text 1 MB each, GPX 100 MB.
- `samples/demo-diary/` is a reference bundle (synthetic tracks), covered by a test.
- Media is placed in the text using Markdown image syntax with a media scheme: `![caption](media:<mediaId>)`. Consecutive images render as one thumbnail strip.
- Position and time of each media item are stored in the manifest. They are computed at import (EXIF GPS, or timestamp matched to the track) and can be overridden by the user. The viewer does not recompute them.
- Anchor things by time or coordinates, never by an index into the track points. That way re-simplifying or replacing a GPX doesn't break anything.
- Media in the zip is stored without compression (it's already compressed). Zip64 for large bundles.
- Simplified geometry and stats may be precomputed into the manifest later for speed. The original GPX stays the source of truth.

## Tech stack

- Vite + TypeScript + Svelte 5 (plain SPA, no SvelteKit).
- MapLibre GL JS. Tiles: OpenFreeMap (no API key). Tile source kept configurable.
- Own small GPX parser (`src/lib/model/gpx.ts`) and stats (haversine, elevation with a noise threshold). Turf.js when we need nearest point / simplify.
- `@zip.js/zip.js` (lazy read and streaming write of large zips).
- `libheif-js` (WebAssembly build) for HEIC on non-Safari browsers (lazy-loaded).
- `exifr` (photo GPS and time). Thumbnails and export resize via `createImageBitmap` + `OffscreenCanvas` (main thread for now, 3 at a time; move to a worker if it gets sluggish).
- `markdown-it` + DOMPurify. Bundles from others are untrusted, so always sanitize.
- IndexedDB (via `idb-keyval`) for the autosaved diary, Blobs included. No OPFS for now.
- Vitest (unit), Playwright (e2e, later).

- `aws4fetch` (tiny SigV4 signer) for S3-compatible storage.

Libraries are added when the slice that needs them is built, not up front.

## Roadmap (slices)

Each slice is small and usable on its own. Order may change. Mark done slices with ✅.

0. ✅ **Scaffold.** Vite/Svelte/TS, split layout shell (map | book), this spec.
1. ✅ **GPX on the map.** Open one or more GPX files directly (no bundle yet). Draw the tracks, fit the bounds, list the entries in the book panel with date and stats.
2. ✅ **Bundle v1, read.** Manifest schema + validation, open a zip, render entry Markdown in the book.
3. ✅ **Editor basics.** Create a diary from GPX files, edit title and entry text, export the zip. Round-trip with slice 2.
   - 3b ✅ Replace an entry's GPX (⇄ next to ↑/↓ in edit mode), keeping its text and photos.
4. **Photos.**
   - 4a ✅ Add photos to an entry (edit mode), EXIF GPS/time placement, thumbnails, map markers (hover preview, click → lightbox), lightbox (←/→, click to zoom), bundle read/write with resize.
   - 4b ✅ Embed photos in the text (`![caption](media:id)`, a paragraph of only photos → strip), insert at the cursor from the tray, browse the text's photos in the lightbox.
   - 4c ✅ Place photos by hand: ⌖ in the tray, then click the map (`placement: "manual"`).
5. **Videos.** Same as photos: poster frames, metadata via `mp4box.js`.
6. ✅ **Map ↔ book linking.** Scrolling highlights the active entry (map + heading bar). Click a track to scroll to its entry. Hover shows the title. The map follows the active track when it's out of view.
7. **Multiple diaries.** Open several zips, overlay them with a colour per diary, switch between them.
8. **Persistence & deploy.**
   - 8a ✅ Cloudflare deploy from `master` as an assets-only Worker (`wrangler.jsonc`, see `docs/DEPLOY.md`): Node pinned via `.nvmrc`, `_headers` with security headers, CSP (report-only at first), immutable caching of `/assets/*`, SPA fallback.
   - 8b ✅ Autosave: the open diary (incl. unexported edits and added photos) is restored after a reload.
   - 8c Offline / installable (PWA).
9. **Remote storage (S3-compatible).** Diaries live in a bucket the user owns; the storage handles access and sharing, the app stays backend-less.
   - 9a ✅ Open by URL: `?bundle=<url>` (the parameter is removed after opening) or "Open ▴ → From link…". Read-only. Works with presigned or public object URLs. Bucket CORS rule needed (`GET`, `HEAD`). CSP `connect-src` extended with the provider allowlist. Bundles stay untrusted input.
   - 9b ✅ Cloud export/import: a dialog for endpoint, region, bucket and key pair; SigV4 via `aws4fetch`; list/get/put/delete in `src/lib/remote/s3.ts` (separate from autosave in `src/lib/storage/`). UI: the bottom bar has two menus: **Open ▴** (From file… / From link… / From cloud…, the last a list of the user's diaries: open, share, delete) and **Export ▴** (Download zip / Save to cloud…). Objects live under `diaries/`; uploads use `XMLHttpRequest` for progress; saving over an existing name asks first.
   - 9c ✅ Share links: 🔗 next to a diary in the Cloud list signs a presigned `GET` (1 hour, 1 day or 7 days, the S3 maximum) and gives an app link `<app>?bundle=<presigned url>` to copy. Anyone with the link can open the diary until it expires; the storage enforces it.
   - Later: permanent public links (public object with an unguessable key, or a custom domain), WebDAV provider (Nextcloud), OAuth drives, bundle encryption (key in the URL fragment).

Later / maybe: elevation profile, FIT import, 3D terrain fly-along, camera clock offset, drop photos on the diary to auto-assign them to entries by time/position, decode photos in a Web Worker (HEIC is slow on the main thread).

## Decisions log

- 2026-12-03: One entry per GPX. Book = one continuous scroll page, right half. Map = left half.
- 2026-12-03: Media is either embedded in the text or map-only. Both kinds live under the entry.
- 2026-12-03: Viewer and editor are one app with the same layout.
- 2026-12-03: GPX parsed by our own ~80-line parser instead of togeojson. We need points with time/elevation, not GeoJSON; no dependency. Routes (`rte`) are read as segments too.
- 2026-12-03: Stats: distance summed per segment (no distance across gaps), elevation gain/loss with 5 m hysteresis, duration = elapsed first→last timestamp. Moving time later.
- 2026-12-03: Loose GPX files are sorted by start time; entries without timestamps go last. Adding GPX to an open diary re-sorts it.
- 2026-12-03: Opening a zip replaces the current diary (several at once comes in slice 7).
- 2026-12-03: Markdown: raw HTML off, output sanitized with DOMPurify, links open in a new tab. Only `media:` images are shown (slice 4b). Remote image URLs would let a bundle author track who reads it.
- 2026-12-03: Tests needing a DOM use jsdom. happy-dom was too unfaithful for DOMPurify.
- 2026-12-03: Editing is an "Edit" toggle on the same page. Diary title and description, entry titles and text become inputs in place. Entries can be reordered (↑/↓) and removed. Text editor is a plain Markdown textarea that grows with its content.
- 2026-12-03: Entry ids are readable slugs (from the GPX file name for new entries, unique within the diary). Export writes `tracks/<id>.gpx` (the original GPX, byte for byte) and `entries/<id>.md` (only if there is text). Entry titles are always written to the manifest.
- 2026-12-03: Export = in-memory zip + browser download, named after the diary title. Streaming to disk (`showSaveFilePicker`) waits until media makes bundles big.
- 2026-12-03: Photo placement (slice 4): EXIF GPS if present, else match the photo time to the track timestamps. Older trips may only have hand-drawn GPX without times, and photos without GPS. Those photos belong to the entry text only and are not shown on the map. (Manual placing added 2026-12-12, see below.)
- 2026-12-03: Photos are shrunk on export to max 2560 px on the longest side, so portrait photos don't end up huge.
- 2026-12-03: Map shows all tracks in grey; the active entry is red and drawn on top. Active = the entry at the reading line near the top of the book pane (scrollspy, like a docs side nav). At the bottom of the book, the last entry is active.
- 2026-12-04: The book marks the active entry with a red bar beside its heading.
- 2026-12-04: Clicking a track smooth-scrolls the book to its entry; the scrollspy then makes it active, so there's one source of truth for "active". Hovering a track darkens it and shows its title. The hit area is wider than the line.
- 2026-12-04: The map follows the active entry only if its track isn't fully in view, after 400 ms of no change (so smooth scrolling through several entries doesn't make the map jump) and never while the map is moving. Typing doesn't move the map.
- 2026-12-04: Photos are added per entry ("Add photos…" in edit mode). The tray shows each photo's placement: 📍 GPS, 🕒 matched by time, 📌 placed manually, — not on the map.
- 2026-12-04: Time matching interpolates between track points (also across pauses). Photos up to 30 min before the start / after the end snap to the track's ends; further away → not placed. EXIF times without a time zone offset are assumed to be in the browser's local zone. A camera clock offset setting may come later.
- 2026-12-04: Thumbnails are JPEG, not WebP (Safari can't encode WebP from canvas). Export keeps the original bytes if a photo is already a JPEG ≤ 2560 px (keeps EXIF and quality), otherwise re-encodes it (EXIF is dropped, but time/position live in the manifest).
- 2026-12-04: Bundle media is read lazily from the open zip; the zip reader stays open while the diary is open. The whole export is still built in memory.
- 2026-12-04: HEIC (iPhone) support: the browser decoder is tried first (Safari reads HEIC natively). Otherwise `heic-to` (libheif compiled to JS, CSP-safe build, LGPL-3.0) is loaded on first use as a separate ~3 MB chunk (~0.8 MB gzipped). HEIC is detected by its `ftyp` header. Each HEIC is converted once on import to the export JPEG (≤ 2560 px), so viewing and export never decode HEIC again. EXIF/GPS come from exifr, which reads HEIC. (Decoder later replaced by libheif-js WASM, see below.)
- 2026-12-04: Clicking a photo on the map opens the lightbox browsing all photos of that entry. Photo markers take priority over tracks for hover and click.
- 2026-12-04: Photos in text: Markdown renders `media:` images as `<img>` placeholders without `src` (DOMPurify also strips any `src`); the book fills them with thumbnails. Other image URLs render as their alt text, never loaded. Unknown ids show a hatched "missing" box.
- 2026-12-04: Layout: a paragraph containing only photos is a horizontal strip (9rem high, scrolls sideways). Photos inside a sentence are small inline thumbnails. To make one strip, put the references on the same line or consecutive lines; a blank line starts a new strip.
- 2026-12-04: Lightbox from the text browses the photos in the text, in text order. From a map marker or the tray it browses all of the entry's photos.
- 2026-12-04: Book typeface: Crimson Pro (variable, upright + italic), self-hosted via `@fontsource-variable/crimson-pro` (CSP allows only our own fonts; only the subsets used are downloaded). Chosen by comparing ~10 serifs in the app; the UI stays on the system sans-serif.
- 2026-12-04: HEIC decoding switched from `heic-to` to `libheif-js`'s WebAssembly build (same libheif, LGPL-3.0). `heic-to` ships libheif compiled to plain JS, several times slower. The WASM is embedded in a ~2 MB lazy chunk (no separate `.wasm` to serve). CSP `script-src` gains `'wasm-unsafe-eval'` (allows WebAssembly compilation only, not JS eval). HEIC decodes run one at a time (single-threaded anyway; caps memory). Still on the main thread; Web Workers are a possible next step.
- 2026-12-04: Photo captions are the alt text in the entry text (`![caption](media:id)`); the text is their only source (not copied into the manifest, so they can't drift apart). The lightbox shows a photo's caption however it was opened (text, map, tray). Used several times → first non-empty caption. Map-only photos have no caption.
- 2026-12-04: The tray has ⤓ "insert at cursor" (last caret position in the textarea, or the end). Placed right after another photo it joins that strip; otherwise it starts its own paragraph. "Aa" marks photos used in the text. Removing a photo also removes its references from the text (asks first if it's used).
- 2026-12-04: Deploy: Cloudflare Workers Builds (assets-only Worker, no script) builds and deploys `master` on push via `npx wrangler deploy`; `wrangler` is a devDependency to pin its version and to preview `_headers` locally (`wrangler dev`). **A push publishes.** CSP ships as `Content-Security-Policy-Report-Only` until a clean smoke test on the live site, then switches to enforcing (checklist in `docs/DEPLOY.md`).
- 2026-12-04: Autosave to IndexedDB, 800 ms after the last change (export saves immediately). Stored: diary JSON (texts, titles, media metadata), each entry's GPX, photos added since opening, and the zip the diary was opened from. Photos from that zip are referenced by path, not copied. Blobs are only written when they changed; blobs of removed entries/photos are deleted. On startup the diary is restored, including "Not exported" status. Closing the diary deletes the saved copy (asks first if not exported). Leaving the page only warns while a save is still pending. The browser is asked for persistent storage on the first real edit.
- 2026-12-04: One diary is autosaved (the open one). Several open diaries come with slice 7. Two tabs editing at once: last save wins.
- 2026-12-05: Remote storage is user-owned and S3-compatible (R2 recommended: 10 GB free, free egress, bucket-scoped tokens; also B2, AWS, MinIO). No backend, no accounts in the app. Sharing and access control belong to the storage (presigned URLs, bucket policy), not the app. Cost at diary scale is about $0-1 per month. A Synology/MinIO setup (reachable over Tailscale) works with the same code but is not a goal for now.
- 2026-12-05: The S3 key pair is never stored by the app: session-only, in memory. The settings form uses `autocomplete` attributes (access key id as username, secret as password) so the browser's password manager, or an external one, fills it. Keys should be scoped to one bucket.
- 2026-12-05: Autosave stays local (IndexedDB). Cloud is an export/import target only, so there is no sync and no conflict handling (last write wins; a diary has one author). The UI folds "Download zip" and "Save to cloud" into one export button/menu.
- 2026-12-05: Bundles in the cloud are unencrypted for now; access control is the storage's. Encryption (key in the URL fragment) and permanent public links come later.
- 2026-12-05: CSP `connect-src` uses a fixed provider allowlist (`*.r2.cloudflarestorage.com`, `*.backblazeb2.com`, `*.amazonaws.com`), not a blanket `https:`, which would weaken protection against a malicious bundle sending data out. Self-hosted hosts are not a concern for now.
- 2026-12-05: Open by URL downloads the whole zip into memory (progress shown, 1 GiB cap) instead of range-reading it, so it flows through the same path as a local zip, including autosave (which stores the zip). Range reads can come later if bundles get big. Requests send no credentials and no referrer; only https links (http for localhost) without embedded logins are accepted.
- 2026-12-05: Cloud connection: the key id and secret live in memory only (the form uses `autocomplete` username/current-password for password managers); endpoint, region and bucket are remembered in localStorage. "Connect" verifies with a list call. Path-style URLs (`endpoint/bucket/key`), which R2, B2 and MinIO accept. Disconnect forgets the key. Saving to the cloud counts as exported (clears "Not exported").
- 2026-12-05: Share links are the app's own address plus `?bundle=<presigned URL>`, so a friend needs no account or key. The signed URL is removed from the address bar after opening (slice 9a). The link is a bearer secret: the dialog says to keep it private. Revoking early means deleting the object or rotating the key. Expiry is chosen per link; default 7 days.
- 2026-12-12: Manual photo placement. In edit mode each tray photo has ⌖ ("Place on the map" / "Move on the map"). The map then shows a bar ("Click the map to place …", Cancel, and Remove from map if it has a position) and a crosshair; the next click sets the position with `placement: "manual"`. Esc, leaving edit mode or removing the photo cancels. Tracks and photo markers ignore the pointer meanwhile. Any photo can be placed, including GPS/time ones (overrides them; the original isn't kept). Free placement, no snapping to the track. Tray badge 📌, lightbox "Placed manually". Map markers look the same as other photos.
- 2026-12-12: Replace GPX: ⇄ in the entry's edit tools picks a new file. The entry keeps its id, text, photos and place in the diary (not re-sorted; ↑/↓ for that). A title that came from the old GPX (its track name or file name) follows the new one; a typed title stays. Photos placed by time, and timed photos not on the map, are matched again against the new track; those that no longer match go off the map (a message says how many). GPS and manual positions stay. The map zooms to the new track.
- 2026-12-19: Book look (`src/lib/book/Book.svelte`): red leather-grained cover with rounded corners and an elastic band, title and description embossed in off-white (pressed in: dark upper edge, light lower edge; blind embossing in red was too hard to read) with the block at the golden section (1 : 1.618). The cover turns away to the left (3D, fade only with reduced motion). Pages: ivory, dot grid that scrolls with the text, five sheet edges on the left (box-shadows), inset in the red board. Opening: click, Enter/Space/↓, wheel or swipe down on the cover. Closing: pull up past the top of the page (wheel, swipe, ↑/PgUp) once it has rested at the top, so scrolling momentum doesn't close it. A diary opened from a bundle, a restored diary and the empty state start closed; a new diary from GPX files, edit mode, messages and clicking a track open the book. Pure CSS, no images or dependencies.
- 2026-12-19: Typography on the dot grid. Dot pitch `--grid` = 1rem (16 px). Every vertical size in the book is a whole number of dots: body text 1.125rem on a 2-dot line (32 px), diary title 2.25rem on 3, entry titles, Markdown headings, dates, stats on 2; paragraph and list gaps 1 dot; photo strips 9 dots high (fixed, so a scrollbar adds nothing); inline photos 4 dots, bottom-aligned (their line grows by exactly one line); edit tray rows 5.5 + 0.5 gap. Rules and input outlines take no space (a border's pixel comes out of the padding; inputs use `outline`, no vertical padding beyond whole dots, translucent so the dots show). Dot rows sit 3 px below body-text baselines, so the text floats just above them (`--dot-y`; Crimson Pro's baseline is 1/3 em below the line's middle); larger Crimson text is nudged with `position: relative; top` to the same spot. Horizontally the same: a dot column sits 3 px (`--dot-offset`) left of where the text starts, at any page width. The background position is computed from the centred column (`--book-width`, `--book-pad-x` in `app.css`). Quotes (border + padding = 1 dot) and lists (2 dots) indent by whole dots. Dots are fine (≈1.2 px across). Small UI-font text (dates, stats) keeps the line rhythm, but its baseline depends on the system font, so it can sit a pixel or two higher or lower.
- 2026-12-03: Nothing is saved automatically yet. (Superseded by autosave, 8b.) "Not exported" indicator; the app warns before closing the tab, closing the diary or opening another zip with unexported changes. Real persistence is slice 8.

## Open questions

- Entry without a GPX (rest day, text only)? Probably allow it later.
- Entry spanning multiple GPX files (a ride recorded in parts)? Merge on import, or allow several tracks per entry?
- Diary-level text (intro/epilogue)?
- Text editor: plain Markdown textarea for now (no preview; toggle Edit off to see it rendered). Richer editor later if it feels clumsy?
- How to give the map a colour per entry vs. per diary when several diaries are open?
- Time zones: GPX times are UTC; dates are currently shown in the browser's time zone. A trip abroad may show the wrong day. Derive the zone from coordinates, or store it per diary?
- Elevation: use GPX elevation as is, or offer correction from a DEM later?
- Remote storage: how cloud diaries fit when several diaries are open (slice 7)? Is the remote copy tracked ("Saved to cloud" next to "Not exported")?
- Permanent public links: public object with an unguessable key, or a custom domain with access rules? Presigned URLs expire after 7 days at most.
