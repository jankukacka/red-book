# Deployment (Cloudflare Workers, static assets)

A Cloudflare **Worker without a script**: it only serves the static build (`dist/`), configured in `wrangler.jsonc`. Workers Builds builds from GitHub on every push to `master`. **A push publishes.**

## One-time setup checklist

Cloudflare dashboard → Workers & Pages → the Worker → Settings → Build.

- [ ] **Git repository:** `jankukacka/red-book`, production branch **`master`** (not `main`).
- [ ] **Build command:** `npm run build`. Without it, `dist/` doesn't exist when wrangler deploys.
- [ ] **Deploy command:** `npx wrangler deploy` (uses the wrangler version from `package.json`).
- [ ] **Non-production branch deploy command** (optional): `npx wrangler versions upload` gives other branches preview URLs without touching production.
- [ ] **Root directory / path:** empty (repo root).
- [ ] **Worker name** in the dashboard **matches `name` in `wrangler.jsonc`** (currently `red-book`). If it differs, change the file, not the dashboard.
- [ ] **Node version:** from `.nvmrc` (22). Don't set a conflicting `NODE_VERSION` variable. Vite 8 needs Node ≥ 20.19.
- [ ] **Build variables:** none needed.
- [ ] **Build log** of the latest deploy: `vite build` succeeds, then wrangler reports uploaded assets and `Parsed 2 valid header rules` (or similar).
- [ ] **Custom domain** (optional): Settings → Domains & Routes.

There's no "output directory" setting for Workers. It's `assets.directory` in `wrangler.jsonc`.

## Test locally like production

```sh
npm run build
npx wrangler dev --ip 127.0.0.1 --port 8799
```

Serves `dist/` with `_headers` applied, the same way Cloudflare does. Open http://127.0.0.1:8799.

## After each deploy: smoke test

On the live URL, with DevTools open (Console + Network):

- [ ] Page loads and the map shows tiles.
- [ ] No `Worker failed to load` error. The map draws tracks after opening a GPX.
- [ ] Open `samples/demo-diary` zipped: tracks, text, scroll highlight all work.
- [ ] Add a HEIC photo: the `libheif-bundle-*.js` chunk loads (Network tab) and the photo appears (needs `'wasm-unsafe-eval'` in `script-src`).
- [ ] Edit something, reload: the diary comes back (autosave).
- [ ] Export, then re-open the exported zip.
- [ ] Response headers on `/` include `X-Content-Type-Options` and `Content-Security-Policy-Report-Only`. On `/assets/*.js`: `Cache-Control: public, max-age=31536000, immutable`.
- [ ] **CSP check:** Console shows **no** `[Report Only] Refused to …` messages while doing all of the above.

## Switching CSP to enforcing

Once the console stays clean through the smoke test:

1. In `public/_headers`, rename `Content-Security-Policy-Report-Only` → `Content-Security-Policy`.
2. Check locally with `wrangler dev` (above), push, and run the smoke test again. If something breaks, the console says which directive. Add the missing source, or revert the rename.

When new external sources are added (other tile providers, opening diaries from URLs), extend `img-src` / `connect-src` accordingly.

## Notes

- `_headers` rules apply in order and **join** repeated headers with commas. To override e.g. `Cache-Control` from an earlier rule, detach it first with `! Cache-Control`.
- Unknown paths serve `index.html` (`not_found_handling: single-page-application`).

## Opening diaries from a link (slice 9a)

`connect-src` in `public/_headers` allows `*.r2.cloudflarestorage.com`, `*.backblazeb2.com` and `*.amazonaws.com`. Links to other hosts are blocked once the CSP is enforcing. The bucket needs a CORS rule allowing this app's origin to `GET`/`HEAD`, e.g.:

```json
[{ "AllowedOrigins": ["https://<your-app-origin>"], "AllowedMethods": ["GET", "HEAD"], "AllowedHeaders": ["*"] }]
```

## Cloud storage (slice 9b)

For saving and listing, the bucket's CORS rule must also allow `PUT`, `DELETE`, the request headers `Authorization`, `Content-Type`, `x-amz-*`, and expose `ETag`:

```json
[{ "AllowedOrigins": ["https://<your-app-origin>"], "AllowedMethods": ["GET", "HEAD", "PUT", "DELETE"], "AllowedHeaders": ["*"], "ExposeHeaders": ["ETag"] }]
```

Use an API token/key scoped to that one bucket. The app never stores the key.

## Branch previews

Workers Builds can deploy non-`master` branches as previews with `npx wrangler preview`. That command needs a `previews` block in `wrangler.jsonc` (ours is empty: same assets and settings as production). Previews don't touch the production Worker; only `master` deploys to it.
