// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { buildEntry } from '../model/entry'
import { parseManifest } from '../model/manifest'
import type { Diary, MediaItem } from '../model/types'
import { diaryToManifest, exportDiaryZip, exportFileName } from './export'
import { loadDiaryFromZip } from './load'

const gpx = (t: string) => `<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>GPX name</name><trkseg>
  <trkpt lat="50" lon="14"><ele>300</ele><time>${t}</time></trkpt>
  <trkpt lat="50.05" lon="14.02"><ele>360</ele><time>${t}</time></trkpt>
</trkseg></trk></gpx>`

const diary: Diary = {
  id: 'd-1',
  title: 'Šumava 2024',
  description: 'Short trip',
  entries: [
    buildEntry({
      id: 'day-1',
      title: 'Day one',
      gpx: gpx('2024-06-14T06:40:00Z'),
      trackSource: 'Ride 1.gpx',
      text: 'Hello **world**',
    }),
    buildEntry({ id: 'day-2', gpx: gpx('2024-06-15T06:40:00Z'), trackSource: 'r2.gpx', text: '  ' }),
  ],
}

describe('export', () => {
  it('produces a manifest that validates', () => {
    const manifest = diaryToManifest(diary)
    expect(parseManifest(JSON.parse(JSON.stringify(manifest)))).toEqual(manifest)
    expect(manifest.entries[1]).not.toHaveProperty('text') // whitespace-only text is dropped
  })

  it('round-trips through zip', async () => {
    const { diary: loaded, warnings } = await loadDiaryFromZip(await exportDiaryZip(diary))
    expect(warnings).toEqual([])
    expect(loaded.id).toBe('d-1')
    expect(loaded.title).toBe('Šumava 2024')
    expect(loaded.description).toBe('Short trip')
    expect(loaded.entries.map((e) => [e.id, e.title, e.text])).toEqual([
      ['day-1', 'Day one', 'Hello **world**'],
      ['day-2', 'GPX name', undefined],
    ])
    expect(loaded.entries[0].stats).toEqual(diary.entries[0].stats)
    expect(await loaded.entries[0].gpxFile.text()).toBe(await diary.entries[0].gpxFile.text())
  })

  it('round-trips photos with placement, using prepared images', async () => {
    const photo = (id: string, extra: Partial<MediaItem> = {}): MediaItem => ({
      id,
      type: 'photo',
      fileName: `${id}.jpg`,
      width: 4000,
      height: 3000,
      loadFile: async () => new Blob([`full-${id}`]),
      loadThumb: async () => new Blob([`thumb-${id}`]),
      ...extra,
    })
    const withPhotos: Diary = {
      ...diary,
      entries: [
        {
          ...diary.entries[0],
          media: [
            photo('p1', {
              time: Date.parse('2024-06-14T07:00:00Z'),
              position: { lat: 50.01, lon: 14.01 },
              placement: 'time',
            }),
            photo('p2'), // no time, no position: text only
          ],
        },
        diary.entries[1],
      ],
    }
    const progress: number[] = []
    const zip = await exportDiaryZip(withPhotos, {
      // Stand-in for the canvas resize (no image decoding in jsdom).
      prepareImage: async (blob) => ({ blob: new Blob(['small-', blob]), width: 2560, height: 1920 }),
      onProgress: (done) => progress.push(done),
    })
    expect(progress).toEqual([1, 2])

    const { diary: loaded, warnings } = await loadDiaryFromZip(zip)
    expect(warnings).toEqual([])
    const [p1, p2] = loaded.entries[0].media
    expect(p1).toMatchObject({
      id: 'p1',
      fileName: 'p1.jpg',
      width: 2560,
      height: 1920,
      time: Date.parse('2024-06-14T07:00:00Z'),
      position: { lat: 50.01, lon: 14.01 },
      placement: 'time',
    })
    expect(await (await p1.loadFile()).text()).toBe('small-full-p1')
    expect(await (await p1.loadThumb()).text()).toBe('thumb-p1')
    expect(p2.position).toBeUndefined()
    expect(p2.time).toBeUndefined()
    expect(loaded.entries[1].media).toEqual([])
  })

  it('names the file after the title', () => {
    expect(exportFileName(diary)).toBe('sumava-2024.zip')
    expect(exportFileName({ ...diary, title: '!!!' })).toBe('diary.zip')
  })
})
