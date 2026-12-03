import {
  BlobReader,
  BlobWriter,
  configure,
  TextWriter,
  ZipReader,
  type FileEntry,
} from '@zip.js/zip.js'

// Keep it simple for now: no zip.js web workers (avoids worker URL issues with Vite).
// Media is stored uncompressed, so there's little to decompress off the main thread.
configure({ useWebWorkers: false })

export class BundleError extends Error {
  override name = 'BundleError'
}

/**
 * Read access to a diary bundle. Paths are relative to the bundle root.
 * Kept open so media can be read lazily later; call close() when done.
 */
export interface Bundle {
  has(path: string): boolean
  readText(path: string, maxBytes: number): Promise<string>
  readBlob(path: string): Promise<Blob>
  close(): Promise<void>
}

export async function openZipBundle(blob: Blob): Promise<Bundle> {
  const reader = new ZipReader(new BlobReader(blob))
  let entries
  try {
    entries = await reader.getEntries()
  } catch {
    await reader.close()
    throw new BundleError('Not a valid zip file.')
  }

  const files = new Map<string, FileEntry>()
  for (const e of entries) {
    if (!e.directory) files.set(e.filename, e)
  }

  const root = findRoot([...files.keys()])
  if (root === undefined) {
    await reader.close()
    throw new BundleError('Zip does not contain a manifest.json.')
  }

  const get = (path: string) => {
    const entry = files.get(root + path)
    if (!entry) throw new BundleError(`Missing file in bundle: ${path}`)
    return entry
  }

  return {
    has: (path) => files.has(root + path),
    async readText(path, maxBytes) {
      const entry = get(path)
      if (entry.uncompressedSize > maxBytes) {
        throw new BundleError(`File too large: ${path}`)
      }
      return entry.getData(new TextWriter())
    },
    readBlob: (path) => get(path).getData(new BlobWriter()),
    close: () => reader.close(),
  }
}

/**
 * Manifest at the zip root, or inside a single top-level folder
 * (what "Compress folder" in most file managers produces).
 */
export function findRoot(fileNames: string[]): string | undefined {
  if (fileNames.includes('manifest.json')) return ''
  const nested = fileNames.filter(
    (n) => /^[^/]+\/manifest\.json$/.test(n) && !n.startsWith('__MACOSX/'),
  )
  return nested.length === 1 ? nested[0].slice(0, -'manifest.json'.length) : undefined
}
