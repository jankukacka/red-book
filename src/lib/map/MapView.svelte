<script lang="ts">
  import { Map, NavigationControl, ScaleControl } from 'maplibre-gl'
  import 'maplibre-gl/dist/maplibre-gl.css'
  import { onMount } from 'svelte'
  import { MAP_STYLE_URL } from './config'

  let container: HTMLDivElement

  onMount(() => {
    const map = new Map({
      container,
      style: MAP_STYLE_URL,
      center: [14.4, 50.08],
      zoom: 5,
    })
    map.addControl(new NavigationControl(), 'top-right')
    map.addControl(new ScaleControl(), 'bottom-left')

    return () => map.remove()
  })
</script>

<div class="map" bind:this={container}></div>

<style>
  .map {
    width: 100%;
    height: 100%;
  }
</style>
