import { AwsClient } from 'aws4fetch'
import { fetchBundle, RemoteError, type FetchOptions } from './fetchBundle'

/** Where diaries live in the bucket. */
export const DIARY_PREFIX = 'diaries/'

/** Presigned links last 1 minute to 7 days (the S3 maximum). */
export const MIN_SHARE_SEC = 60
export const MAX_SHARE_SEC = 7 * 24 * 3600

export interface S3Config {
  /** e.g. https://<account>.r2.cloudflarestorage.com (path-style: endpoint/bucket/key). */
  endpoint: string
  region: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
}

export interface RemoteDiary {
  key: string
  /** File name without the prefix. */
  name: string
  size: number
  modified?: Date
}

/** Minimal S3-compatible client: list, get, put, delete, in one bucket. */
export class S3Store {
  private client: AwsClient
  private base: string

  constructor(readonly config: S3Config) {
    this.base = `${parseEndpoint(config.endpoint)}/${encodeURIComponent(config.bucket.trim())}`
    this.client = new AwsClient({
      accessKeyId: config.accessKeyId.trim(),
      secretAccessKey: config.secretAccessKey.trim(),
      region: config.region.trim() || 'auto',
      service: 's3',
    })
  }

  private url(key: string) {
    return `${this.base}/${key.split('/').map(encodeURIComponent).join('/')}`
  }

  /** All diaries (zip objects under `diaries/`), newest first. */
  async list(): Promise<RemoteDiary[]> {
    const found: RemoteDiary[] = []
    let token: string | undefined
    for (let page = 0; page < 20; page++) {
      const q = new URLSearchParams({ 'list-type': '2', prefix: DIARY_PREFIX })
      if (token) q.set('continuation-token', token)
      const res = await this.send(`${this.base}?${q}`)
      const parsed = parseListResponse(await res.text())
      found.push(...parsed.items)
      token = parsed.nextToken
      if (!token) break
    }
    return found.sort((a, b) => (b.modified?.getTime() ?? 0) - (a.modified?.getTime() ?? 0))
  }

  async exists(key: string): Promise<boolean> {
    const res = await this.fetchSigned(this.url(key), { method: 'HEAD' })
    if (res.status === 404) return false
    if (!res.ok) throw httpError(res.status)
    return true
  }

  async get(key: string, opts: FetchOptions = {}): Promise<Blob> {
    const signed = await this.client.sign(this.url(key))
    return fetchBundle(signed.url, {
      ...opts,
      // Reuse the download loop (progress, size cap) with the signed request.
      fetchImpl: (_url, init) =>
        fetch(
          new Request(signed, { credentials: 'omit', referrerPolicy: 'no-referrer' }),
          { signal: init?.signal },
        ),
    })
  }

  /** Upload with progress (fetch can't report upload progress, XHR can). */
  async put(
    key: string,
    blob: Blob,
    onProgress?: (sent: number, total: number) => void,
  ): Promise<void> {
    const signed = await this.client.sign(this.url(key), {
      method: 'PUT',
      headers: { 'content-type': 'application/zip' },
    })
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', signed.url)
      signed.headers.forEach((value, name) => {
        if (name.toLowerCase() !== 'host') xhr.setRequestHeader(name, value)
      })
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded, e.total)
      xhr.onload = () =>
        xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(httpError(xhr.status))
      xhr.onerror = () => reject(networkError())
      xhr.send(blob)
    })
  }

  /** A time-limited GET link that anyone can open without credentials. */
  async presign(key: string, expiresSec: number): Promise<string> {
    const seconds = Math.min(Math.max(Math.round(expiresSec), MIN_SHARE_SEC), MAX_SHARE_SEC)
    // aws4fetch reads the expiry from the query string.
    const signed = await this.client.sign(`${this.url(key)}?X-Amz-Expires=${seconds}`, {
      method: 'GET',
      aws: { signQuery: true },
    })
    return signed.url
  }

  async delete(key: string): Promise<void> {
    await this.send(this.url(key), { method: 'DELETE' })
  }

  private async fetchSigned(url: string, init?: RequestInit): Promise<Response> {
    try {
      return await this.client.fetch(url, {
        ...init,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
    } catch {
      throw networkError()
    }
  }

  private async send(url: string, init?: RequestInit): Promise<Response> {
    const res = await this.fetchSigned(url, init)
    if (!res.ok) throw httpError(res.status)
    return res
  }
}

/** The app link a friend opens: this app, told to open that (presigned) diary URL. */
export function appLinkFor(appUrl: string, bundleUrl: string): string {
  const u = new URL(appUrl)
  return `${u.origin}${u.pathname}?bundle=${encodeURIComponent(bundleUrl)}`
}

/** A safe object name for a diary: no path separators or odd characters, always `.zip`. */
export function cloudFileName(name: string): string {
  const base = name
    .replace(/\.zip$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/^[.\s-]+|[\s]+$/g, '')
  return `${base || 'diary'}.zip`
}

export function parseEndpoint(input: string): string {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw new RemoteError('The endpoint is not a valid link.')
  }
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !local) throw new RemoteError('The endpoint must be https://.')
  return url.origin
}

export function parseListResponse(xml: string): { items: RemoteDiary[]; nextToken?: string } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw new RemoteError('Unexpected answer from the storage.')
  const text = (el: Element, tag: string) => el.getElementsByTagName(tag)[0]?.textContent ?? ''
  const items: RemoteDiary[] = []
  for (const c of Array.from(doc.getElementsByTagName('Contents'))) {
    const key = text(c, 'Key')
    if (!/\.zip$/i.test(key) || !key.startsWith(DIARY_PREFIX)) continue
    const modified = new Date(text(c, 'LastModified'))
    items.push({
      key,
      name: key.slice(DIARY_PREFIX.length),
      size: Number(text(c, 'Size')) || 0,
      modified: Number.isNaN(modified.getTime()) ? undefined : modified,
    })
  }
  const truncated = text(doc.documentElement, 'IsTruncated') === 'true'
  const nextToken = truncated ? text(doc.documentElement, 'NextContinuationToken') || undefined : undefined
  return { items, nextToken }
}

function httpError(status: number): RemoteError {
  const hint =
    status === 401 || status === 403
      ? ' Check the access key, secret, bucket and its permissions.'
      : status === 404
        ? ' Check the endpoint and bucket name.'
        : ''
  return new RemoteError(`The storage answered HTTP ${status}.${hint}`)
}

function networkError(): RemoteError {
  return new RemoteError(
    "Could not reach the storage. Check the endpoint, the bucket's CORS rule (allow this app's origin, and the PUT/GET/HEAD/DELETE methods), and your connection.",
  )
}
