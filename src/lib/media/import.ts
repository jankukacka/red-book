import exifr from 'exifr'
import { parseExifDateTime, placePhoto, type PhotoMeta } from '../model/placement'
import type { MediaItem, Track } from '../model/types'
import { decodeImage, isHeic, makeExportJpeg, makeThumb } from './image'

export async function readPhotoMeta(file: Blob): Promise<PhotoMeta> {
  const meta: PhotoMeta = {}
  try {
    const tags = await exifr.parse(file, {
      pick: ['DateTimeOriginal', 'CreateDate', 'OffsetTimeOriginal', 'OffsetTime'],
      reviveValues: false,
    })
    meta.time = parseExifDateTime(
      tags?.DateTimeOriginal ?? tags?.CreateDate,
      tags?.OffsetTimeOriginal ?? tags?.OffsetTime,
    )
  } catch {
    // No or unreadable EXIF: fine, the photo just won't be placed by time.
  }
  try {
    const gps = await exifr.gps(file)
    if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
      meta.gps = { lat: gps.latitude, lon: gps.longitude }
    }
  } catch {
    // No GPS.
  }
  return meta
}

/**
 * Read metadata, place on the track, make a thumbnail. The original file is kept as is,
 * except HEIC: converted once to the export JPEG (≤ 2560 px), so viewing and export
 * never have to run the slow HEIC decoder again. `known` is metadata from elsewhere (e.g.
 * Strava, which strips EXIF); it wins over what the file says.
 */
export async function importPhoto(
  file: File,
  id: string,
  track: Track,
  known: PhotoMeta = {},
): Promise<MediaItem> {
  const meta = { ...(await readPhotoMeta(file)), ...known }
  const bitmap = await decodeImage(file)
  let full: Blob = file
  // Read size before close(): a closed bitmap reports 0×0.
  let { width, height } = bitmap
  let thumb: Blob
  try {
    thumb = (await makeThumb(bitmap)).blob
    if (await isHeic(file)) {
      const converted = await makeExportJpeg(bitmap)
      ;({ blob: full, width, height } = converted)
    }
  } finally {
    bitmap.close()
  }
  const { position, placement } = placePhoto(meta, track)
  return {
    id,
    type: 'photo',
    fileName: file.name,
    width,
    height,
    time: meta.time,
    position,
    placement,
    loadFile: async () => full,
    loadThumb: async () => thumb,
  }
}

/** Run `fn` over items with at most `limit` in flight; results keep input order. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i], i) }
      } catch (reason) {
        results[i] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
