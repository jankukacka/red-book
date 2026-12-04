<script lang="ts">
  import { Map as MapLibreMap, NavigationControl, ScaleControl, type GeoJSONSource } from './maplibre'
  import 'maplibre-gl/dist/maplibre-gl.css'
  import { onMount } from 'svelte'
  import type { Entry, Track } from '../model/types'
  import { unionBounds } from '../model/stats'
  import { ACTIVE_TRACK_COLOR, MAP_STYLE_URL, TRACK_COLOR } from './config'
  import { tracksToGeoJson } from './geojson'

  let { entries, activeId }: { entries: Entry[]; activeId: string | undefined } = $props()

  const activeFilter = (id: string | undefined) =>
    ['==', ['get', 'entryId'], id ?? ''] as ['==', ['get', string], string]

  let container: HTMLDivElement
  let map: MapLibreMap | undefined
  let ready = $state(false)

  onMount(() => {
    const m = new MapLibreMap({
      container,
      style: MAP_STYLE_URL,
      center: [14.4, 50.08],
      zoom: 5,
    })
    m.addControl(new NavigationControl(), 'top-right')
    m.addControl(new ScaleControl(), 'bottom-left')

    m.on('load', () => {
      m.addSource('tracks', { type: 'geojson', data: tracksToGeoJson([]) })
      const layout = { 'line-join': 'round', 'line-cap': 'round' } as const
      // All tracks in grey…
      m.addLayer({
        id: 'tracks-casing',
        type: 'line',
        source: 'tracks',
        layout,
        paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.8 },
      })
      m.addLayer({
        id: 'tracks-line',
        type: 'line',
        source: 'tracks',
        layout,
        paint: { 'line-color': TRACK_COLOR, 'line-width': 3, 'line-opacity': 0.85 },
      })
      // …and the active one again on top, in red.
      m.addLayer({
        id: 'active-track-casing',
        type: 'line',
        source: 'tracks',
        layout,
        filter: activeFilter(undefined),
        paint: { 'line-color': '#ffffff', 'line-width': 8 },
      })
      m.addLayer({
        id: 'active-track-line',
        type: 'line',
        source: 'tracks',
        layout,
        filter: activeFilter(undefined),
        paint: { 'line-color': ACTIVE_TRACK_COLOR, 'line-width': 4.5 },
      })
      ready = true
    })

    map = m
    return () => m.remove()
  })

  // Entries are replaced on every text edit; redraw/refit only when the tracks change.
  let drawnTracks: Track[] = []

  $effect(() => {
    if (!ready || !map) return
    const tracks = entries.map((e) => e.track)
    if (tracks.length === drawnTracks.length && tracks.every((t, i) => t === drawnTracks[i])) return
    drawnTracks = tracks

    map.getSource<GeoJSONSource>('tracks')?.setData(tracksToGeoJson(entries))
    const bounds = unionBounds(entries.map((e) => e.bounds))
    if (bounds) map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 800 })
  })

  $effect(() => {
    if (!ready || !map) return
    const filter = activeFilter(activeId)
    map.setFilter('active-track-casing', filter)
    map.setFilter('active-track-line', filter)
  })
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    width: 100%;
    height: 100%;
  }
</style>
