<script lang="ts">
  import {
    Map as MapLibreMap,
    NavigationControl,
    Popup,
    ScaleControl,
    type GeoJSONSource,
    type MapMouseEvent,
  } from './maplibre'
  import 'maplibre-gl/dist/maplibre-gl.css'
  import { onMount } from 'svelte'
  import type { Bounds, Entry, LatLon, MediaItem, Track } from '../model/types'
  import { containsBounds, unionBounds } from '../model/stats'
  import { thumbUrl } from '../media/urls'
  import { ACTIVE_TRACK_COLOR, HOVER_TRACK_COLOR, MAP_STYLE_URL, TRACK_COLOR } from './config'
  import { photosToGeoJson, tracksToGeoJson } from './geojson'

  let {
    entries,
    activeId,
    onSelect,
    onPhotoSelect,
    placing = false,
    onPlace,
  }: {
    entries: Entry[]
    activeId: string | undefined
    /** A track was clicked. */
    onSelect: (entryId: string) => void
    /** A photo marker was clicked. */
    onPhotoSelect: (entryId: string, mediaId: string) => void
    /** Placing a photo by hand: a click anywhere picks its position; tracks and photos ignore the pointer. */
    placing?: boolean
    onPlace?: (position: LatLon) => void
  } = $props()

  const photoStroke = (id: string | undefined) =>
    ['case', ['==', ['get', 'entryId'], id ?? ''], ACTIVE_TRACK_COLOR, TRACK_COLOR] as [
      'case',
      ['==', ['get', string], string],
      string,
      string,
    ]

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
      // Photo markers above everything; active entry's photos outlined in red.
      m.addSource('photos', { type: 'geojson', data: photosToGeoJson([]), promoteId: 'mediaId' })
      m.addLayer({
        id: 'photos',
        type: 'circle',
        source: 'photos',
        paint: {
          'circle-radius': ['case', ['boolean', ['feature-state', 'hover'], false], 7, 5],
          'circle-color': '#ffffff',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': photoStroke(undefined),
        },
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

  type Hit =
    | { kind: 'photo'; entryId: string; mediaId: string }
    | { kind: 'track'; entryId: string }
    | undefined

  /** What's under the pointer. Photos win over tracks. */
  function hitTest(m: MapLibreMap, e: MapMouseEvent): Hit {
    const features = m.queryRenderedFeatures(e.point, { layers: ['photos', 'tracks-hit'] })
    const photo = features.find((f) => f.layer.id === 'photos')
    if (photo) {
      const { entryId, mediaId } = photo.properties as { entryId: string; mediaId: string }
      return { kind: 'photo', entryId, mediaId }
    }
    const track = features.find((f) => f.layer.id === 'tracks-hit')
    return track ? { kind: 'track', entryId: track.properties.entryId as string } : undefined
  }

  function findMedia(entryId: string, mediaId: string): MediaItem | undefined {
    return entries.find((e) => e.id === entryId)?.media.find((m) => m.id === mediaId)
  }

  function setupInteraction(m: MapLibreMap) {
    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'track-popup',
    })
    let hoverKey: string | undefined
    let hoverState: { source: string; id: string } | undefined

    const setHoverState = (next: { source: string; id: string } | undefined) => {
      if (hoverState) m.setFeatureState(hoverState, { hover: false })
      hoverState = next
      if (next) m.setFeatureState(next, { hover: true })
    }

    const showPhotoPopup = (item: MediaItem, at: MapMouseEvent['lngLat']) => {
      const img = document.createElement('img')
      img.alt = item.fileName
      img.className = 'popup-thumb'
      popup.setLngLat(at).setDOMContent(img).addTo(m)
      thumbUrl(item).then((url) => (img.src = url), () => img.remove())
    }

    const clearHover = () => {
      hoverKey = undefined
      setHoverState(undefined)
      popup.remove()
    }

    m.on('mousemove', (e) => {
      if (placing) {
        if (hoverKey !== undefined || hoverState) clearHover()
        m.getCanvas().style.cursor = 'crosshair'
        return
      }
      const hit = hitTest(m, e)
      const key = hit && (hit.kind === 'photo' ? `p:${hit.mediaId}` : `t:${hit.entryId}`)
      m.getCanvas().style.cursor = hit ? 'pointer' : ''
      if (key !== hoverKey) {
        hoverKey = key
        if (hit?.kind === 'photo') {
          setHoverState({ source: 'photos', id: hit.mediaId })
          const item = findMedia(hit.entryId, hit.mediaId)
          if (item) showPhotoPopup(item, e.lngLat)
          else popup.remove()
          return
        }
        setHoverState(hit ? { source: 'tracks', id: hit.entryId } : undefined)
        if (!hit) popup.remove()
      }
      if (hit?.kind === 'track') {
        const title = entries.find((entry) => entry.id === hit.entryId)?.title
        // setText: titles come from untrusted bundles.
        if (title) popup.setLngLat(e.lngLat).setText(title).addTo(m)
        else popup.remove()
      }
    })

    m.getCanvas().addEventListener('mouseleave', clearHover)

    m.on('click', (e) => {
      if (placing) {
        const { lat, lng } = e.lngLat.wrap()
        onPlace?.({ lat, lon: lng })
        return
      }
      const hit = hitTest(m, e)
      if (hit?.kind === 'photo') onPhotoSelect(hit.entryId, hit.mediaId)
      else if (hit?.kind === 'track') onSelect(hit.entryId)
    })
  }

  // Entries are replaced on every text edit; redraw/refit only when the tracks change.
  let drawnTracks: Track[] = []

  $effect(() => {
    if (!ready || !map) return
    const tracks = entries.map((e) => e.track)
    const changed =
      tracks.length === drawnTracks.length ? tracks.filter((t, i) => t !== drawnTracks[i]) : tracks
    if (changed.length === 0) return
    // One track swapped (GPX replaced): show that one, not the whole diary.
    const swapped = tracks.length === drawnTracks.length && changed.length === 1
    drawnTracks = tracks

    map.getSource<GeoJSONSource>('tracks')?.setData(tracksToGeoJson(entries))
    const bounds = swapped
      ? entries.find((e) => e.track === changed[0])?.bounds
      : unionBounds(entries.map((e) => e.bounds))
    if (bounds) map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 800 })
  })

  // Same trick for photos: redraw only when some entry's media list changes.
  let drawnMedia: MediaItem[][] = []

  $effect(() => {
    if (!ready || !map) return
    const media = entries.map((e) => e.media)
    if (media.length === drawnMedia.length && media.every((m, i) => m === drawnMedia[i])) return
    drawnMedia = media
    map.getSource<GeoJSONSource>('photos')?.setData(photosToGeoJson(entries))
  })

  $effect(() => {
    if (!ready || !map) return
    const filter = activeFilter(activeId)
    map.setFilter('active-track-casing', filter)
    map.setFilter('active-track-line', filter)
    map.setPaintProperty('photos', 'circle-stroke-color', photoStroke(activeId))
  })

  $effect(() => {
    if (!ready || !map) return
    map.getCanvas().style.cursor = placing ? 'crosshair' : ''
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

  .map :global(.track-popup .popup-thumb) {
    display: block;
    max-width: 10rem;
    max-height: 10rem;
    margin: -0.1rem -0.4rem;
    border-radius: 4px;
  }
</style>
