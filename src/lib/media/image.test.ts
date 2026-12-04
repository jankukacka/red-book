import { describe, expect, it } from 'vitest'
import { isHeicHeader, isJpeg } from './image'

const header = (brand: string) =>
  new Uint8Array([0, 0, 0, 0x18, ...[...`ftyp${brand}`].map((c) => c.charCodeAt(0))])

describe('isHeicHeader', () => {
  it('recognises HEIC brands', () => {
    expect(isHeicHeader(header('heic'))).toBe(true)
    expect(isHeicHeader(header('mif1'))).toBe(true)
  })

  it('rejects other ISO-BMFF files and short input', () => {
    expect(isHeicHeader(header('isom'))).toBe(false) // MP4
    expect(isHeicHeader(header('avif'))).toBe(false)
    expect(isHeicHeader(new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false)
  })
})

describe('isJpeg', () => {
  it('checks magic bytes', async () => {
    expect(await isJpeg(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])]))).toBe(true)
    expect(await isJpeg(new Blob([header('heic')]))).toBe(false)
  })
})
