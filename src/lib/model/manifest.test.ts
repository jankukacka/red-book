import { describe, expect, it } from 'vitest'
import { isSafeBundlePath, ManifestError, parseManifest } from './manifest'

const valid = {
  format: 'red-book-diary',
  schemaVersion: 1,
  id: 'd1',
  title: 'Alps 2024',
  entries: [{ id: 'e1', track: 'tracks/day-1.gpx', text: 'entries/day-1.md' }],
}

describe('parseManifest', () => {
  it('accepts a valid manifest and drops unknown fields', () => {
    const m = parseManifest({ ...valid, futureField: 42 })
    expect(m.title).toBe('Alps 2024')
    expect(m.entries[0].text).toBe('entries/day-1.md')
    expect(m).not.toHaveProperty('futureField')
  })

  it('rejects wrong format and missing fields', () => {
    expect(() => parseManifest({ ...valid, format: 'other' })).toThrow(ManifestError)
    expect(() => parseManifest({ ...valid, entries: [{ id: 'e1' }] })).toThrow(/entries\.0\.track/)
    expect(() => parseManifest(null)).toThrow(ManifestError)
  })

  it('rejects newer schema versions with a clear message', () => {
    expect(() => parseManifest({ ...valid, schemaVersion: 2 })).toThrow(/Update the app/)
  })

  it('rejects duplicate entry ids', () => {
    const entries = [valid.entries[0], valid.entries[0]]
    expect(() => parseManifest({ ...valid, entries })).toThrow(/unique/)
  })

  it('rejects unsafe paths', () => {
    const entries = [{ id: 'e1', track: '../secret.gpx' }]
    expect(() => parseManifest({ ...valid, entries })).toThrow(/relative path/)
  })
})

describe('parseManifest media', () => {
  const photo = {
    id: 'p1',
    type: 'photo',
    file: 'media/p1.jpg',
    thumb: 'thumbs/p1.jpg',
    time: '2024-06-14T08:00:00.000Z',
    position: { lat: 49, lon: 13 },
    placement: 'gps',
  }
  const withMedia = (...media: object[]) => ({
    ...valid,
    entries: [{ ...valid.entries[0], media }],
  })

  it('accepts photos', () => {
    expect(parseManifest(withMedia(photo)).entries[0].media?.[0].position).toEqual({
      lat: 49,
      lon: 13,
    })
  })

  it('accepts manual placement and drops unknown placements', () => {
    const media = (placement: string) =>
      parseManifest(withMedia({ ...photo, placement })).entries[0].media?.[0]
    expect(media('manual')?.placement).toBe('manual')
    expect(media('magic')?.placement).toBeUndefined()
    expect(media('magic')?.position).toEqual({ lat: 49, lon: 13 })
  })

  it('accepts unknown media types (skipped later by the loader)', () => {
    expect(() => parseManifest(withMedia({ ...photo, type: 'video' }))).not.toThrow()
  })

  it('rejects bad positions, times, paths and duplicate ids', () => {
    expect(() => parseManifest(withMedia({ ...photo, position: { lat: 91, lon: 0 } }))).toThrow()
    expect(() => parseManifest(withMedia({ ...photo, time: 'soon' }))).toThrow(/ISO/)
    expect(() => parseManifest(withMedia({ ...photo, file: '../x.jpg' }))).toThrow()
    expect(() => parseManifest(withMedia(photo, photo))).toThrow(/media ids/)
  })
})

describe('isSafeBundlePath', () => {
  it.each([
    ['tracks/a.gpx', true],
    ['a.gpx', true],
    ['/abs.gpx', false],
    ['../up.gpx', false],
    ['a/../b.gpx', false],
    ['a//b.gpx', false],
    ['C:/x.gpx', false],
    ['a\\b.gpx', false],
    ['', false],
  ])('%s → %s', (path, ok) => {
    expect(isSafeBundlePath(path)).toBe(ok)
  })
})
