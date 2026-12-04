import { describe, expect, it } from 'vitest'
import { slugify, uniqueSlug } from './slug'

describe('slugify', () => {
  it('strips diacritics and punctuation', () => {
    expect(slugify('Day 1: Prachatice – Kvilda')).toBe('day-1-prachatice-kvilda')
    expect(slugify('Železná Ruda, Šumava!')).toBe('zelezna-ruda-sumava')
    expect(slugify('  --  ')).toBe('')
  })

  it('limits length without trailing dash', () => {
    expect(slugify('a'.repeat(10) + ' ' + 'b'.repeat(10), 11)).toBe('aaaaaaaaaa')
  })
})

describe('uniqueSlug', () => {
  it('appends a counter on collision', () => {
    expect(uniqueSlug('Ride', [])).toBe('ride')
    expect(uniqueSlug('Ride', ['ride', 'ride-2'])).toBe('ride-3')
    expect(uniqueSlug('???', [])).toBe('entry')
  })
})
