# Red Book

Client-side app for outdoor trip diaries (GPX + text + photos), shared as zip bundles. No backend.

- **Read `docs/SPEC.md` first.** It holds the vision, concepts, bundle format, and roadmap.
- Work in small slices from the roadmap. Build each slice so it fits the next ones, but don't implement ahead.
- When a decision is made or changed, update the spec (decisions log, roadmap ✅, open questions).
- Add a dependency only when the current slice needs it.
- Bundles from other people are untrusted input. Sanitize rendered Markdown and validate the manifest.

## Commands

- `npm run dev`: dev server
- `npm run build`: production build (static, `dist/`)
- `npm run check`: svelte-check + tsc
- `npm test`: vitest

## Layout

- `src/App.svelte`: split layout (map | book) above a bottom app bar (`book/Toolbar.svelte`)
- `src/lib/map/`: MapLibre components
- `src/lib/book/`: diary reading panel (`Book.svelte`: red cover + dotted page around it)
- `src/lib/model/`: domain types and pure logic (unit-tested, no UI)
- `src/lib/bundle/`: reading (later writing) diary zip bundles
- `src/lib/state/`: app state (Svelte runes)
- `src/lib/media/`: photo import (EXIF, thumbnails, resize), lightbox, thumbnail URL cache
- `src/lib/storage/`: autosave of the open diary (IndexedDB key-value; in-memory in tests)
- `src/lib/remote/`: open diaries from a link, S3-compatible cloud storage (session-only credentials)
- `public/_headers`: Cloudflare response headers (CSP etc.); `docs/DEPLOY.md`: deploy checklist

## Deploy

Pushing to `master` deploys to Cloudflare (Workers Builds, assets-only Worker, `wrangler.jsonc`). **Never push without the user's explicit OK.** Commit locally only. Preview production locally: `npm run build && npx wrangler dev --ip 127.0.0.1`.
- `src/lib/map/maplibre.ts`: import MapLibre from here, never directly (sets worker URL)
- `samples/demo-diary/`: reference bundle, unpacked

Tests needing a DOM: `// @vitest-environment jsdom` at the top of the file.
