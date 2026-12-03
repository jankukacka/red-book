<script lang="ts">
  import MapView from './lib/map/MapView.svelte'
  import BookPanel from './lib/book/BookPanel.svelte'
</script>

<main class="layout">
  <section class="map-pane">
    <MapView />
  </section>
  <section class="book-pane">
    <BookPanel />
  </section>
</main>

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
