import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js'
import { exportImage, type Resized } from '../media/image'
import { MANIFEST_FORMAT, SCHEMA_VERSION, type Manifest, type ManifestMedia } from '../model/manifest'
import { slugify } from '../model/slug'
import type { Diary, MediaItem } from '../model/types'
import './zip' // shared zip.js configuration

export interface ExportOptions {
  /** Prepare a photo for the bundle. Default: shrink to 2560 px JPEG unless already small. */
  prepareImage?: (blob: Blob, width?: number, height?: number) => Promise<Resized>
  /** Called after each photo: (done, total). */
  onProgress?: (done: number, total: number) => void
}

/** Size of each exported photo, keyed by media id (may differ from the original after resizing). */
export type ExportedSizes = Map<string, { width?: number; height?: number }>

/**
 * Manifest for a diary. Files: tracks/<id>.gpx, entries/<id>.md (only if there is text),
 * media/<mediaId>.jpg and thumbs/<mediaId>.jpg.
 */
export function diaryToManifest(diary: Diary, sizes: ExportedSizes = new Map()): Manifest {
  return {
    format: MANIFEST_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id: diary.id,
    title: diary.title,
    ...(diary.description ? { description: diary.description } : {}),
    entries: diary.entries.map((e) => ({
      id: e.id,
      title: e.title,
      track: trackPath(e.id),
      ...(hasText(e.text) ? { text: textPath(e.id) } : {}),
      ...(e.media.length > 0 ? { media: e.media.map((m) => mediaToManifest(m, sizes)) } : {}),
    })),
  }
}

function mediaToManifest(m: MediaItem, sizes: ExportedSizes): ManifestMedia {
  const size = sizes.get(m.id) ?? { width: m.width, height: m.height }
  return {
    id: m.id,
    type: m.type,
    file: mediaPath(m.id),
    thumb: thumbPath(m.id),
    fileName: m.fileName,
    ...(size.width ? { width: size.width } : {}),
    ...(size.height ? { height: size.height } : {}),
    ...(m.time !== undefined ? { time: new Date(m.time).toISOString() } : {}),
    ...(m.position ? { position: m.position, placement: m.placement } : {}),
  }
}

export async function exportDiaryZip(diary: Diary, options: ExportOptions = {}): Promise<Blob> {
  const { prepareImage = exportImage, onProgress } = options
  const zip = new ZipWriter(new BlobWriter('application/zip'))
  const sizes: ExportedSizes = new Map()
  const total = diary.entries.reduce((n, e) => n + e.media.length, 0)
  let done = 0

  for (const e of diary.entries) {
    await zip.add(trackPath(e.id), new BlobReader(e.gpxFile))
    if (hasText(e.text)) await zip.add(textPath(e.id), new TextReader(e.text))
    for (const m of e.media) {
      const image = await prepareImage(await m.loadFile(), m.width, m.height)
      sizes.set(m.id, { width: image.width, height: image.height })
      // JPEGs are already compressed: store, don't deflate.
      await zip.add(mediaPath(m.id), new BlobReader(image.blob), { level: 0 })
      await zip.add(thumbPath(m.id), new BlobReader(await m.loadThumb()), { level: 0 })
      onProgress?.(++done, total)
    }
  }

  const manifest = diaryToManifest(diary, sizes)
  await zip.add('manifest.json', new TextReader(JSON.stringify(manifest, null, 2)))
  return zip.close()
}

export function exportFileName(diary: Diary): string {
  return `${slugify(diary.title) || 'diary'}.zip`
}

const trackPath = (id: string) => `tracks/${id}.gpx`
const textPath = (id: string) => `entries/${id}.md`
const mediaPath = (id: string) => `media/${id}.jpg`
const thumbPath = (id: string) => `thumbs/${id}.jpg`
const hasText = (text: string | undefined): text is string => !!text?.trim()
