// @vitest-environment jsdom
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js'
import { describe, expect, it } from 'vitest'
import { loadDiaryFromZip } from './load'
import { findRoot } from './zip'

const gpx = (name: string, t: string) => `<gpx xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>${name}</name><trkseg>
    <trkpt lat="50" lon="14"><time>${t}</time></trkpt>
    <trkpt lat="50.01" lon="14"><time>${t}</time></trkpt>
  </trkseg></trk></gpx>`

async function makeZip(files: Record<string, string>): Promise<Blob> {
  const writer = new ZipWriter(new BlobWriter('application/zip'))
  for (const [name, content] of Object.entries(files)) {
    await writer.add(name, new TextReader(content))
  }
  return writer.close()
}

const manifest = {
  format: 'red-book-diary',
  schemaVersion: 1,
  id: 'd1',
  title: 'Test trip',
  description: 'Two days',
  entries: [
    // Manifest order is kept, even if not chronological.
    { id: 'b', track: 'tracks/b.gpx', text: 'entries/b.md' },
    { id: 'a', title: 'Custom title', track: 'tracks/a.gpx' },
  ],
}

describe('loadDiaryFromZip', () => {
  it('loads manifest, tracks and text', async () => {
    const zip = await makeZip({
      'manifest.json': JSON.stringify(manifest),
      'tracks/a.gpx': gpx('Track A', '2024-06-01T08:00:00Z'),
      'tracks/b.gpx': gpx('Track B', '2024-06-02T08:00:00Z'),
      'entries/b.md': '# Hello\n\nDay two.',
    })
    const { diary, warnings } = await loadDiaryFromZip(zip)
    expect(warnings).toEqual([])
    expect(diary.title).toBe('Test trip')
    expect(diary.description).toBe('Two days')
    expect(diary.entries.map((e) => [e.id, e.title])).toEqual([
      ['b', 'Track B'],
      ['a', 'Custom title'],
    ])
    expect(diary.entries[0].text).toContain('Day two.')
    expect(diary.entries[1].text).toBeUndefined()
  })

  it('accepts a zip with everything inside one top-level folder', async () => {
    const zip = await makeZip({
      'my-trip/manifest.json': JSON.stringify(manifest),
      'my-trip/tracks/a.gpx': gpx('A', '2024-06-01T08:00:00Z'),
      'my-trip/tracks/b.gpx': gpx('B', '2024-06-02T08:00:00Z'),
      'my-trip/entries/b.md': 'text',
    })
    const { diary } = await loadDiaryFromZip(zip)
    expect(diary.entries).toHaveLength(2)
  })

  it('skips entries with missing files and reports a warning', async () => {
    const zip = await makeZip({
      'manifest.json': JSON.stringify(manifest),
      'tracks/a.gpx': gpx('A', '2024-06-01T08:00:00Z'),
    })
    const { diary, warnings } = await loadDiaryFromZip(zip)
    expect(diary.entries.map((e) => e.id)).toEqual(['a'])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(/"b" skipped: Missing file/)
  })

  it('rejects zips without a manifest and non-zip files', async () => {
    const noManifest = await makeZip({ 'tracks/a.gpx': gpx('A', '2024-06-01T08:00:00Z') })
    await expect(loadDiaryFromZip(noManifest)).rejects.toThrow(/manifest.json/)
    await expect(loadDiaryFromZip(new Blob(['not a zip']))).rejects.toThrow(/valid zip/)
  })

  it('rejects invalid manifest JSON', async () => {
    const zip = await makeZip({ 'manifest.json': '{ nope' })
    await expect(loadDiaryFromZip(zip)).rejects.toThrow(/not valid JSON/)
  })
})

describe('samples/demo-diary', () => {
  it('loads without warnings', async () => {
    const raw = import.meta.glob<string>('/samples/demo-diary/**/*', {
      query: '?raw',
      import: 'default',
      eager: true,
    })
    const files = Object.fromEntries(
      Object.entries(raw).map(([path, content]) => [path.replace('/samples/demo-diary/', ''), content]),
    )
    expect(Object.keys(files)).toContain('manifest.json')
    const { diary, warnings } = await loadDiaryFromZip(await makeZip(files))
    expect(warnings).toEqual([])
    expect(diary.entries.map((e) => e.title)).toEqual([
      'Day 1: Up into the forest',
      'Kvilda – Železná Ruda',
    ])
    expect(diary.entries[0].stats.distanceM).toBeGreaterThan(30_000)
  })
})

describe('findRoot', () => {
  it('finds root or single top-level folder', () => {
    expect(findRoot(['manifest.json', 'a/manifest.json'])).toBe('')
    expect(findRoot(['trip/manifest.json', '__MACOSX/manifest.json'])).toBe('trip/')
    expect(findRoot(['a/manifest.json', 'b/manifest.json'])).toBeUndefined()
    expect(findRoot(['a/b/manifest.json'])).toBeUndefined()
  })
})
