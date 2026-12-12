import { parseGpx } from './gpx'
import { positionAtTime } from './placement'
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

export interface ReplacedTrack {
  entry: Entry
  /** Time-matched photos given a position on the new track (moved or newly placed). */
  placed: number
  /** Photos that were matched by time but don't match the new track; now off the map. */
  unplaced: number
}

/**
 * Swap an entry's GPX, keeping its id, text and photos. Photos placed by time are matched
 * again against the new track (as are timed photos not on the map yet); GPS and manual
 * positions stay. A title that came from the old GPX follows the new one; a typed title stays.
 */
export function replaceTrack(
  old: Entry,
  { gpx, gpxFile, trackSource }: { gpx: string; gpxFile?: Blob; trackSource: string },
): ReplacedTrack {
  const fresh = buildEntry({ id: old.id, gpx, gpxFile, trackSource })
  const titleFromGpx =
    old.title === '' || old.title === old.track.name || old.title === fileStem(old.trackSource)
  let placed = 0
  let unplaced = 0
  const media = old.media.map((m) => {
    const rematch = m.time !== undefined && (m.placement === 'time' || !m.position)
    if (!rematch) return m
    const position = positionAtTime(fresh.track, m.time!)
    if (position) {
      placed++
      return { ...m, position, placement: 'time' as const }
    }
    if (!m.position) return m
    unplaced++
    return { ...m, position: undefined, placement: undefined }
  })
  return {
    entry: { ...fresh, title: titleFromGpx ? fresh.title : old.title, text: old.text, media },
    placed,
    unplaced,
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
