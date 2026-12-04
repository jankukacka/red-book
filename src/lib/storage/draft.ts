import { bundleMediaItem, type MediaMeta } from '../bundle/load'
import { openZipBundle, type Bundle } from '../bundle/zip'
import { buildEntry } from '../model/entry'
import type { Diary, Entry, MediaItem } from '../model/types'
import type { KV } from './kv'

// The open diary is autosaved to browser storage so a reload doesn't lose it.
// Layout (all in one key-value store):
//   draft               DraftRecord (JSON: metadata, texts, media metadata)
//   blob:zip            the zip the diary was opened from, if any
//   blob:gpx:<entry>    each entry's original GPX
//   blob:media:<id>     photos added since opening (photos from the zip are referenced by path)
//   blob:thumb:<id>     their thumbnails

const DRAFT_KEY = 'draft'
const ZIP_KEY = 'blob:zip'
const gpxKey = (entryId: string) => `blob:gpx:${entryId}`
const mediaKey = (id: string) => `blob:media:${id}`
const thumbKey = (id: string) => `blob:thumb:${id}`

interface DraftMedia extends MediaMeta {
  /** Set: read from the stored zip. Unset: stored as blob:media / blob:thumb. */
  bundlePath?: { file: string; thumb?: string }
}

interface DraftEntry {
  id: string
  title: string
  trackSource: string
  text?: string
  media: DraftMedia[]
}

interface DraftRecord {
  version: 1
  savedAt: number
  /** Changed since opened/exported. */
  dirty: boolean
  hasZip: boolean
  diary: { id: string; title: string; description?: string; entries: DraftEntry[] }
}

export interface DraftState {
  diary: Diary
  dirty: boolean
  /** The zip the diary was opened from (kept so its photos can be read lazily). */
  zip?: Blob
}

export interface RestoredDraft extends DraftState {
  savedAt: number
  warnings: string[]
}

export class DraftStore {
  /** Blob last written under each key. Saves skip blobs that haven't changed. */
  private written = new Map<string, Blob>()

  constructor(private kv: KV) {}

  async save({ diary, dirty, zip }: DraftState): Promise<void> {
    const needed = new Set<string>()
    const writes: [string, unknown][] = []
    const need = (key: string, blob: Blob) => {
      needed.add(key)
      if (this.written.get(key) !== blob) writes.push([key, blob])
    }

    if (zip) need(ZIP_KEY, zip)
    const entries: DraftEntry[] = []
    for (const e of diary.entries) {
      need(gpxKey(e.id), e.gpxFile)
      const media: DraftMedia[] = []
      for (const m of e.media) {
        const { loadFile, loadThumb, bundlePath, ...meta } = m
        if (bundlePath && zip) {
          media.push({ ...meta, bundlePath })
        } else {
          need(mediaKey(m.id), await loadFile())
          need(thumbKey(m.id), await loadThumb())
          media.push(meta)
        }
      }
      entries.push({ id: e.id, title: e.title, trackSource: e.trackSource, text: e.text, media })
    }

    const record: DraftRecord = {
      version: 1,
      savedAt: Date.now(),
      dirty,
      hasZip: !!zip,
      diary: { id: diary.id, title: diary.title, description: diary.description, entries },
    }
    await this.kv.setMany([...writes, [DRAFT_KEY, record]])
    for (const [key, blob] of writes) this.written.set(key, blob as Blob)

    // Drop blobs of removed entries/photos (or a zip no longer used).
    const stale = (await this.kv.keys()).filter((k) => k.startsWith('blob:') && !needed.has(k))
    if (stale.length > 0) {
      await this.kv.delMany(stale)
      for (const k of stale) this.written.delete(k)
    }
  }

  async load(): Promise<RestoredDraft | undefined> {
    const record = await this.kv.get<DraftRecord>(DRAFT_KEY)
    if (!record || record.version !== 1) return undefined

    const warnings: string[] = []
    const remember = (key: string, blob: Blob) => (this.written.set(key, blob), blob)

    let zip: Blob | undefined
    let bundle: Bundle | undefined
    if (record.hasZip) {
      zip = await this.kv.get<Blob>(ZIP_KEY)
      if (zip) {
        remember(ZIP_KEY, zip)
        try {
          bundle = await openZipBundle(zip)
        } catch {
          warnings.push('The saved diary zip could not be read; its photos are missing.')
        }
      }
    }

    const entries: Entry[] = []
    for (const e of record.diary.entries) {
      const gpx = await this.kv.get<Blob>(gpxKey(e.id))
      if (!gpx) {
        warnings.push(`Entry "${e.title}" could not be restored (track missing).`)
        continue
      }
      remember(gpxKey(e.id), gpx)
      const media: MediaItem[] = []
      for (const m of e.media) {
        const { bundlePath, ...meta } = m
        if (bundlePath) {
          if (bundle) media.push(bundleMediaItem(bundle, meta, bundlePath))
          continue
        }
        const file = await this.kv.get<Blob>(mediaKey(m.id))
        const thumb = await this.kv.get<Blob>(thumbKey(m.id))
        if (!file || !thumb) {
          warnings.push(`Photo "${m.fileName}" could not be restored.`)
          continue
        }
        remember(mediaKey(m.id), file)
        remember(thumbKey(m.id), thumb)
        media.push({ ...meta, loadFile: async () => file, loadThumb: async () => thumb })
      }
      try {
        entries.push(
          buildEntry({
            id: e.id,
            title: e.title,
            gpx: await gpx.text(),
            gpxFile: gpx,
            trackSource: e.trackSource,
            text: e.text,
            media,
          }),
        )
      } catch {
        warnings.push(`Entry "${e.title}" could not be restored (track unreadable).`)
      }
    }

    const { id, title, description } = record.diary
    return {
      diary: { id, title, description, entries },
      dirty: record.dirty,
      zip,
      savedAt: record.savedAt,
      warnings,
    }
  }

  async clear(): Promise<void> {
    await this.kv.clear()
    this.written.clear()
  }
}
