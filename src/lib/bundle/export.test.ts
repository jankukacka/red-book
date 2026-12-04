// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { buildEntry } from '../model/entry'
import { parseManifest } from '../model/manifest'
import type { Diary } from '../model/types'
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

  it('names the file after the title', () => {
    expect(exportFileName(diary)).toBe('sumava-2024.zip')
    expect(exportFileName({ ...diary, title: '!!!' })).toBe('diary.zip')
  })
})
