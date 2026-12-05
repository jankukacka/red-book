/** Open-by-URL: download a diary zip from a link (presigned or public object URL). */

export class RemoteError extends Error {
  override name = 'RemoteError'
}

/** The zip is held in memory (and autosaved), so refuse absurd sizes. */
export const MAX_BUNDLE_BYTES = 1 << 30 // 1 GiB

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** Validate a user-typed or `?bundle=` link. https only (http only for localhost, for dev). */
export function parseBundleUrl(input: string): string {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw new RemoteError('That is not a valid link.')
  }
  const secure = url.protocol === 'https:'
  const local = url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)
  if (!secure && !local) throw new RemoteError('Only https:// links can be opened.')
  if (url.username || url.password) throw new RemoteError('Links with a login are not supported.')
  return url.href
}

/** The `?bundle=` value of a page URL, if any. */
export function bundleParam(search: string): string | undefined {
  return new URLSearchParams(search).get('bundle') ?? undefined
}

export interface FetchOptions {
  onProgress?: (received: number, total: number | undefined) => void
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

export async function fetchBundle(url: string, opts: FetchOptions = {}): Promise<Blob> {
  const doFetch = opts.fetchImpl ?? fetch
  let res: Response
  try {
    res = await doFetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: opts.signal,
    })
  } catch (e) {
    if (opts.signal?.aborted) throw e
    // fetch hides the reason. Usually the server's CORS rules, or being offline.
    throw new RemoteError(
      "Could not download the diary. The server may not allow this app (CORS), or you're offline.",
    )
  }
  if (!res.ok) {
    const hint = res.status === 403 || res.status === 401 ? ' The link may have expired.' : ''
    throw new RemoteError(`Download failed (HTTP ${res.status}).${hint}`)
  }

  const header = Number(res.headers.get('content-length'))
  const total = Number.isFinite(header) && header > 0 ? header : undefined
  if (total !== undefined && total > MAX_BUNDLE_BYTES) throw tooLarge()

  if (!res.body) {
    const blob = await res.blob()
    if (blob.size > MAX_BUNDLE_BYTES) throw tooLarge()
    return blob
  }

  const reader = res.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.length
    if (received > MAX_BUNDLE_BYTES) {
      await reader.cancel()
      throw tooLarge()
    }
    chunks.push(value as Uint8Array<ArrayBuffer>)
    opts.onProgress?.(received, total)
  }
  return new Blob(chunks, { type: 'application/zip' })
}

function tooLarge() {
  return new RemoteError('That diary is too large to open (over 1 GB).')
}
