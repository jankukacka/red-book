import * as v from 'valibot'

export const MANIFEST_FORMAT = 'red-book-diary'
export const SCHEMA_VERSION = 1

export class ManifestError extends Error {
  override name = 'ManifestError'
}

/** Relative path inside the bundle. No absolute paths, backslashes, drive letters or `..`. */
export function isSafeBundlePath(path: string): boolean {
  if (path === '' || path.startsWith('/') || /[\\:]/.test(path)) return false
  return path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}

const NonEmpty = v.pipe(v.string(), v.trim(), v.nonEmpty('must not be empty'))
const BundlePath = v.pipe(v.string(), v.check(isSafeBundlePath, 'must be a relative path inside the bundle'))

const PositiveInt = v.pipe(v.number(), v.integer(), v.minValue(1))
const IsoTime = v.pipe(
  v.string(),
  v.check((s) => Number.isFinite(Date.parse(s)), 'must be an ISO date-time'),
)

const MediaSchema = v.object({
  id: NonEmpty,
  /** 'photo' for now. Unknown types are skipped by the loader, not rejected here. */
  type: v.string(),
  file: BundlePath,
  thumb: v.optional(BundlePath),
  fileName: v.optional(v.string()),
  width: v.optional(PositiveInt),
  height: v.optional(PositiveInt),
  time: v.optional(IsoTime),
  position: v.optional(
    v.object({
      lat: v.pipe(v.number(), v.minValue(-90), v.maxValue(90)),
      lon: v.pipe(v.number(), v.minValue(-180), v.maxValue(180)),
    }),
  ),
  /** Unknown values (from a newer app) are dropped, not rejected: the position still counts. */
  placement: v.fallback(v.optional(v.picklist(['gps', 'time', 'manual'])), undefined),
})

const ManifestEntrySchema = v.object({
  id: NonEmpty,
  title: v.optional(v.string()),
  track: BundlePath,
  text: v.optional(BundlePath),
  media: v.optional(v.array(MediaSchema)),
})

const ManifestSchema = v.pipe(
  v.object({
    format: v.literal(MANIFEST_FORMAT),
    schemaVersion: v.pipe(v.number(), v.integer(), v.minValue(1)),
    id: NonEmpty,
    title: v.string(),
    description: v.optional(v.string()),
    entries: v.array(ManifestEntrySchema),
  }),
  v.check(
    (m) => new Set(m.entries.map((e) => e.id)).size === m.entries.length,
    'entry ids must be unique',
  ),
  v.check((m) => {
    const ids = m.entries.flatMap((e) => (e.media ?? []).map((x) => x.id))
    return new Set(ids).size === ids.length
  }, 'media ids must be unique'),
)

export type Manifest = v.InferOutput<typeof ManifestSchema>
export type ManifestEntry = Manifest['entries'][number]
export type ManifestMedia = NonNullable<ManifestEntry['media']>[number]

/** Validate parsed manifest JSON. Unknown fields are dropped (forward compatible within a version). */
export function parseManifest(json: unknown): Manifest {
  const version = (json as { schemaVersion?: unknown } | null)?.schemaVersion
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    throw new ManifestError(
      `Diary uses format version ${version}; this app supports up to ${SCHEMA_VERSION}. Update the app.`,
    )
  }

  const result = v.safeParse(ManifestSchema, json)
  if (!result.success) {
    const details = result.issues
      .slice(0, 5)
      .map((issue) => {
        const path = issue.path?.map((p) => String(p.key)).join('.')
        return path ? `${path}: ${issue.message}` : issue.message
      })
      .join('; ')
    throw new ManifestError(`Invalid manifest.json: ${details}`)
  }
  return result.output
}
