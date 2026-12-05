// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { RemoteError } from './fetchBundle'
import { cloudFileName, parseEndpoint, parseListResponse } from './s3'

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
