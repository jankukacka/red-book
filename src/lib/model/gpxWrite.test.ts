// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { parseGpx } from './gpx'
import { buildGpx } from './gpxWrite'

describe('buildGpx', () => {
  it('round-trips through the GPX parser', () => {
    const start = Date.UTC(2026, 5, 14, 8, 0, 0)
    const gpx = buildGpx({
      name: 'Ride & <rest>',
      latlng: [
        [48.9, 13.8],
        [48.91, 13.81],
      ],
      startTime: start,
      time: [0, 60],
      altitude: [500, 510.5],
    })
    const track = parseGpx(gpx)
    expect(track.name).toBe('Ride & <rest>')
    expect(track.segments).toHaveLength(1)
    expect(track.segments[0][1]).toMatchObject({ lat: 48.91, lon: 13.81, ele: 510.5, time: start + 60_000 })
  })

  it('leaves out time and elevation when the streams are missing or mismatched', () => {
    const track = parseGpx(
      buildGpx({ name: 'x', latlng: [[1, 2], [3, 4]], startTime: 0, time: [0], altitude: undefined }),
    )
    expect(track.segments[0][0].time).toBeUndefined()
    expect(track.segments[0][0].ele).toBeUndefined()
  })
})
