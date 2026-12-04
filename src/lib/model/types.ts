export interface TrackPoint {
  lon: number
  lat: number
  /** Elevation in metres. */
  ele?: number
  /** Unix epoch milliseconds. */
  time?: number
}

/** A recorded track. Segments are separate pieces (e.g. paused recording); no distance between them. */
export interface Track {
  name?: string
  segments: TrackPoint[][]
}

export interface TrackStats {
  distanceM: number
  elevationGainM?: number
  elevationLossM?: number
  startTime?: number
  endTime?: number
  /** Elapsed time from first to last timestamp. */
  durationMs?: number
}

/** [west, south, east, north] */
export type Bounds = [number, number, number, number]

/** One diary entry: one GPX track, its text (+ later media). */
export interface Entry {
  id: string
  title: string
  /** Where the GPX came from: a loose file name or a path inside the bundle. */
  trackSource: string
  /** The original GPX, kept unchanged and written back on export. */
  gpxFile: Blob
  track: Track
  stats: TrackStats
  bounds: Bounds
  /** Diary text, Markdown. Untrusted: always render sanitized. */
  text?: string
}

export interface Diary {
  id: string
  title: string
  description?: string
  entries: Entry[]
}
