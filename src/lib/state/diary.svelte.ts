import { exportDiaryZip, exportFileName } from '../bundle/export'
import { loadDiaryFromZip } from '../bundle/load'
import type { DiaryPatch, EntryPatch } from '../book/actions'
import { importPhoto, mapLimit } from '../media/import'
import { buildEntry, fileStem, sortEntries, sortMedia } from '../model/entry'
import { removeMediaRefs } from '../model/mediaRefs'
import { uniqueSlug } from '../model/slug'
import type { Diary, Entry, MediaItem } from '../model/types'

/** The diary currently open. Becomes a list of diaries in the multi-diary slice. */
class DiaryState {
  // Raw: tracks can have tens of thousands of points; deep proxies would be wasteful.
  // Every change replaces objects; unchanged entries (and their tracks) keep identity.
  current = $state.raw<Diary | undefined>(undefined)
  messages = $state<string[]>([])
  loading = $state(false)
  editing = $state(false)
  /** Changes since last open/export. Nothing is persisted yet (slice 8). */
  dirty = $state(false)
  /** Long-running work (photo import, export), shown in the toolbar. */
  busy = $state<string | undefined>(undefined)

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
          this.current = diary
          this.dirty = false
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
        this.current = { ...base, entries: sortEntries([...base.entries, ...added]) }
        this.dirty = true
      }
    } finally {
      this.messages = messages
      this.loading = false
    }
  }

  close() {
    this.current = undefined
    this.messages = []
    this.editing = false
    this.dirty = false
  }

  updateDiary(patch: DiaryPatch) {
    if (!this.current) return
    this.current = { ...this.current, ...patch }
    this.dirty = true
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
          `${unplaced} of ${added.length} photos have no GPS and no time matching the track; they won't show on the map.`,
        )
      }
    } finally {
      this.busy = undefined
      this.messages = messages
    }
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
      const blob = await exportDiaryZip(this.current, {
        onProgress: (done, total) => (this.busy = `Exporting photos ${done}/${total}…`),
      })
      download(blob, exportFileName(this.current))
      this.dirty = false
    } finally {
      this.busy = undefined
    }
  }

  private mapEntries(fn: (entries: Entry[]) => Entry[]) {
    if (!this.current) return
    this.current = { ...this.current, entries: fn(this.current.entries) }
    this.dirty = true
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
