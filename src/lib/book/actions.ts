import type { Diary, Entry } from '../model/types'

export type EntryPatch = Partial<Pick<Entry, 'title' | 'text'>>
export type DiaryPatch = Partial<Pick<Diary, 'title' | 'description'>>

export interface EntryActions {
  updateEntry(id: string, patch: EntryPatch): void
  removeEntry(id: string): void
  moveEntry(id: string, delta: -1 | 1): void
  addPhotos(entryId: string, files: File[]): void
  removeMedia(entryId: string, mediaId: string): void
  /** Open the lightbox on this photo, browsing the entry's photos. */
  openMedia(entryId: string, mediaId: string): void
}

/** Everything the book panel can ask for. Implemented by the app state. */
export interface BookActions extends EntryActions {
  openFiles(files: File[]): void
  toggleEditing(): void
  updateDiary(patch: DiaryPatch): void
  exportDiary(): void
  closeDiary(): void
}
