// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { buildEntry, replaceTrack, sortEntries } from './entry'
import type { Entry, MediaItem } from './types'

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

describe('replaceTrack', () => {
  const T0 = Date.UTC(2024, 5, 14, 8)
  const MIN = 60_000
  const gpx = (name: string, lat: number, withTimes = true) => `<?xml version="1.0"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>${name}</name><trkseg>
    <trkpt lat="${lat}" lon="14"><ele>500</ele>${withTimes ? `<time>${new Date(T0).toISOString()}</time>` : ''}</trkpt>
    <trkpt lat="${lat + 0.1}" lon="14.1"><ele>510</ele>${withTimes ? `<time>${new Date(T0 + 60 * MIN).toISOString()}</time>` : ''}</trkpt>
  </trkseg></trk>
</gpx>`
  const photo = (id: string, extra: Partial<MediaItem>): MediaItem => ({
    id,
    type: 'photo',
    fileName: `${id}.jpg`,
    loadFile: async () => new Blob(),
    loadThumb: async () => new Blob(),
    ...extra,
  })

  const base = (title?: string) =>
    buildEntry({
      id: 'day-1',
      title,
      gpx: gpx('Old ride', 50, false),
      trackSource: 'old.gpx',
      text: 'Hello ![x](media:gps)',
      media: [
        photo('gps', { time: T0, position: { lat: 1, lon: 1 }, placement: 'gps' }),
        photo('manual', { position: { lat: 2, lon: 2 }, placement: 'manual' }),
        photo('timed', { time: T0 + 30 * MIN }),
        photo('far', { time: T0 + 5 * 60 * MIN, position: { lat: 3, lon: 3 }, placement: 'time' }),
      ],
    })

  it('keeps id, text and photos; re-matches photos by time', () => {
    const { entry, placed, unplaced } = replaceTrack(base(), {
      gpx: gpx('New ride', 49, true),
      trackSource: 'new.gpx',
    })
    expect(entry.id).toBe('day-1')
    expect(entry.text).toBe('Hello ![x](media:gps)')
    expect(entry.trackSource).toBe('new.gpx')
    expect(entry.track.name).toBe('New ride')
    expect(entry.stats.startTime).toBe(T0)
    const byId = Object.fromEntries(entry.media.map((m) => [m.id, m]))
    expect(byId.gps.position).toEqual({ lat: 1, lon: 1 })
    expect(byId.manual.position).toEqual({ lat: 2, lon: 2 })
    expect(byId.timed.placement).toBe('time')
    expect(byId.timed.position?.lat).toBeCloseTo(49.05)
    expect(byId.far.position).toBeUndefined()
    expect(byId.far.placement).toBeUndefined()
    expect(placed).toBe(1)
    expect(unplaced).toBe(1)
  })

  it('updates a title taken from the GPX but keeps a typed one', () => {
    const next = { gpx: gpx('New ride', 49), trackSource: 'new.gpx' }
    expect(replaceTrack(base(), next).entry.title).toBe('New ride')
    expect(replaceTrack(base('Over the hills'), next).entry.title).toBe('Over the hills')
  })
})
