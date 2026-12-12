import { exportDiaryZip, exportFileName } from '../bundle/export'
import { loadDiaryFromZip } from '../bundle/load'
import type { DiaryPatch, EntryPatch } from '../book/actions'
import { importPhoto, mapLimit } from '../media/import'
import { buildEntry, fileStem, replaceTrack, sortEntries, sortMedia } from '../model/entry'
import { removeMediaRefs } from '../model/mediaRefs'
import { fetchBundle, parseBundleUrl } from '../remote/fetchBundle'
import { DIARY_PREFIX, type S3Store } from '../remote/s3'
import { uniqueSlug } from '../model/slug'
import type { Diary, Entry, LatLon, MediaItem } from '../model/types'
import { DraftStore } from '../storage/draft'
import { idbKV } from '../storage/kv'

/** The diary currently open. Becomes a list of diaries in the multi-diary slice. */
class DiaryState {
  // Raw: tracks can have tens of thousands of points; deep proxies would be wasteful.
  // Every change replaces objects; unchanged entries (and their tracks) keep identity.
  current = $state.raw<Diary | undefined>(undefined)
  messages = $state<string[]>([])
  loading = $state(false)
  editing = $state(false)
  /** Changes since last open/export. (They are autosaved in the browser, but not in a zip.) */
  dirty = $state(false)
  /** Long-running work (photo import, export), shown in the toolbar. */
  busy = $state<string | undefined>(undefined)
  /** A change is waiting to be written to browser storage. */
  saving = $state(false)

  /** The zip the current diary was opened from; its photos are read lazily from it. */
  private zip: Blob | undefined
  private drafts = new DraftStore(idbKV())
  private saveTimer: ReturnType<typeof setTimeout> | undefined
  /** Saves (and clears) run one after another. */
  private saveChain: Promise<void> = Promise.resolve()
  private saveErrorShown = false
  private persistRequested = false

  /** On startup: reopen whatever was open before the reload. */
  async restore() {
    this.loading = true
    try {
      const restored = await this.drafts.load()
      if (!restored || this.current) return
      this.current = restored.diary
      this.zip = restored.zip
      this.dirty = restored.dirty
      this.messages = restored.warnings
    } catch (e) {
      this.messages = [`Could not restore the last diary: ${errorText(e)}`]
    } finally {
      this.loading = false
    }
  }

  /** Autosave, debounced so typing doesn't write on every keystroke. */
  private scheduleSave(delayMs = 800) {
    clearTimeout(this.saveTimer)
    this.saving = true
    this.saveTimer = setTimeout(() => {
      const snapshot = this.current
      const state = { dirty: this.dirty, zip: this.zip }
      this.saveChain = this.saveChain
        .then(async () => {
          if (!snapshot) return
          if (state.dirty) this.requestPersistentStorage()
          await this.drafts.save({ diary: snapshot, ...state })
        })
        .catch((e) => {
          if (this.saveErrorShown) return
          this.saveErrorShown = true
          this.messages = [
            ...this.messages,
            `Can't save in this browser (${errorText(e)}). Export to keep your changes.`,
          ]
        })
        .finally(() => {
          if (this.current === snapshot) this.saving = false
        })
    }, delayMs)
  }

  /** Ask the browser not to evict our storage under pressure (may prompt in Firefox). */
  private requestPersistentStorage() {
    if (this.persistRequested) return
    this.persistRequested = true
    navigator.storage?.persist?.().catch(() => {})
  }

  private setDiary(diary: Diary | undefined, dirty: boolean) {
    this.current = diary
    this.dirty = dirty
    this.scheduleSave()
  }

  /** .zip opens a diary (replacing the current one); .gpx files are added as entries. */
  async openFiles(files: File[]) {
    const messages: string[] = []
    this.loading = true
    try {
      const zips = files.filter((f) => /\.zip$/i.test(f.name))
      const gpxs = files.filter((f) => /\.gpx$/i.test(f.name))
      for (const f of files) {
        if (!zips.includes(f) && !gpxs.includes(f)) messages.push(`${f.name}: not a GPX or zip file.`)
      }

      if (zips.length > 1) {
        messages.push(`Opening several diaries at once comes later; opened ${zips[0].name} only.`)
      }
      if (zips.length > 0) {
        try {
          const { diary, warnings } = await loadDiaryFromZip(zips[0])
          this.zip = zips[0]
          this.setDiary(diary, false)
          this.editing = false
          messages.push(...warnings.map((w) => `${zips[0].name}: ${w}`))
        } catch (e) {
          messages.push(`${zips[0].name}: ${errorText(e)}`)
        }
      }

      const base = this.current ?? newDiary()
      const ids = base.entries.map((e) => e.id)
      const added: Entry[] = []
      for (const f of gpxs) {
        try {
          const id = uniqueSlug(fileStem(f.name), ids)
          added.push(buildEntry({ id, gpx: await f.text(), gpxFile: f, trackSource: f.name }))
          ids.push(id)
        } catch (e) {
          messages.push(`${f.name}: ${errorText(e)}`)
        }
      }
      if (added.length > 0) {
        this.setDiary({ ...base, entries: sortEntries([...base.entries, ...added]) }, true)
      }
    } finally {
      this.messages = messages
      this.loading = false
    }
  }

  /** Download a diary zip from a link and open it (replacing the current one). */
  async openUrl(input: string) {
    await this.openDownloaded(async (onProgress) =>
      fetchBundle(parseBundleUrl(input), { onProgress }),
    )
  }

  /** Open a diary stored in the user's bucket. */
  async openFromCloud(store: S3Store, key: string) {
    await this.openDownloaded((onProgress) => store.get(key, { onProgress }))
  }

  private async openDownloaded(
    download: (onProgress: (received: number, total: number | undefined) => void) => Promise<Blob>,
  ) {
    this.loading = true
    this.messages = []
    try {
      const blob = await download((received, total) => {
        this.busy = total
          ? `Downloading… ${Math.round((received / total) * 100)}%`
          : `Downloading… ${(received / 1e6).toFixed(1)} MB`
      })
      this.busy = undefined
      const { diary, warnings } = await loadDiaryFromZip(blob)
      this.zip = blob
      this.setDiary(diary, false)
      this.editing = false
      this.messages = warnings
    } catch (e) {
      this.messages = [errorText(e)]
    } finally {
      this.busy = undefined
      this.loading = false
    }
  }

  /** Close the diary and forget the autosaved copy. */
  close() {
    clearTimeout(this.saveTimer)
    this.current = undefined
    this.zip = undefined
    this.messages = []
    this.editing = false
    this.dirty = false
    this.saving = false
    // After any save already in flight, so it can't resurrect the draft.
    this.saveChain = this.saveChain.then(() => this.drafts.clear()).catch(() => {})
  }

  updateDiary(patch: DiaryPatch) {
    if (!this.current) return
    this.setDiary({ ...this.current, ...patch }, true)
  }

  updateEntry(id: string, patch: EntryPatch) {
    this.mapEntries((entries) => entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  removeEntry(id: string) {
    this.mapEntries((entries) => entries.filter((e) => e.id !== id))
  }

  moveEntry(id: string, delta: -1 | 1) {
    this.mapEntries((entries) => {
      const i = entries.findIndex((e) => e.id === id)
      const j = i + delta
      if (i < 0 || j < 0 || j >= entries.length) return entries
      const next = [...entries]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  /** Swap an entry's GPX; text and photos stay, photos placed by time are matched again. */
  async replaceTrack(entryId: string, file: File) {
    const old = this.current?.entries.find((e) => e.id === entryId)
    if (!old) return
    const messages: string[] = []
    try {
      if (!/\.gpx$/i.test(file.name)) throw new Error('not a GPX file.')
      const { entry, placed, unplaced } = replaceTrack(old, {
        gpx: await file.text(),
        gpxFile: file,
        trackSource: file.name,
      })
      this.mapEntries((entries) => entries.map((e) => (e.id === entryId ? entry : e)))
      if (placed > 0) messages.push(`${placed} photos placed on the new track by their time.`)
      if (unplaced > 0) {
        messages.push(
          `${unplaced} photos no longer match the track by time and are off the map; place them by hand with ⌖.`,
        )
      }
    } catch (e) {
      messages.push(`${file.name}: ${errorText(e)}`)
    }
    this.messages = messages
  }

  /** Import photos into an entry: EXIF, placement on its track, thumbnails. */
  async addPhotos(entryId: string, files: File[]) {
    const entry = this.current?.entries.find((e) => e.id === entryId)
    if (!entry || !this.current) return
    const images = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name))
    const messages = files
      .filter((f) => !images.includes(f))
      .map((f) => `${f.name}: not a photo (videos come later).`)

    const taken = this.current.entries.flatMap((e) => e.media.map((m) => m.id))
    const ids = images.map((f) => {
      const id = uniqueSlug(f.name.replace(/\.[^.]+$/, ''), taken, 'photo')
      taken.push(id)
      return id
    })

    let done = 0
    this.busy = `Adding photos 0/${images.length}…`
    try {
      const results = await mapLimit(images, 3, async (file, i) => {
        const item = await importPhoto(file, ids[i], entry.track)
        this.busy = `Adding photos ${++done}/${images.length}…`
        return item
      })
      const added: MediaItem[] = []
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') added.push(r.value)
        else messages.push(`${images[i].name}: ${errorText(r.reason)}`)
      })
      if (added.length > 0) {
        this.mapEntries((entries) =>
          entries.map((e) => (e.id === entryId ? { ...e, media: sortMedia([...e.media, ...added]) } : e)),
        )
      }
      const unplaced = added.filter((m) => !m.position).length
      if (unplaced > 0) {
        messages.push(
          `${unplaced} of ${added.length} photos have no GPS and no time matching the track; place them by hand with ⌖ in the tray.`,
        )
      }
    } finally {
      this.busy = undefined
      this.messages = messages
    }
  }

  /** Put a photo on the map by hand (`position`), or take it off the map (`undefined`). */
  placeMedia(entryId: string, mediaId: string, position: LatLon | undefined) {
    this.mapEntries((entries) =>
      entries.map((e) =>
        e.id === entryId
          ? {
              ...e,
              media: e.media.map((m) =>
                m.id === mediaId
                  ? { ...m, position, placement: position ? ('manual' as const) : undefined }
                  : m,
              ),
            }
          : e,
      ),
    )
  }

  /** Remove a photo from the entry, and its references from the text. */
  removeMedia(entryId: string, mediaId: string) {
    this.mapEntries((entries) =>
      entries.map((e) =>
        e.id === entryId
          ? {
              ...e,
              media: e.media.filter((m) => m.id !== mediaId),
              text: e.text === undefined ? undefined : removeMediaRefs(e.text, mediaId),
            }
          : e,
      ),
    )
  }

  async export() {
    if (!this.current) return
    this.busy = 'Exporting…'
    try {
      download(await this.buildZip(this.current), exportFileName(this.current))
      this.markExported()
    } finally {
      this.busy = undefined
    }
  }

  /** Export the diary and upload it to the bucket as `diaries/<fileName>`. */
  async saveToCloud(store: S3Store, fileName: string) {
    if (!this.current) return
    this.busy = 'Exporting…'
    try {
      const blob = await this.buildZip(this.current)
      await store.put(`${DIARY_PREFIX}${fileName}`, blob, (sent, total) => {
        this.busy = `Uploading… ${Math.round((sent / total) * 100)}%`
      })
      this.markExported()
    } finally {
      this.busy = undefined
    }
  }

  private buildZip(diary: Diary) {
    return exportDiaryZip(diary, {
      onProgress: (done, total) => (this.busy = `Exporting photos ${done}/${total}…`),
    })
  }

  private markExported() {
    this.dirty = false
    this.scheduleSave(0)
  }

  private mapEntries(fn: (entries: Entry[]) => Entry[]) {
    if (!this.current) return
    this.setDiary({ ...this.current, entries: fn(this.current.entries) }, true)
  }
}

function newDiary(): Diary {
  return { id: crypto.randomUUID(), title: 'Untitled diary', entries: [] }
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export const diary = new DiaryState()
