<script lang="ts">
  import MapView from './lib/map/MapView.svelte'
  import BookPanel from './lib/book/BookPanel.svelte'
  import { diary } from './lib/state/diary.svelte'

  let dragging = $state(false)

  function hasFiles(e: DragEvent) {
    return e.dataTransfer?.types.includes('Files') ?? false
  }

  function onDragOver(e: DragEvent) {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragging = true
  }

  function onDragLeave(e: DragEvent) {
    // Only when leaving the window, not when moving between children.
    if (e.relatedTarget === null) dragging = false
  }

  function onDrop(e: DragEvent) {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragging = false
    diary.openFiles(Array.from(e.dataTransfer!.files))
  }
</script>

<svelte:window ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop} />

<main class="layout">
  <section class="map-pane">
    <MapView entries={diary.current?.entries ?? []} />
  </section>
  <section class="book-pane">
    <BookPanel
      diary={diary.current}
      messages={diary.messages}
      loading={diary.loading}
      onFiles={(files) => diary.openFiles(files)}
    />
  </section>
</main>

{#if dragging}
  <div class="drop-overlay">Drop a diary (.zip) or GPX files</div>
{/if}

<style>
  .layout {
    display: grid;
    grid-template-columns: 1fr 1fr;
    height: 100dvh;
  }

  .map-pane {
    position: relative;
    min-height: 0;
  }

  .book-pane {
    overflow-y: auto;
    background: var(--paper);
    border-left: 1px solid var(--border);
  }

  .drop-overlay {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    font-size: 1.5rem;
    color: var(--accent);
    background: rgb(251 248 242 / 0.85);
    border: 3px dashed var(--accent);
    pointer-events: none;
  }

  @media (max-width: 800px) {
    .layout {
      grid-template-columns: 1fr;
      grid-template-rows: 45dvh 1fr;
    }

    .book-pane {
      border-left: none;
      border-top: 1px solid var(--border);
    }
  }
</style>
