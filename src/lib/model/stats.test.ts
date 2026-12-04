import { describe, expect, it } from 'vitest'
import {
  computeStats,
  containsBounds,
  elevationGainLoss,
  haversineM,
  trackBounds,
  unionBounds,
} from './stats'
import type { Track } from './types'

describe('haversineM', () => {
  it('measures one degree of latitude as ~111 km', () => {
    expect(haversineM({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111_195, -1)
  })
})

describe('elevationGainLoss', () => {
  it('ignores noise below the threshold', () => {
    expect(elevationGainLoss([100, 102, 99, 101, 100])).toEqual({ gain: 0, loss: 0 })
  })

  it('counts real climbs and descents', () => {
    expect(elevationGainLoss([100, 110, 120, 105, 130])).toEqual({ gain: 45, loss: 15 })
  })
})

describe('computeStats', () => {
  const track: Track = {
    segments: [
      [
        { lat: 0, lon: 0, ele: 100, time: 1000 },
        { lat: 1, lon: 0, ele: 200, time: 61_000 },
      ],
      // Gap between segments must not count as distance.
      [
        { lat: 10, lon: 0, ele: 150, time: 121_000 },
        { lat: 11, lon: 0, ele: 150, time: 181_000 },
      ],
    ],
  }

  it('sums distance per segment, not across gaps', () => {
    expect(computeStats(track).distanceM).toBeCloseTo(2 * 111_195, -1)
  })

  it('computes elevation and time', () => {
    const stats = computeStats(track)
    expect(stats.elevationGainM).toBe(100)
    expect(stats.elevationLossM).toBe(50)
    expect(stats.startTime).toBe(1000)
    expect(stats.durationMs).toBe(180_000)
  })

  it('omits elevation and time when missing', () => {
    const stats = computeStats({ segments: [[{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }]] })
    expect(stats.elevationGainM).toBeUndefined()
    expect(stats.startTime).toBeUndefined()
  })
})

describe('bounds', () => {
  it('computes and unions bounds', () => {
    const a = trackBounds({ segments: [[{ lat: 1, lon: 2 }, { lat: 3, lon: -1 }]] })
    expect(a).toEqual([-1, 1, 2, 3])
    expect(unionBounds([a, [0, 0, 5, 2]])).toEqual([-1, 0, 5, 3])
    expect(unionBounds([])).toBeUndefined()
  })

  it('checks containment', () => {
    expect(containsBounds([0, 0, 10, 10], [1, 1, 9, 9])).toBe(true)
    expect(containsBounds([0, 0, 10, 10], [0, 0, 10, 10])).toBe(true)
    expect(containsBounds([0, 0, 10, 10], [5, 5, 11, 9])).toBe(false)
  })
})
