<script lang="ts">
  import MapView from './lib/map/MapView.svelte'
  import BookPanel from './lib/book/BookPanel.svelte'
  import Toolbar from './lib/book/Toolbar.svelte'
  import type { BookActions } from './lib/book/actions'
  import { scrollSpy } from './lib/book/scrollspy'
  import { diary } from './lib/state/diary.svelte'
  import { onMount } from 'svelte'
  import Lightbox from './lib/media/Lightbox.svelte'
  import type { MediaItem } from './lib/model/types'
  import { bundleParam } from './lib/remote/fetchBundle'
  import CloudDialog from './lib/remote/CloudDialog.svelte'
  import { mediaCaptions } from './lib/model/mediaRefs'
  import { parseCallback } from './lib/strava/api'
  import { strava } from './lib/strava/strava.svelte'
  import StravaDialog from './lib/strava/StravaDialog.svelte'

  let dragging = $state(false)

  // Lightbox: raw, so MediaItems keep their identity (thumbnail cache is keyed by them).
  let lightboxItems = $state.raw<MediaItem[] | undefined>()
  let lightboxIndex = $state(0)
  let lightboxCaptions = $state.raw<Map<string, string>>()

  /** Open a photo, browsing `order` (e.g. photos in the text) or all photos of its entry. */
  function openMedia(entryId: string, mediaId: string, order?: string[]) {
    const entry = diary.current?.entries.find((e) => e.id === entryId)
    const all = entry?.media ?? []
    const media = order
      ? order.flatMap((id) => all.filter((m) => m.id === id))
      : all
    const index = media.findIndex((m) => m.id === mediaId)
    if (index < 0) return
    lightboxItems = media
    lightboxCaptions = mediaCaptions(entry?.text)
    lightboxIndex = index
  }
  /** Entry at the reading line of the book; highlighted on the map. */
  let activeEntryId = $state<string | undefined>()
  let bookPane: HTMLElement

  /** Map click → scroll the book to that entry. The scrollspy then makes it active. */
  function scrollToEntry(id: string) {
    const section = bookPane.querySelector(`[data-entry-id="${CSS.escape(id)}"]`)
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  let stravaOpen = $state(false)

  onMount(async () => {
    await diary.restore()
    strava.restore()
    // Back from Strava's consent page (?code=…&state=…): finish the login, drop the parameters.
    const callback = parseCallback(location.search)
    if (callback) {
      history.replaceState(null, '', location.pathname + location.hash)
      stravaOpen = true
      await strava.finishLogin(callback)
    }
    // A shared link (?bundle=…) opens that diary. Drop the parameter so a reload restores
    // the autosaved copy instead of downloading again.
    const link = bundleParam(location.search)
    if (link) {
      history.replaceState(null, '', location.pathname + location.hash)
      openUrl(link)
    }
  })

  const DISCARD =
    'This diary has changes that are not exported. Closing it removes them from this browser. Discard them?'

  function openFiles(files: File[]) {
    const replacesDiary = files.some((f) => /\.zip$/i.test(f.name))
    if (replacesDiary && diary.dirty && !confirm(DISCARD)) return
    diary.openFiles(files)
  }

  let cloudMode = $state<'open' | 'save' | undefined>()

  function openUrl(url: string) {
    if (diary.dirty && !confirm(DISCARD)) return
    diary.openUrl(url)
  }

  const actions: BookActions = {
    openFiles,
    openUrl,
    toggleEditing: () => (diary.editing = !diary.editing),
    updateDiary: (patch) => diary.updateDiary(patch),
    updateEntry: (id, patch) => diary.updateEntry(id, patch),
    removeEntry: (id) => diary.removeEntry(id),
    moveEntry: (id, delta) => diary.moveEntry(id, delta),
    addPhotos: (entryId, files) => diary.addPhotos(entryId, files),
    removeMedia: (entryId, mediaId) => diary.removeMedia(entryId, mediaId),
    openMedia,
    openCloud: (mode) => {
      if (mode === 'open' && diary.dirty && !confirm(DISCARD)) return
      cloudMode = mode
    },
    openStrava: () => (stravaOpen = true),
    exportDiary: async () => {
      try {
        await diary.export()
      } catch (e) {
        alert(`Export failed: ${e instanceof Error ? e.message : e}`)
      }
    },
    closeDiary: () => {
      if (diary.dirty && !confirm(DISCARD)) return
      diary.close()
    },
  }

  // Changes are autosaved; only warn if the last one hasn't been written yet.
  function onBeforeUnload(e: BeforeUnloadEvent) {
    if (diary.saving) e.preventDefault()
  }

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
    openFiles(Array.from(e.dataTransfer!.files))
  }
</script>

<svelte:window
  ondragover={onDragOver}
  ondragleave={onDragLeave}
  ondrop={onDrop}
  onbeforeunload={onBeforeUnload}
/>

<div class="app">
<main class="layout">
  <section class="map-pane">
    <MapView
      entries={diary.current?.entries ?? []}
      activeId={activeEntryId}
      onSelect={scrollToEntry}
      onPhotoSelect={openMedia}
    />
  </section>
  <section
    class="book-pane"
    bind:this={bookPane}
    use:scrollSpy={{ onChange: (id) => (activeEntryId = id) }}
  >
    <BookPanel
      diary={diary.current}
      messages={diary.messages}
      editing={diary.editing}
      activeId={activeEntryId}
      {actions}
    />
  </section>
</main>
<Toolbar
  hasDiary={!!diary.current}
  loading={diary.loading}
  busy={diary.busy}
  editing={diary.editing}
  dirty={diary.dirty}
  {actions}
/>
</div>

{#if cloudMode}
  <CloudDialog
    mode={cloudMode}
    diary={diary.current}
    onOpen={(store, key) => diary.openFromCloud(store, key)}
    onSave={(store, name) => diary.saveToCloud(store, name)}
    onClose={() => (cloudMode = undefined)}
  />
{/if}

{#if stravaOpen}
  <StravaDialog
    onImport={(client, activities) => diary.importStrava(client, activities)}
    onClose={() => (stravaOpen = false)}
  />
{/if}

{#if lightboxItems}
  <Lightbox
    items={lightboxItems}
    bind:index={lightboxIndex}
    captions={lightboxCaptions}
    onClose={() => (lightboxItems = undefined)}
  />
{/if}

{#if dragging}
  <div class="drop-overlay">Drop a diary (.zip) or GPX files</div>
{/if}

<style>
  .app {
    display: grid;
    grid-template-rows: 1fr auto;
    height: 100dvh;
  }

  .layout {
    display: grid;
    grid-template-columns: 1fr 1fr;
    min-height: 0;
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
      grid-template-rows: 45fr 55fr;
    }

    .book-pane {
      border-left: none;
      border-top: 1px solid var(--border);
    }
  }
</style>
