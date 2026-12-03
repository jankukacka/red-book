import { parseGpx } from './gpx'
import { computeStats, trackBounds } from './stats'
import type { Entry } from './types'

export interface EntryInput {
  id?: string
  /** Overrides the name from the GPX. */
  title?: string
  gpx: string
  trackSource: string
  text?: string
}

export function buildEntry({ id, title, gpx, trackSource, text }: EntryInput): Entry {
  const track = parseGpx(gpx)
  const fileName = trackSource.split('/').pop() ?? trackSource
  return {
    id: id ?? crypto.randomUUID(),
    title: title || track.name || fileName.replace(/\.gpx$/i, ''),
    trackSource,
    track,
    stats: computeStats(track),
    bounds: trackBounds(track),
    text,
  }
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
