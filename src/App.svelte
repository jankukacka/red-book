<script lang="ts">
  import MapView from './lib/map/MapView.svelte'
  import BookPanel from './lib/book/BookPanel.svelte'
  import Toolbar from './lib/book/Toolbar.svelte'
  import Book from './lib/book/Book.svelte'
  import type { BookActions } from './lib/book/actions'
  import { diary } from './lib/state/diary.svelte'
  import { onMount } from 'svelte'
  import Lightbox from './lib/media/Lightbox.svelte'
  import MediaThumb from './lib/media/MediaThumb.svelte'
  import type { LatLon, MediaItem } from './lib/model/types'
  import { bundleParam } from './lib/remote/fetchBundle'
  import CloudDialog from './lib/remote/CloudDialog.svelte'
  import { mediaCaptions } from './lib/model/mediaRefs'

  let dragging = $state(false)

  // Lightbox: raw, so MediaItems keep their identity.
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
  /** A photo waiting for a click on the map (manual placement, edit mode only). */
  let placing = $state<{ entryId: string; mediaId: string }>()
  const placingItem = $derived(
    placing &&
      diary.current?.entries
        .find((e) => e.id === placing!.entryId)
        ?.media.find((m) => m.id === placing!.mediaId),
  )

  // Stop placing when leaving edit mode or when the photo is gone.
  $effect(() => {
    if (placing && (!diary.editing || !placingItem)) placing = undefined
  })

  function place(position: LatLon | undefined) {
    if (!placing) return
    diary.placeMedia(placing.entryId, placing.mediaId, position)
    placing = undefined
  }

  /** Entry at the reading line of the book; highlighted on the map. */
  let activeEntryId = $state<string | undefined>()
  let bookPage = $state<HTMLElement>()

  /**
   * Book cover closed (title on the cover) or open (pages). A diary opened from a bundle
   * starts closed; a new one from GPX files (not exported yet) opens straight to the pages.
   */
  let bookOpen = $state(false)
  let coverDiaryId: string | undefined
  $effect(() => {
    const d = diary.current
    if (d?.id === coverDiaryId) return
    coverDiaryId = d?.id
    bookOpen = !!d && diary.dirty
  })
  // Editing and messages happen on the pages.
  $effect(() => {
    if (diary.editing || diary.messages.length > 0) bookOpen = true
  })

  /** Map click → scroll the book to that entry. The scrollspy then makes it active. */
  function scrollToEntry(id: string) {
    bookOpen = true
    const section = bookPage?.querySelector(`[data-entry-id="${CSS.escape(id)}"]`)
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  onMount(async () => {
    await diary.restore()
    // A restored diary starts with the cover closed, even with unexported changes.
    coverDiaryId = diary.current?.id
    if (!diary.editing && diary.messages.length === 0) bookOpen = false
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
    replaceTrack: (id, file) => diary.replaceTrack(id, file),
    addPhotos: (entryId, files) => diary.addPhotos(entryId, files),
    removeMedia: (entryId, mediaId) => diary.removeMedia(entryId, mediaId),
    startPlacing: (entryId, mediaId) => (placing = { entryId, mediaId }),
    openMedia,
    openCloud: (mode) => {
      if (mode === 'open' && diary.dirty && !confirm(DISCARD)) return
      cloudMode = mode
    },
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
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && placing && !lightboxItems) placing = undefined
  }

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
  onkeydown={onKeydown}
/>

<div class="app">
<main class="layout">
  <section class="map-pane">
    <MapView
      entries={diary.current?.entries ?? []}
      activeId={activeEntryId}
      onSelect={scrollToEntry}
      onPhotoSelect={openMedia}
      placing={!!placingItem}
      onPlace={place}
    />
    {#if placingItem}
      <div class="placing-bar" role="status">
        <span class="placing-thumb"><MediaThumb item={placingItem} alt="" /></span>
        <span class="placing-text">
          Click the map to place <strong>{placingItem.fileName}</strong>
        </span>
        {#if placingItem.position}
          <button type="button" onclick={() => place(undefined)}>Remove from map</button>
        {/if}
        <button type="button" onclick={() => (placing = undefined)}>Cancel</button>
      </div>
    {/if}
  </section>
  <section class="book-pane">
    <Book
      title={diary.current ? diary.current.title || 'Untitled diary' : 'Red Book'}
      description={diary.current
        ? diary.current.description
        : 'Trip diaries: tracks, stories and photos'}
      bind:open={bookOpen}
      bind:page={bookPage}
      onActiveChange={(id) => (activeEntryId = id)}
    >
    <BookPanel
      diary={diary.current}
      messages={diary.messages}
      editing={diary.editing}
      activeId={activeEntryId}
      {actions}
    />
    </Book>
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
    /* minmax(0, …): a wide toolbar scrolls itself instead of widening the page. */
    grid-template-columns: minmax(0, 1fr);
    height: 100dvh;
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    min-height: 0;
  }

  .map-pane {
    position: relative;
    min-height: 0;
  }

  .placing-bar {
    position: absolute;
    top: 0.6rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    max-width: calc(100% - 5rem);
    padding: 0.35rem 0.5rem 0.35rem 0.35rem;
    font-family: var(--font-ui);
    font-size: 0.85rem;
    color: var(--text);
    background: #fff;
    border: 1px solid var(--accent);
    border-radius: 8px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
  }

  .placing-thumb {
    flex: none;
    width: 2.2rem;
    height: 2.2rem;
    border-radius: 4px;
    overflow: hidden;
  }

  .placing-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .placing-bar button {
    flex: none;
    font: inherit;
    padding: 0.25rem 0.6rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    color: var(--text);
    cursor: pointer;
  }

  .placing-bar button:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .book-pane {
    min-height: 0;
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
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: 45fr 55fr;
    }
  }
</style>
