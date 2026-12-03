import { buildEntry } from '../model/entry'
import { parseManifest } from '../model/manifest'
import type { Diary, Entry } from '../model/types'
import { BundleError, openZipBundle, type Bundle } from './zip'

const MAX_MANIFEST_BYTES = 1 << 20 // 1 MB
const MAX_TEXT_BYTES = 1 << 20 // 1 MB
const MAX_GPX_BYTES = 100 << 20 // 100 MB

export interface LoadResult {
  diary: Diary
  /** Non-fatal problems, e.g. an entry whose GPX is missing (that entry is skipped). */
  warnings: string[]
}

export async function loadDiaryFromZip(blob: Blob): Promise<LoadResult> {
  const bundle = await openZipBundle(blob)
  try {
    return await loadDiary(bundle)
  } finally {
    await bundle.close()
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
    try {
      const gpx = await bundle.readText(m.track, MAX_GPX_BYTES)
      let text: string | undefined
      if (m.text) {
        try {
          text = await bundle.readText(m.text, MAX_TEXT_BYTES)
        } catch (e) {
          warnings.push(`Entry "${m.title ?? m.id}": text not loaded (${message(e)})`)
        }
      }
      entries.push(buildEntry({ id: m.id, title: m.title, gpx, trackSource: m.track, text }))
    } catch (e) {
      warnings.push(`Entry "${m.title ?? m.id}" skipped: ${message(e)}`)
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

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
