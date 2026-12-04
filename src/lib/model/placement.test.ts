import { describe, expect, it } from 'vitest'
import { parseExifDateTime, placePhoto, positionAtTime } from './placement'
import type { Track } from './types'

const T0 = Date.parse('2024-06-14T08:00:00Z')
const MIN = 60_000

const track: Track = {
  segments: [
    [
      { lat: 50, lon: 14, time: T0 },
      { lat: 50.1, lon: 14, time: T0 + 10 * MIN },
    ],
    [
      { lat: 50.2, lon: 14.2, time: T0 + 60 * MIN },
      { lat: 50.2, lon: 14.4, time: T0 + 70 * MIN },
    ],
  ],
}

describe('positionAtTime', () => {
  it('interpolates between points', () => {
    const p = positionAtTime(track, T0 + 5 * MIN)!
    expect(p.lat).toBeCloseTo(50.05)
    expect(p.lon).toBeCloseTo(14)
  })

  it('interpolates across a segment gap (paused recording)', () => {
    const p = positionAtTime(track, T0 + 35 * MIN)!
    expect(p.lat).toBeCloseTo(50.15)
  })

  it('snaps to the ends within tolerance, rejects beyond', () => {
    expect(positionAtTime(track, T0 - 20 * MIN)).toEqual({ lat: 50, lon: 14 })
    expect(positionAtTime(track, T0 + 90 * MIN)).toEqual({ lat: 50.2, lon: 14.4 })
    expect(positionAtTime(track, T0 - 2 * 60 * MIN)).toBeUndefined()
  })

  it('returns undefined for tracks without times', () => {
    expect(positionAtTime({ segments: [[{ lat: 1, lon: 1 }]] }, T0)).toBeUndefined()
  })
})

describe('placePhoto', () => {
  it('prefers GPS', () => {
    expect(placePhoto({ gps: { lat: 49, lon: 13 }, time: T0 }, track)).toEqual({
      position: { lat: 49, lon: 13 },
      placement: 'gps',
    })
  })

  it('ignores 0,0 GPS and falls back to time', () => {
    expect(placePhoto({ gps: { lat: 0, lon: 0 }, time: T0 }, track).placement).toBe('time')
  })

  it('leaves photos without GPS or matching time off the map', () => {
    expect(placePhoto({ time: T0 + 24 * 60 * MIN }, track)).toEqual({})
    expect(placePhoto({}, track)).toEqual({})
  })
})

describe('parseExifDateTime', () => {
  it('applies the offset when present', () => {
    expect(parseExifDateTime('2024:06:14 10:00:00', '+02:00')).toBe(T0)
    expect(parseExifDateTime('2024:06:14 06:00:00', '-02:00')).toBe(T0)
  })

  it('uses local time without an offset', () => {
    expect(parseExifDateTime('2024:06:14 10:00:00')).toBe(new Date(2024, 5, 14, 10).getTime())
  })

  it('rejects junk', () => {
    expect(parseExifDateTime('0000:00:00 00:00:00')).toBeUndefined()
    expect(parseExifDateTime('yesterday')).toBeUndefined()
    expect(parseExifDateTime(undefined)).toBeUndefined()
  })
})
