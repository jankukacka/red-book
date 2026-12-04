import { parseGpx } from './gpx'
import { computeStats, trackBounds } from './stats'
import type { Entry, MediaItem } from './types'

export interface EntryInput {
  id: string
  /** Overrides the name from the GPX. */
  title?: string
  gpx: string
  /** Original file; created from `gpx` if not given. */
  gpxFile?: Blob
  trackSource: string
  text?: string
  media?: MediaItem[]
}

export function buildEntry({
  id,
  title,
  gpx,
  gpxFile,
  trackSource,
  text,
  media = [],
}: EntryInput): Entry {
  const track = parseGpx(gpx)
  return {
    id,
    title: title || track.name || fileStem(trackSource),
    trackSource,
    gpxFile: gpxFile ?? new Blob([gpx], { type: 'application/gpx+xml' }),
    track,
    stats: computeStats(track),
    bounds: trackBounds(track),
    text,
    media: sortMedia(media),
  }
}

/** Time order; untimed photos last, by file name. */
export function sortMedia(media: MediaItem[]): MediaItem[] {
  return [...media].sort((a, b) => {
    const ta = a.time ?? Infinity
    const tb = b.time ?? Infinity
    if (ta !== tb) return ta - tb
    return a.fileName.localeCompare(b.fileName)
  })
}

/** "tracks/Morning Ride.gpx" → "Morning Ride" */
export function fileStem(path: string): string {
  return (path.split('/').pop() ?? path).replace(/\.gpx$/i, '')
}

/** Chronological by start time; entries without timestamps keep their order at the end. */
export function sortEntries(entries: Entry[]): Entry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const ta = a.entry.stats.startTime ?? Infinity
      const tb = b.entry.stats.startTime ?? Infinity
      return ta === tb ? a.index - b.index : ta - tb
    })
    .map((x) => x.entry)
}
