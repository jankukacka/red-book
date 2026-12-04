import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js'
import { MANIFEST_FORMAT, SCHEMA_VERSION, type Manifest } from '../model/manifest'
import { slugify } from '../model/slug'
import type { Diary } from '../model/types'
import './zip' // shared zip.js configuration

/** Manifest for a diary. Files go to tracks/<id>.gpx and entries/<id>.md (only if there is text). */
export function diaryToManifest(diary: Diary): Manifest {
  return {
    format: MANIFEST_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id: diary.id,
    title: diary.title,
    ...(diary.description ? { description: diary.description } : {}),
    entries: diary.entries.map((e) => ({
      id: e.id,
      title: e.title,
      track: trackPath(e.id),
      ...(hasText(e.text) ? { text: textPath(e.id) } : {}),
    })),
  }
}

export async function exportDiaryZip(diary: Diary): Promise<Blob> {
  const zip = new ZipWriter(new BlobWriter('application/zip'))
  await zip.add('manifest.json', new TextReader(JSON.stringify(diaryToManifest(diary), null, 2)))
  for (const e of diary.entries) {
    await zip.add(trackPath(e.id), new BlobReader(e.gpxFile))
    if (hasText(e.text)) await zip.add(textPath(e.id), new TextReader(e.text))
  }
  return zip.close()
}

export function exportFileName(diary: Diary): string {
  return `${slugify(diary.title) || 'diary'}.zip`
}

const trackPath = (id: string) => `tracks/${id}.gpx`
const textPath = (id: string) => `entries/${id}.md`
const hasText = (text: string | undefined): text is string => !!text?.trim()
