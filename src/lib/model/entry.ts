import { parseGpx } from './gpx'
import { computeStats, trackBounds } from './stats'
import type { Entry } from './types'

export function entryFromGpx(xml: string, fileName: string): Entry {
  const track = parseGpx(xml)
  return {
    id: crypto.randomUUID(),
    title: track.name ?? fileName.replace(/\.gpx$/i, ''),
    sourceFileName: fileName,
    track,
    stats: computeStats(track),
    bounds: trackBounds(track),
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
