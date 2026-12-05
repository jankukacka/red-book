import { importPhoto, mapLimit } from '../media/import'
import { buildEntry, sortMedia } from '../model/entry'
import { uniqueSlug } from '../model/slug'
import type { Entry } from '../model/types'
import { StravaError, type StravaClient, type StravaSummaryActivity } from './api'
import { activityToGpx, appendPhotoStrip, descriptionToText, photoMeta, photoUrl } from './convert'

/** Where an imported entry's track came from; also how a second import is recognised. */
export const stravaTrackSource = (activityId: number) => `strava-${activityId}.gpx`

export interface ImportedActivity {
  entry: Entry
  /** Things that didn't work but didn't stop the import (e.g. a photo that couldn't be fetched). */
  warnings: string[]
}

/**
 * Turn one Strava activity into an entry: name → title, description → text, streams → GPX,
 * photos → media (placed by Strava's location, else matched to the track by time).
 * Uses 3 API requests (activity, streams, photos). `entryIds` and `mediaIds` are the ids taken in the diary.
 */
export async function importActivity(
  client: StravaClient,
  summary: StravaSummaryActivity,
  entryIds: string[],
  mediaIds: string[],
): Promise<ImportedActivity> {
  const activity = await client.getActivity(summary.id)
  const gpx = activityToGpx(activity, await client.getStreams(summary.id))
  const id = uniqueSlug(activity.name, entryIds, 'activity')
  const text = descriptionToText(activity.description)
  let entry = buildEntry({ id, gpx, trackSource: stravaTrackSource(summary.id), text })
  const warnings: string[] = []

  if ((activity.total_photo_count ?? summary.total_photo_count ?? 0) > 0) {
    try {
      const photos = (await client.getPhotos(summary.id)).filter((p) => photoUrl(p))
      const ids = photos.map(() => {
        const mid = uniqueSlug(`${id}-photo`, mediaIds, 'photo')
        mediaIds.push(mid)
        return mid
      })
      const results = await mapLimit(photos, 3, async (photo, i) => {
        const blob = await downloadPhoto(photoUrl(photo)!)
        const file = new File([blob], `strava-${summary.id}-${i + 1}.jpg`, { type: blob.type || 'image/jpeg' })
        return importPhoto(file, ids[i], entry.track, photoMeta(photo))
      })
      const media = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      const failed = results.length - media.length
      if (failed > 0) {
        warnings.push(
          `${failed} of ${results.length} photos could not be downloaded (Strava's picture server may not allow this app).`,
        )
      }
      const captions = new Map(photos.map((p, i) => [ids[i], p.caption]))
      const sorted = sortMedia(media)
      entry = {
        ...entry,
        media: sorted,
        text: appendPhotoStrip(
          entry.text,
          sorted.map((m) => ({ id: m.id, caption: captions.get(m.id) })),
        ),
      }
    } catch (e) {
      // Photos are a bonus; the track and text are already fine. But a limit applies to the rest too.
      if (e instanceof StravaError && e.status === 429) throw e
      warnings.push(`photos: ${e instanceof Error ? e.message : e}`)
    }
  }
  return { entry, warnings }
}

async function downloadPhoto(url: string): Promise<Blob> {
  const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.blob()
}
