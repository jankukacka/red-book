// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { RemoteError } from './fetchBundle'
import { bundleParam } from './fetchBundle'
import {
  appLinkFor,
  cloudFileName,
  MAX_SHARE_SEC,
  parseEndpoint,
  parseListResponse,
  S3Store,
} from './s3'

const xml = (body: string) =>
  `<?xml version="1.0"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${body}</ListBucketResult>`

describe('parseListResponse', () => {
  it('lists zip objects under diaries/', () => {
    const { items, nextToken } = parseListResponse(
      xml(`<IsTruncated>false</IsTruncated>
        <Contents><Key>diaries/alps.zip</Key><LastModified>2026-12-01T10:00:00.000Z</LastModified><Size>1234</Size></Contents>
        <Contents><Key>diaries/notes.txt</Key><Size>1</Size></Contents>
        <Contents><Key>other/x.zip</Key><Size>1</Size></Contents>`),
    )
    expect(nextToken).toBeUndefined()
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ key: 'diaries/alps.zip', name: 'alps.zip', size: 1234 })
    expect(items[0].modified?.toISOString()).toBe('2026-12-01T10:00:00.000Z')
  })

  it('returns the continuation token of a truncated page', () => {
    const r = parseListResponse(
      xml('<IsTruncated>true</IsTruncated><NextContinuationToken>abc</NextContinuationToken>'),
    )
    expect(r.nextToken).toBe('abc')
  })

  it('rejects non-XML answers', () => {
    expect(() => parseListResponse('<html><body>oops')).toThrow(RemoteError)
  })
})

describe('parseEndpoint', () => {
  it('keeps only the origin and requires https', () => {
    expect(parseEndpoint(' https://acc.r2.cloudflarestorage.com/ ')).toBe(
      'https://acc.r2.cloudflarestorage.com',
    )
    expect(() => parseEndpoint('http://example.com')).toThrow(RemoteError)
    expect(() => parseEndpoint('nope')).toThrow(RemoteError)
  })
})

describe('cloudFileName', () => {
  it('adds .zip once and removes path characters', () => {
    expect(cloudFileName('Alps 2026')).toBe('Alps 2026.zip')
    expect(cloudFileName('alps.ZIP')).toBe('alps.zip')
    expect(cloudFileName('../a/b:c.zip')).toBe('a-b-c.zip')
    expect(cloudFileName('  ')).toBe('diary.zip')
  })
})

describe('share links', () => {
  const store = new S3Store({
    endpoint: 'https://acc.r2.cloudflarestorage.com',
    region: 'auto',
    bucket: 'bk',
    accessKeyId: 'AKID',
    secretAccessKey: 'secret',
  })

  it('presigns a GET for the object with an expiry and no secret in the URL', async () => {
    const url = new URL(await store.presign('diaries/My alps.zip', 3600))
    expect(url.origin + url.pathname).toBe('https://acc.r2.cloudflarestorage.com/bk/diaries/My%20alps.zip')
    expect(url.searchParams.get('X-Amz-Expires')).toBe('3600')
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)
    expect(url.searchParams.get('X-Amz-Credential')).toContain('AKID/')
    expect(url.href).not.toContain('secret')
  })

  it('clamps the expiry to the allowed range', async () => {
    const url = new URL(await store.presign('diaries/a.zip', 30 * 24 * 3600))
    expect(url.searchParams.get('X-Amz-Expires')).toBe(String(MAX_SHARE_SEC))
  })

  it('wraps the link for this app, round-tripping through ?bundle=', async () => {
    const presigned = await store.presign('diaries/a.zip', 3600)
    const link = appLinkFor('https://red-book.example/some/page?x=1#h', presigned)
    expect(link.startsWith('https://red-book.example/some/page?bundle=')).toBe(true)
    expect(bundleParam(new URL(link).search)).toBe(presigned)
  })
})
