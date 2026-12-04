import type { MediaItem } from '../model/types'

// Thumbnail object URLs, one per media item. MediaItem objects are stable across edits,
// so a WeakMap keyed by them caches for exactly as long as the item exists.
const thumbs = new WeakMap<MediaItem, Promise<string>>()

export function thumbUrl(item: MediaItem): Promise<string> {
  let url = thumbs.get(item)
  if (!url) {
    url = item.loadThumb().then((blob) => URL.createObjectURL(blob))
    // Don't cache failures; a later attempt may succeed.
    url.catch(() => thumbs.delete(item))
    thumbs.set(item, url)
  }
  return url
}
