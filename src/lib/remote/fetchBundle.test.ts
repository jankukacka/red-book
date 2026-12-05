import { describe, expect, it } from 'vitest'
import {
  bundleParam,
  fetchBundle,
  MAX_BUNDLE_BYTES,
  parseBundleUrl,
  RemoteError,
} from './fetchBundle'

describe('parseBundleUrl', () => {
  it('accepts https links', () => {
    expect(parseBundleUrl(' https://b.r2.cloudflarestorage.com/d.zip?X-Amz-Signature=a ')).toBe(
      'https://b.r2.cloudflarestorage.com/d.zip?X-Amz-Signature=a',
    )
  })
  it('accepts http only for localhost', () => {
    expect(parseBundleUrl('http://localhost:9000/d.zip')).toBe('http://localhost:9000/d.zip')
    expect(() => parseBundleUrl('http://example.com/d.zip')).toThrow(RemoteError)
  })
  it('rejects other schemes, junk and embedded logins', () => {
    for (const bad of ['javascript:alert(1)', 'file:///d.zip', 'data:text/plain,a', 'nope', '']) {
      expect(() => parseBundleUrl(bad)).toThrow(RemoteError)
    }
    expect(() => parseBundleUrl('https://user:pw@example.com/d.zip')).toThrow(RemoteError)
  })
})

describe('bundleParam', () => {
  it('reads ?bundle=', () => {
    expect(bundleParam('?bundle=https%3A%2F%2Fa.b%2Fc.zip&x=1')).toBe('https://a.b/c.zip')
    expect(bundleParam('?x=1')).toBeUndefined()
    expect(bundleParam('')).toBeUndefined()
  })
})

function respond(body: BodyInit | null, init?: ResponseInit): typeof fetch {
  return async () => new Response(body, init)
}

describe('fetchBundle', () => {
  it('downloads the bytes and reports progress', async () => {
    const progress: number[] = []
    const blob = await fetchBundle('https://x/d.zip', {
      fetchImpl: respond(new Uint8Array([1, 2, 3, 4]), { headers: { 'content-length': '4' } }),
      onProgress: (r) => progress.push(r),
    })
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]))
    expect(progress.at(-1)).toBe(4)
  })

  it('sends no credentials and no referrer', async () => {
    let init: RequestInit | undefined
    await fetchBundle('https://x/d.zip', {
      fetchImpl: async (_url, i) => ((init = i), new Response('a')),
    })
    expect(init?.credentials).toBe('omit')
    expect(init?.referrerPolicy).toBe('no-referrer')
  })

  it('explains HTTP errors, with a hint for expired links', async () => {
    await expect(
      fetchBundle('https://x/d.zip', { fetchImpl: respond('no', { status: 403 }) }),
    ).rejects.toThrow(/HTTP 403.*expired/)
    await expect(
      fetchBundle('https://x/d.zip', { fetchImpl: respond('no', { status: 404 }) }),
    ).rejects.toThrow(/HTTP 404/)
  })

  it('turns a network/CORS failure into a readable error', async () => {
    const failing: typeof fetch = async () => {
      throw new TypeError('Failed to fetch')
    }
    await expect(fetchBundle('https://x/d.zip', { fetchImpl: failing })).rejects.toThrow(/CORS/)
  })

  it('refuses oversized downloads from the declared length', async () => {
    await expect(
      fetchBundle('https://x/d.zip', {
        fetchImpl: respond('a', { headers: { 'content-length': String(MAX_BUNDLE_BYTES + 1) } }),
      }),
    ).rejects.toThrow(/too large/)
  })
})
