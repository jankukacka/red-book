import { describe, expect, it } from 'vitest'
import { formatDistance, formatDuration } from './format'

describe('format', () => {
  it('formats distance', () => {
    expect(formatDistance(850)).toBe('850 m')
    expect(formatDistance(5432)).toBe('5.43 km')
    expect(formatDistance(123_456)).toBe('123.5 km')
  })

  it('formats duration', () => {
    expect(formatDuration(25 * 60_000)).toBe('25 min')
    expect(formatDuration(120 * 60_000)).toBe('2 h')
    expect(formatDuration(332 * 60_000)).toBe('5 h 32 min')
  })
})
