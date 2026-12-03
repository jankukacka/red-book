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
