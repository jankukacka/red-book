import { buildGpx } from '../model/gpxWrite'
import { mediaRef } from '../model/mediaRefs'
import type { PhotoMeta } from '../model/placement'
import { StravaError, type StravaActivity, type StravaPhoto, type StravaStreams } from './api'

/** The activity's recorded points as GPX text. Throws if it has no GPS track (indoor, manual). */
export function activityToGpx(activity: StravaActivity, streams: StravaStreams): string {
  if (!streams.latlng || streams.latlng.length < 2) {
    throw new StravaError('has no GPS track (indoor or manual activity).')
  }
  const start = Date.parse(activity.start_date)
  return buildGpx({
    name: activity.name,
    latlng: streams.latlng,
    startTime: Number.isFinite(start) ? start : undefined,
    time: streams.time,
    altitude: streams.altitude,
  })
}

/** Strava descriptions are plain text: keep their line breaks. Empty → undefined. */
export function descriptionToText(description: string | null | undefined): string | undefined {
  const text = (description ?? '').replace(/\r\n?/g, '\n').trim()
  if (!text) return undefined
  return text.replace(/([^\n])\n(?=[^\n])/g, '$1  \n')
}

/** URL of the largest size offered. */
export function photoUrl(photo: StravaPhoto): string | undefined {
  const sizes = Object.entries(photo.urls ?? {})
    .map(([size, url]) => ({ size: Number(size), url }))
    .filter((s) => typeof s.url === 'string')
  sizes.sort((a, b) => (b.size || 0) - (a.size || 0))
  return sizes[0]?.url
}

/** Position and time Strava knows about a photo, in the shape the placement logic takes. */
export function photoMeta(photo: StravaPhoto): PhotoMeta {
  const meta: PhotoMeta = {}
  const [lat, lon] = photo.location ?? []
  if (typeof lat === 'number' && typeof lon === 'number') meta.gps = { lat, lon }
  const time = photo.created_at ? Date.parse(photo.created_at) : NaN
  if (Number.isFinite(time)) meta.time = time
  return meta
}

/** Append the photos to the text as one strip (consecutive references), with their captions. */
export function appendPhotoStrip(
  text: string | undefined,
  photos: { id: string; caption?: string | null }[],
): string | undefined {
  if (photos.length === 0) return text
  const strip = photos.map((p) => mediaRef(p.id, p.caption ?? '')).join('\n')
  return text ? `${text}\n\n${strip}` : strip
}
