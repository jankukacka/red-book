import { describe, expect, it } from 'vitest'
import { sortEntries } from './entry'
import type { Entry } from './types'

function entry(id: string, startTime?: number): Entry {
  return {
    id,
    title: id,
    trackSource: `${id}.gpx`,
    gpxFile: new Blob(),
    media: [],
    track: { segments: [] },
    stats: { distanceM: 0, startTime },
    bounds: [0, 0, 0, 0],
  }
}

describe('sortEntries', () => {
  it('orders by start time, untimed last in original order', () => {
    const sorted = sortEntries([entry('x'), entry('b', 20), entry('y'), entry('a', 10)])
    expect(sorted.map((e) => e.id)).toEqual(['a', 'b', 'x', 'y'])
  })
})
