<script lang="ts">
  import {
    Map as MapLibreMap,
    NavigationControl,
    Popup,
    ScaleControl,
    type GeoJSONSource,
    type MapLayerMouseEvent,
  } from './maplibre'
  import 'maplibre-gl/dist/maplibre-gl.css'
  import { onMount } from 'svelte'
  import type { Bounds, Entry, Track } from '../model/types'
  import { containsBounds, unionBounds } from '../model/stats'
  import { ACTIVE_TRACK_COLOR, HOVER_TRACK_COLOR, MAP_STYLE_URL, TRACK_COLOR } from './config'
  import { tracksToGeoJson } from './geojson'

  let {
    entries,
    activeId,
    onSelect,
  }: {
    entries: Entry[]
    activeId: string | undefined
    /** A track was clicked. */
    onSelect: (entryId: string) => void
  } = $props()

  const activeFilter = (id: string | undefined) =>
    ['==', ['get', 'entryId'], id ?? ''] as ['==', ['get', string], string]

  /** Wait for the active entry to settle (e.g. during smooth scrolling) before moving the map. */
  const FOLLOW_DELAY_MS = 400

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
      // promoteId: feature-state (hover) is keyed by entry id.
      m.addSource('tracks', { type: 'geojson', data: tracksToGeoJson([]), promoteId: 'entryId' })
      const layout = { 'line-join': 'round', 'line-cap': 'round' } as const
      // All tracks in grey (darker when hovered)…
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
        paint: {
          'line-color': [
            'case',
            ['boolean', ['feature-state', 'hover'], false],
            HOVER_TRACK_COLOR,
            TRACK_COLOR,
          ],
          'line-width': 3,
          'line-opacity': 0.85,
        },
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
      // Invisible wide line: thin tracks are hard to hit with the mouse.
      m.addLayer({
        id: 'tracks-hit',
        type: 'line',
        source: 'tracks',
        layout,
        paint: { 'line-color': '#000000', 'line-width': 16, 'line-opacity': 0 },
      })
      setupInteraction(m)
      ready = true
    })

    map = m
    return () => {
      clearTimeout(followTimer)
      m.remove()
    }
  })

  function setupInteraction(m: MapLibreMap) {
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'track-popup',
    })
    let hovered: string | undefined

    const setHover = (id: string | undefined) => {
      if (id === hovered) return
      if (hovered) m.setFeatureState({ source: 'tracks', id: hovered }, { hover: false })
      hovered = id
      if (id) m.setFeatureState({ source: 'tracks', id }, { hover: true })
    }

    m.on('mousemove', 'tracks-hit', (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.entryId as string | undefined
      setHover(id)
      m.getCanvas().style.cursor = id ? 'pointer' : ''
      const title = entries.find((entry) => entry.id === id)?.title
      if (title) {
        // setText: titles come from untrusted bundles.
        popup.setLngLat(e.lngLat).setText(title).addTo(m)
      } else {
        popup.remove()
      }
    })

    m.on('mouseleave', 'tracks-hit', () => {
      setHover(undefined)
      m.getCanvas().style.cursor = ''
      popup.remove()
    })

    m.on('click', 'tracks-hit', (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.entryId as string | undefined
      if (id) onSelect(id)
    })
  }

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

  // Keep the active track in view: if it isn't fully visible, fit it (after it settles).
  let followTimer: ReturnType<typeof setTimeout> | undefined
  // Same object across text edits (entries keep their bounds), so typing doesn't move the map.
  const activeBounds = $derived(entries.find((e) => e.id === activeId)?.bounds)

  $effect(() => {
    if (!ready || !map) return
    const target = activeBounds
    clearTimeout(followTimer)
    if (!target) return
    followTimer = setTimeout(() => followActive(target), FOLLOW_DELAY_MS)
  })

  function followActive(target: Bounds) {
    // Don't fight the user (or the initial fit) while the map is moving.
    if (!map || map.isMoving()) return
    const view = map.getBounds().toArray().flat() as Bounds
    if (!containsBounds(view, target)) {
      map.fitBounds(target, { padding: 60, maxZoom: 14, duration: 900 })
    }
  }
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    width: 100%;
    height: 100%;
  }

  .map :global(.track-popup .maplibregl-popup-content) {
    padding: 0.3rem 0.6rem;
    font-family: var(--font-ui);
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--text);
    border-radius: 6px;
    box-shadow: 0 1px 4px rgb(0 0 0 / 0.2);
    pointer-events: none;
  }

  .map :global(.track-popup .maplibregl-popup-tip) {
    display: none;
  }
</style>
