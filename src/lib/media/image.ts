export const THUMB_MAX_SIDE = 480
export const EXPORT_MAX_SIDE = 2560
const THUMB_QUALITY = 0.8
const EXPORT_QUALITY = 0.85

export interface Resized {
  blob: Blob
  width: number
  height: number
}

export class ImageDecodeError extends Error {
  override name = 'ImageDecodeError'
}

/**
 * Decode with orientation applied. Uses the browser's decoder; HEIC (which only Safari
 * reads natively) falls back to libheif (WebAssembly), loaded on first use.
 */
export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    if (!(await isHeic(blob))) throw new ImageDecodeError('This image format is not supported.')
  }
  try {
    return await decodeHeic(blob)
  } catch {
    throw new ImageDecodeError('Could not decode this HEIC photo.')
  }
}

type Libheif = import('libheif-js/libheif-wasm/libheif-bundle.mjs').Libheif
let libheif: Promise<Libheif> | undefined

/** libheif compiled to WebAssembly (~2 MB chunk incl. the embedded .wasm), loaded once. */
function loadLibheif(): Promise<Libheif> {
  libheif ??= import('libheif-js/libheif-wasm/libheif-bundle.mjs')
    .then((m) => m.default())
    .catch((e) => {
      libheif = undefined // let a later photo retry
      throw e
    })
  return libheif
}

/**
 * HEIC decodes run one at a time: they are single-threaded anyway, and each holds a
 * full-resolution image in the WebAssembly heap.
 */
let heicQueue: Promise<unknown> = Promise.resolve()

function decodeHeic(blob: Blob): Promise<ImageBitmap> {
  const run = heicQueue.then(() => decodeHeicNow(blob))
  heicQueue = run.catch(() => {})
  return run
}

/** Full-resolution decode of the primary image; libheif applies the file's rotation. */
async function decodeHeicNow(blob: Blob): Promise<ImageBitmap> {
  const lib = await loadLibheif()
  const decoder = new lib.HeifDecoder()
  const images = decoder.decode(new Uint8Array(await blob.arrayBuffer()))
  try {
    const image = images.find((i) => i.is_primary()) ?? images[0]
    if (!image) throw new Error('No image in the HEIC file.')
    const pixels = new ImageData(image.get_width(), image.get_height())
    await new Promise<void>((resolve, reject) =>
      image.display(pixels, (result) => (result ? resolve() : reject(new Error('HEIC decode failed.')))),
    )
    return await createImageBitmap(pixels)
  } finally {
    for (const i of images) i.free()
    // HeifDecoder has no free(); release its context (the parsed file) ourselves.
    if (decoder.decoder) lib.heif_context_free(decoder.decoder)
    decoder.decoder = null
  }
}

/** HEIF/HEIC brands in the ISO-BMFF `ftyp` box (bytes 4–11). */
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'])

export function isHeicHeader(head: Uint8Array): boolean {
  if (head.length < 12) return false
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to))
  return ascii(4, 8) === 'ftyp' && HEIC_BRANDS.has(ascii(8, 12))
}

export async function isHeic(blob: Blob): Promise<boolean> {
  return isHeicHeader(new Uint8Array(await blob.slice(0, 12).arrayBuffer()))
}

/** Scale down so the longest side is at most `maxSide` (never up), encode as JPEG. */
export async function resizeToJpeg(
  source: ImageBitmap,
  maxSide: number,
  quality: number,
): Promise<Resized> {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height))
  const width = Math.max(1, Math.round(source.width * scale))
  const height = Math.max(1, Math.round(source.height * scale))
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is not available.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, height)
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
  return { blob, width, height }
}

export const makeThumb = (bitmap: ImageBitmap) => resizeToJpeg(bitmap, THUMB_MAX_SIDE, THUMB_QUALITY)

/** The version that goes into a bundle: JPEG, at most EXPORT_MAX_SIDE. */
export const makeExportJpeg = (bitmap: ImageBitmap) =>
  resizeToJpeg(bitmap, EXPORT_MAX_SIDE, EXPORT_QUALITY)

/** JPEG magic bytes FF D8 FF. */
export async function isJpeg(blob: Blob): Promise<boolean> {
  const head = new Uint8Array(await blob.slice(0, 3).arrayBuffer())
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
}

/**
 * Export version of a photo: the original bytes if it's already a small enough JPEG
 * (keeps quality and EXIF), otherwise re-encoded at most EXPORT_MAX_SIDE.
 */
export async function exportImage(
  blob: Blob,
  width: number | undefined,
  height: number | undefined,
): Promise<Resized> {
  const small =
    width !== undefined && height !== undefined && Math.max(width, height) <= EXPORT_MAX_SIDE
  if (small && (await isJpeg(blob))) return { blob, width, height }
  const bitmap = await decodeImage(blob)
  try {
    return await resizeToJpeg(bitmap, EXPORT_MAX_SIDE, EXPORT_QUALITY)
  } finally {
    bitmap.close()
  }
}
