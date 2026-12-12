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

export interface LatLon {
  lat: number
  lon: number
}

/** How a photo's position was found: EXIF GPS, its time matched against the track, or set by hand on the map. */
export type Placement = 'gps' | 'time' | 'manual'

/** A photo (videos later) belonging to an entry. */
export interface MediaItem {
  /** Unique within the diary; used for file names in the bundle. */
  id: string
  type: 'photo'
  /** Original file name, for display. */
  fileName: string
  width?: number
  height?: number
  /** When taken, epoch ms. */
  time?: number
  /** Missing → not shown on the map (text only). */
  position?: LatLon
  placement?: Placement
  /** Where it lives in the opened bundle, if it came from one (drafts reference, not copy). */
  bundlePath?: { file: string; thumb?: string }
  /** Full image. Lazy: bundles are read on demand. */
  loadFile: () => Promise<Blob>
  /** Small JPEG thumbnail. */
  loadThumb: () => Promise<Blob>
}

/** One diary entry: one GPX track, its text and media. */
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
  /** Photos, in time order (untimed last). */
  media: MediaItem[]
}

export interface Diary {
  id: string
  title: string
  description?: string
  entries: Entry[]
}
