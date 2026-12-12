import type { MediaItem } from '../model/types'

// Thumbnail object URLs, one per media item. Keyed by its loader, which is kept when an
// edit (e.g. placing it on the map) copies the item, so the cache lives as long as the photo.
const thumbs = new WeakMap<MediaItem['loadThumb'], Promise<string>>()

export function thumbUrl(item: MediaItem): Promise<string> {
  const key = item.loadThumb
  let url = thumbs.get(key)
  if (!url) {
    url = item.loadThumb().then((blob) => URL.createObjectURL(blob))
    // Don't cache failures; a later attempt may succeed.
    url.catch(() => thumbs.delete(key))
    thumbs.set(key, url)
  }
  return url
}
