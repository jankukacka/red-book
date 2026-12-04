import type { Bounds, Track, TrackPoint, TrackStats } from './types'

const EARTH_RADIUS_M = 6_371_008.8

/** Elevation changes smaller than this are treated as GPS noise. */
const ELEVATION_THRESHOLD_M = 5

export function haversineM(a: TrackPoint, b: TrackPoint): number {
  const toRad = Math.PI / 180
  const dLat = (b.lat - a.lat) * toRad
  const dLon = (b.lon - a.lon) * toRad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function computeStats(track: Track): TrackStats {
  let distanceM = 0
  for (const seg of track.segments) {
    for (let i = 1; i < seg.length; i++) distanceM += haversineM(seg[i - 1], seg[i])
  }

  const points = track.segments.flat()
  const stats: TrackStats = { distanceM }

  const elevations = points.map((p) => p.ele).filter((e): e is number => e !== undefined)
  if (elevations.length > 0) {
    const { gain, loss } = elevationGainLoss(elevations)
    stats.elevationGainM = gain
    stats.elevationLossM = loss
  }

  const times = points.map((p) => p.time).filter((t): t is number => t !== undefined)
  if (times.length > 0) {
    stats.startTime = Math.min(...times)
    stats.endTime = Math.max(...times)
    stats.durationMs = stats.endTime - stats.startTime
  }

  return stats
}

/** Hysteresis: only count a climb/descent once it exceeds the noise threshold. */
export function elevationGainLoss(
  elevations: number[],
  threshold = ELEVATION_THRESHOLD_M,
): { gain: number; loss: number } {
  let gain = 0
  let loss = 0
  let ref = elevations[0]
  for (const ele of elevations) {
    const diff = ele - ref
    if (diff >= threshold) {
      gain += diff
      ref = ele
    } else if (diff <= -threshold) {
      loss -= diff
      ref = ele
    }
  }
  return { gain, loss }
}

export function trackBounds(track: Track): Bounds {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const seg of track.segments) {
    for (const p of seg) {
      if (p.lon < west) west = p.lon
      if (p.lon > east) east = p.lon
      if (p.lat < south) south = p.lat
      if (p.lat > north) north = p.lat
    }
  }
  return [west, south, east, north]
}

/** True if `inner` lies completely within `outer`. */
export function containsBounds(outer: Bounds, inner: Bounds): boolean {
  return (
    inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3]
  )
}

export function unionBounds(all: Bounds[]): Bounds | undefined {
  if (all.length === 0) return undefined
  return all.reduce((acc, b) => [
    Math.min(acc[0], b[0]),
    Math.min(acc[1], b[1]),
    Math.max(acc[2], b[2]),
    Math.max(acc[3], b[3]),
  ])
}
