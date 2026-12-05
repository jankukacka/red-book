// Minimal types for the parts of libheif-js we use (its own .d.ts doesn't cover them).
declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  export interface HeifImage {
    get_width(): number
    get_height(): number
    is_primary(): boolean
    /** Fills `target.data` with RGBA; calls back with it, or with null on failure. */
    display(
      target: { data: Uint8ClampedArray; width: number; height: number },
      callback: (result: unknown | null) => void,
    ): void
    free(): void
  }

  /** Opaque pointer into the WebAssembly heap. */
  export type HeifContext = number

  export interface HeifDecoder {
    /** The libheif context of the last decode() (freed only by the next decode()). */
    decoder: HeifContext | null
    /** All images in the file (rotation/mirroring from the file already applied). */
    decode(data: Uint8Array): HeifImage[]
  }

  export interface Libheif {
    HeifDecoder: new () => HeifDecoder
    heif_context_free(context: HeifContext): void
  }

  /** Instantiates the WebAssembly module (embedded in the bundle). */
  export default function libheif(options?: object): Libheif
}
