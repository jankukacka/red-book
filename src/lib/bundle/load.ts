import { decodeImage, makeThumb } from '../media/image'
import { buildEntry } from '../model/entry'
import { parseManifest, type ManifestMedia } from '../model/manifest'
import type { Diary, Entry, MediaItem } from '../model/types'
import { BundleError, openZipBundle, type Bundle } from './zip'

const MAX_MANIFEST_BYTES = 1 << 20 // 1 MB
const MAX_TEXT_BYTES = 1 << 20 // 1 MB
const MAX_GPX_BYTES = 100 << 20 // 100 MB

export interface LoadResult {
  diary: Diary
  /** Non-fatal problems, e.g. an entry whose GPX is missing (that entry is skipped). */
  warnings: string[]
}

/**
 * Open a diary zip. On success the bundle stays open: media is read lazily from it.
 * (A BlobReader holds no OS resources, so there is nothing to leak.)
 */
export async function loadDiaryFromZip(blob: Blob): Promise<LoadResult> {
  const bundle = await openZipBundle(blob)
  try {
    return await loadDiary(bundle)
  } catch (e) {
    await bundle.close()
    throw e
  }
}

export async function loadDiary(bundle: Bundle): Promise<LoadResult> {
  let json: unknown
  try {
    json = JSON.parse(await bundle.readText('manifest.json', MAX_MANIFEST_BYTES))
  } catch (e) {
    if (e instanceof BundleError) throw e
    throw new BundleError('manifest.json is not valid JSON.')
  }
  const manifest = parseManifest(json)

  const entries: Entry[] = []
  const warnings: string[] = []
  for (const m of manifest.entries) {
    const label = `Entry "${m.title || m.id}"`
    try {
      const gpx = await bundle.readText(m.track, MAX_GPX_BYTES)
      let text: string | undefined
      if (m.text) {
        try {
          text = await bundle.readText(m.text, MAX_TEXT_BYTES)
        } catch (e) {
          warnings.push(`${label}: text not loaded (${message(e)})`)
        }
      }
      const media: MediaItem[] = []
      for (const x of m.media ?? []) {
        if (x.type !== 'photo') {
          warnings.push(`${label}: skipped ${x.type} "${x.id}" (not supported by this version)`)
        } else if (!bundle.has(x.file)) {
          warnings.push(`${label}: photo "${x.id}" missing from the bundle`)
        } else {
          media.push(mediaFromBundle(bundle, x))
        }
      }
      entries.push(
        buildEntry({ id: m.id, title: m.title, gpx, trackSource: m.track, text, media }),
      )
    } catch (e) {
      warnings.push(`${label} skipped: ${message(e)}`)
    }
  }

  return {
    diary: {
      id: manifest.id,
      title: manifest.title,
      description: manifest.description,
      entries,
    },
    warnings,
  }
}

function mediaFromBundle(bundle: Bundle, x: ManifestMedia): MediaItem {
  return bundleMediaItem(
    bundle,
    {
      id: x.id,
      type: 'photo',
      fileName: x.fileName ?? x.file.split('/').pop() ?? x.id,
      width: x.width,
      height: x.height,
      time: x.time ? Date.parse(x.time) : undefined,
      position: x.position,
      placement: x.position ? x.placement : undefined,
    },
    { file: x.file, thumb: x.thumb },
  )
}

export type MediaMeta = Omit<MediaItem, 'loadFile' | 'loadThumb' | 'bundlePath'>

/** A media item read lazily from an open bundle. A missing thumbnail is generated on demand. */
export function bundleMediaItem(
  bundle: Bundle,
  meta: MediaMeta,
  path: { file: string; thumb?: string },
): MediaItem {
  const loadFile = () => bundle.readBlob(path.file)
  const thumb = path.thumb
  return {
    ...meta,
    bundlePath: path,
    loadFile,
    loadThumb:
      thumb && bundle.has(thumb)
        ? () => bundle.readBlob(thumb)
        : async () => {
            const bitmap = await decodeImage(await loadFile())
            try {
              return (await makeThumb(bitmap)).blob
            } finally {
              bitmap.close()
            }
          },
  }
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
