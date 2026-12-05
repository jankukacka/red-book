import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  optimizeDeps: {
    // Lazily imported, so the dev server would only discover it on first use and then
    // re-optimize mid-session ("504 Outdated Optimize Dep"). Pre-bundle it up front.
    include: ['libheif-js/libheif-wasm/libheif-bundle.mjs'],
  },
})
