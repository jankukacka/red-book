// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { exportDiaryZip } from '../bundle/export'
import { loadDiaryFromZip } from '../bundle/load'
import { buildEntry } from '../model/entry'
import type { Diary, MediaItem } from '../model/types'
import { DraftStore } from './draft'
import { memoryKV } from './kv'

const gpx = (t: string) => `<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Ride</name><trkseg>
  <trkpt lat="50" lon="14"><time>${t}</time></trkpt>
  <trkpt lat="50.05" lon="14.02"><time>${t}</time></trkpt>
</trkseg></trk></gpx>`

function photo(id: string, extra: Partial<MediaItem> = {}): MediaItem {
  const file = new Blob([`full-${id}`])
  const thumb = new Blob([`thumb-${id}`])
  return {
    id,
    type: 'photo',
    fileName: `${id}.jpg`,
    width: 100,
    height: 80,
    loadFile: async () => file,
    loadThumb: async () => thumb,
    ...extra,
  }
}

function newDiary(): Diary {
  return {
    id: 'd1',
    title: 'Draft trip',
    entries: [
      buildEntry({
        id: 'e1',
        gpx: gpx('2024-06-14T07:00:00Z'),
        trackSource: 'e1.gpx',
        text: 'Hello ![](media:p1)',
        media: [photo('p1', { position: { lat: 50, lon: 14 }, placement: 'gps', time: 1000 })],
      }),
    ],
  }
}

describe('DraftStore', () => {
  it('restores a new diary with added photos after a "reload"', async () => {
    const kv = memoryKV()
    await new DraftStore(kv).save({ diary: newDiary(), dirty: true })

    const restored = await new DraftStore(kv).load() // fresh instance = page reload
    expect(restored?.warnings).toEqual([])
    expect(restored?.dirty).toBe(true)
    expect(restored?.zip).toBeUndefined()
    const entry = restored!.diary.entries[0]
    expect(entry.text).toBe('Hello ![](media:p1)')
    expect(entry.stats.distanceM).toBeGreaterThan(5000)
    expect(entry.media[0]).toMatchObject({
      id: 'p1',
      position: { lat: 50, lon: 14 },
      placement: 'gps',
      time: 1000,
    })
    expect(await (await entry.media[0].loadFile()).text()).toBe('full-p1')
    expect(await (await entry.media[0].loadThumb()).text()).toBe('thumb-p1')
  })

  it('references photos from the opened zip instead of copying them', async () => {
    const zip = await exportDiaryZip(newDiary(), {
      prepareImage: async (blob, width, height) => ({ blob, width: width!, height: height! }),
    })
    const { diary } = await loadDiaryFromZip(zip)
    const kv = memoryKV()
    // Edit after opening, then add a new photo.
    const edited: Diary = {
      ...diary,
      title: 'Edited',
      entries: [{ ...diary.entries[0], media: [...diary.entries[0].media, photo('p2')] }],
    }
    await new DraftStore(kv).save({ diary: edited, dirty: true, zip })

    expect(kv.data.has('blob:zip')).toBe(true)
    expect(kv.data.has('blob:media:p1')).toBe(false) // in the zip
    expect(kv.data.has('blob:media:p2')).toBe(true) // new

    const restored = await new DraftStore(kv).load()
    expect(restored?.warnings).toEqual([])
    expect(restored?.diary.title).toBe('Edited')
    const [p1, p2] = restored!.diary.entries[0].media
    expect(p1.bundlePath).toEqual({ file: 'media/p1.jpg', thumb: 'thumbs/p1.jpg' })
    expect(await (await p1.loadFile()).text()).toBe('full-p1')
    expect(await (await p2.loadFile()).text()).toBe('full-p2')
  })

  it('does not rewrite unchanged blobs and drops removed ones', async () => {
    const kv = memoryKV()
    const store = new DraftStore(kv)
    const diary = newDiary()
    await store.save({ diary, dirty: true })

    const writes: string[] = []
    const setMany = kv.setMany
    kv.setMany = async (entries) => {
      writes.push(...entries.map(([k]) => k))
      return setMany(entries)
    }
    await store.save({ diary: { ...diary, title: 'Renamed' }, dirty: true })
    expect(writes).toEqual(['draft'])

    const withoutPhoto = { ...diary, entries: [{ ...diary.entries[0], media: [] }] }
    await store.save({ diary: withoutPhoto, dirty: true })
    expect(kv.data.has('blob:media:p1')).toBe(false)
    expect(kv.data.has('blob:thumb:p1')).toBe(false)
    expect(kv.data.has('blob:gpx:e1')).toBe(true)
  })

  it('clears everything', async () => {
    const kv = memoryKV()
    const store = new DraftStore(kv)
    await store.save({ diary: newDiary(), dirty: false })
    await store.clear()
    expect(kv.data.size).toBe(0)
    expect(await store.load()).toBeUndefined()
  })
})
