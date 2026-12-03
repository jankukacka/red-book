import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// MapLibre resolves its worker relative to its own module URL. Vite's dependency
// pre-bundling moves the main module, so that relative URL breaks in dev.
// Point it at the worker file explicitly; Vite emits it as an asset in builds.
setWorkerUrl(workerUrl)

export * from 'maplibre-gl'
