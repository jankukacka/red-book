import { entryFromGpx, sortEntries } from '../model/entry'
import type { Entry } from '../model/types'

/** The diary currently open. Becomes a list of diaries in the multi-diary slice. */
class DiaryState {
  // Raw: tracks can have tens of thousands of points; deep proxies would be wasteful.
  entries = $state.raw<Entry[]>([])
  errors = $state<string[]>([])

  async addFiles(files: Iterable<File>) {
    const added: Entry[] = []
    const errors: string[] = []
    for (const file of files) {
      if (!/\.gpx$/i.test(file.name)) {
        errors.push(`${file.name}: not a GPX file.`)
        continue
      }
      try {
        added.push(entryFromGpx(await file.text(), file.name))
      } catch (e) {
        errors.push(`${file.name}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    if (added.length > 0) this.entries = sortEntries([...this.entries, ...added])
    this.errors = errors
  }
}

export const diary = new DiaryState()
