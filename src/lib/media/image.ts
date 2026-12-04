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
 * reads natively) falls back to libheif compiled to JS, loaded on first use (~3 MB).
 */
export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    if (!(await isHeic(blob))) throw new ImageDecodeError('This image format is not supported.')
  }
  try {
    // CSP build: no eval, so a strict Content-Security-Policy won't break it later.
    const { heicTo } = await import('heic-to/csp')
    return await heicTo({ blob, type: 'bitmap', options: { imageOrientation: 'from-image' } })
  } catch {
    throw new ImageDecodeError('Could not decode this HEIC photo.')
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
