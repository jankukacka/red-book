import type { Diary, Entry } from '../model/types'

export type EntryPatch = Partial<Pick<Entry, 'title' | 'text'>>
export type DiaryPatch = Partial<Pick<Diary, 'title' | 'description'>>

export interface EntryActions {
  updateEntry(id: string, patch: EntryPatch): void
  removeEntry(id: string): void
  moveEntry(id: string, delta: -1 | 1): void
  /** Swap the entry's GPX for another file, keeping its text and photos. */
  replaceTrack(id: string, file: File): void
  addPhotos(entryId: string, files: File[]): void
  removeMedia(entryId: string, mediaId: string): void
  /** Start placing a photo by hand: the next click on the map sets its position. */
  startPlacing(entryId: string, mediaId: string): void
  /**
   * Open the lightbox on this photo. Browses `order` (media ids, e.g. the photos in the
   * text) if given, otherwise all of the entry's photos.
   */
  openMedia(entryId: string, mediaId: string, order?: string[]): void
}

/** Everything the book panel can ask for. Implemented by the app state. */
export interface BookActions extends EntryActions {
  openFiles(files: File[]): void
  openUrl(url: string): void
  toggleEditing(): void
  updateDiary(patch: DiaryPatch): void
  exportDiary(): void
  /** Open the cloud dialog to save the diary (`save`) or pick one to open (`open`). */
  openCloud(mode: 'open' | 'save'): void
  closeDiary(): void
}
