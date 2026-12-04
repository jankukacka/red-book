import type { LatLon, Placement, Track, TrackPoint } from './types'

/** Photos taken this long before the start / after the end still snap to the track's ends. */
export const EDGE_TOLERANCE_MS = 30 * 60_000

export interface PhotoMeta {
  /** Epoch ms. */
  time?: number
  gps?: LatLon
}

export interface PhotoPlacement {
  position?: LatLon
  placement?: Placement
}

/** EXIF GPS wins; otherwise match the photo's time to the track; otherwise not on the map. */
export function placePhoto(meta: PhotoMeta, track: Track): PhotoPlacement {
  if (meta.gps && isValidGps(meta.gps)) return { position: meta.gps, placement: 'gps' }
  if (meta.time !== undefined) {
    const position = positionAtTime(track, meta.time)
    if (position) return { position, placement: 'time' }
  }
  return {}
}

function isValidGps({ lat, lon }: LatLon): boolean {
  // 0,0 is what some cameras write when they have no fix.
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    !(lat === 0 && lon === 0)
  )
}

/** Interpolated position on the track at `time`, or undefined if the track has no times near it. */
export function positionAtTime(
  track: Track,
  time: number,
  tolerance = EDGE_TOLERANCE_MS,
): LatLon | undefined {
  const pts = track.segments
    .flat()
    .filter((p): p is TrackPoint & { time: number } => p.time !== undefined)
    .sort((a, b) => a.time - b.time)
  if (pts.length === 0) return undefined

  const first = pts[0]
  const last = pts[pts.length - 1]
  if (time <= first.time) return first.time - time <= tolerance ? latLon(first) : undefined
  if (time >= last.time) return time - last.time <= tolerance ? latLon(last) : undefined

  // Last point at or before `time`.
  let lo = 0
  let hi = pts.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (pts[mid].time <= time) lo = mid
    else hi = mid
  }
  const a = pts[lo]
  const b = pts[hi]
  const f = b.time === a.time ? 0 : (time - a.time) / (b.time - a.time)
  return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }
}

const latLon = (p: TrackPoint): LatLon => ({ lat: p.lat, lon: p.lon })

/**
 * EXIF "2024:06:14 10:23:11" (+ optional OffsetTimeOriginal "+02:00") → epoch ms.
 * Without an offset the camera's time zone is unknown; we assume the browser's local zone.
 */
export function parseExifDateTime(value: unknown, offset?: unknown): number | undefined {
  if (typeof value !== 'string') return undefined
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value.trim())
  if (!m) return undefined
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number)
  if (y < 1990 || mo < 1 || mo > 12) return undefined // 0000:00:00 etc.

  const off = typeof offset === 'string' ? /^([+-])(\d{2}):?(\d{2})$/.exec(offset.trim()) : null
  if (off) {
    const minutes = (Number(off[2]) * 60 + Number(off[3])) * (off[1] === '-' ? -1 : 1)
    return Date.UTC(y, mo - 1, d, h, mi, s) - minutes * 60_000
  }
  return new Date(y, mo - 1, d, h, mi, s).getTime()
}
