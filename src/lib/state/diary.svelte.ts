import { loadDiaryFromZip } from '../bundle/load'
import { buildEntry, sortEntries } from '../model/entry'
import type { Diary, Entry } from '../model/types'

/** The diary currently open. Becomes a list of diaries in the multi-diary slice. */
class DiaryState {
  // Raw: tracks can have tens of thousands of points; deep proxies would be wasteful.
  current = $state.raw<Diary | undefined>(undefined)
  messages = $state<string[]>([])
  loading = $state(false)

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
          messages.push(...warnings.map((w) => `${zips[0].name}: ${w}`))
        } catch (e) {
          messages.push(`${zips[0].name}: ${errorText(e)}`)
        }
      }

      const added: Entry[] = []
      for (const f of gpxs) {
        try {
          added.push(buildEntry({ gpx: await f.text(), trackSource: f.name }))
        } catch (e) {
          messages.push(`${f.name}: ${errorText(e)}`)
        }
      }
      if (added.length > 0) {
        const base = this.current ?? { id: crypto.randomUUID(), title: 'Untitled diary', entries: [] }
        this.current = { ...base, entries: sortEntries([...base.entries, ...added]) }
      }
    } finally {
      this.messages = messages
      this.loading = false
    }
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export const diary = new DiaryState()
