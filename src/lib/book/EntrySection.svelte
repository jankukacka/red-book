<script lang="ts">
  import { tick } from 'svelte'
  import { formatDate, formatDistance, formatDuration, formatElevation } from '../format'
  import { insertMediaRef, referencedMediaIds } from '../model/mediaRefs'
  import type { Entry, MediaItem } from '../model/types'
  import type { EntryActions } from './actions'
  import { autosize } from './autosize'
  import EntryText from './EntryText.svelte'
  import MediaThumb from '../media/MediaThumb.svelte'

  let {
    entry,
    active,
    editing,
    isFirst,
    isLast,
    actions,
  }: {
    entry: Entry
    /** Highlighted on the map right now. */
    active: boolean
    editing: boolean
    isFirst: boolean
    isLast: boolean
    actions: EntryActions
  } = $props()

  const stats = $derived(entry.stats)
  /** Photos placed in the text; the rest are map-only. */
  const inText = $derived(new Set(referencedMediaIds(entry.text)))

  function remove() {
    if (confirm(`Remove "${entry.title}" from the diary?`)) actions.removeEntry(entry.id)
  }

  // Only exist in edit mode.
  let gpxInput = $state<HTMLInputElement>()

  function onGpxChosen() {
    const file = gpxInput?.files?.[0]
    if (file) actions.replaceTrack(entry.id, file)
    if (gpxInput) gpxInput.value = ''
  }

  let photoInput = $state<HTMLInputElement>()

  function onPhotosChosen() {
    if (!photoInput) return
    if (photoInput.files?.length) actions.addPhotos(entry.id, Array.from(photoInput.files))
    photoInput.value = ''
  }

  // Where photos get inserted: last caret position in the textarea (end if never focused).
  let textarea = $state<HTMLTextAreaElement>()
  let caret: number | undefined

  const rememberCaret = () => (caret = textarea?.selectionStart)

  async function insertPhoto(mediaId: string) {
    const result = insertMediaRef(entry.text ?? '', caret, mediaId)
    actions.updateEntry(entry.id, { text: result.text })
    caret = result.cursor
    await tick()
    if (!textarea) return
    textarea.focus()
    textarea.setSelectionRange(result.cursor, result.cursor)
    // Let autosize grow it for the new content.
    textarea.dispatchEvent(new Event('input'))
  }

  function placementBadge(item: MediaItem): { icon: string; title: string } {
    if (!item.position) return { icon: '—', title: 'Not on the map. Place it with ⌖.' }
    switch (item.placement) {
      case 'gps':
        return { icon: '📍', title: 'On the map (GPS)' }
      case 'time':
        return { icon: '🕒', title: 'On the map (matched by time)' }
      case 'manual':
        return { icon: '📌', title: 'On the map (placed manually)' }
      default:
        return { icon: '📍', title: 'On the map' }
    }
  }

  function removePhoto(mediaId: string) {
    if (inText.has(mediaId) && !confirm('This photo is used in the text. Remove it from both?')) {
      return
    }
    actions.removeMedia(entry.id, mediaId)
  }
</script>

<section class="entry" class:editing class:active data-entry-id={entry.id}>
  <div class="heading">
    <div class="meta">
      {#if stats.startTime !== undefined}
        <p class="date">{formatDate(stats.startTime)}</p>
      {/if}
      {#if editing}
        <div class="entry-tools">
          <button
            type="button"
            title="Move up"
            disabled={isFirst}
            onclick={() => actions.moveEntry(entry.id, -1)}>↑</button
          >
          <button
            type="button"
            title="Move down"
            disabled={isLast}
            onclick={() => actions.moveEntry(entry.id, 1)}>↓</button
          >
          <button type="button" title="Replace GPX…" onclick={() => gpxInput?.click()}>⇄</button>
          <input
            bind:this={gpxInput}
            type="file"
            accept=".gpx,application/gpx+xml"
            hidden
            onchange={onGpxChosen}
          />
          <button type="button" title="Remove entry" onclick={remove}>✕</button>
        </div>
      {/if}
    </div>

    {#if editing}
      <input
        class="title-input"
        value={entry.title}
        placeholder={entry.track.name ?? 'Entry title'}
        aria-label="Entry title"
        oninput={(e) => actions.updateEntry(entry.id, { title: e.currentTarget.value })}
      />
    {:else}
      <h2>{entry.title || entry.track.name || 'Untitled entry'}</h2>
    {/if}
  </div>

  <ul class="stats">
    <li title="Distance">{formatDistance(stats.distanceM)}</li>
    {#if stats.elevationGainM !== undefined}
      <li title="Elevation gain">↗ {formatElevation(stats.elevationGainM)}</li>
    {/if}
    {#if stats.elevationLossM !== undefined}
      <li title="Elevation loss">↘ {formatElevation(stats.elevationLossM)}</li>
    {/if}
    {#if stats.durationMs !== undefined}
      <li title="Elapsed time">{formatDuration(stats.durationMs)}</li>
    {/if}
  </ul>

  {#if editing}
    <textarea
      class="text-input"
      bind:this={textarea}
      use:autosize
      value={entry.text ?? ''}
      placeholder="Write about this day… Markdown: **bold**, *italic*, > quote, - list, [link](https://…). Put photos in the text with ⤓ in the tray below."
      aria-label="Entry text"
      oninput={(e) => {
        actions.updateEntry(entry.id, { text: e.currentTarget.value })
        rememberCaret()
      }}
      onkeyup={rememberCaret}
      onclick={rememberCaret}
      onselect={rememberCaret}
    ></textarea>

    <div class="photos">
      <div class="photos-header">
        <span>Photos{entry.media.length ? ` (${entry.media.length})` : ''}</span>
        <button type="button" onclick={() => photoInput?.click()}>Add photos…</button>
        <input
          bind:this={photoInput}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          hidden
          onchange={onPhotosChosen}
        />
      </div>
      {#if entry.media.length > 0}
        <ul class="tray">
          {#each entry.media as item (item.id)}
            <li>
              <button
                type="button"
                class="tile"
                title={item.fileName}
                onclick={() => actions.openMedia(entry.id, item.id)}
              >
                <MediaThumb {item} alt={item.fileName} />
              </button>
              <span
                class="badge"
                class:off-map={!item.position}
                title={placementBadge(item).title}>{placementBadge(item).icon}</span
              >
              {#if inText.has(item.id)}
                <span class="in-text" title="Used in the text">Aa</span>
              {/if}
              <button
                type="button"
                class="place"
                title={item.position ? 'Move on the map' : 'Place on the map'}
                onclick={() => actions.startPlacing(entry.id, item.id)}>⌖</button
              >
              <button
                type="button"
                class="insert"
                title="Insert into the text at the cursor"
                onclick={() => insertPhoto(item.id)}>⤓</button
              >
              <button
                type="button"
                class="remove"
                title="Remove photo"
                onclick={() => removePhoto(item.id)}>✕</button
              >
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {:else if entry.text?.trim()}
    <div class="text-wrap">
      <EntryText
        text={entry.text}
        media={entry.media}
        onOpen={(mediaId, order) => actions.openMedia(entry.id, mediaId, order)}
      />
    </div>
  {/if}
</section>

<style>
  .entry {
    /* The rule's pixel comes out of the padding, to stay on the dot grid. */
    padding: calc(2 * var(--grid) - 1px) 0 calc(2 * var(--grid));
    border-top: 1px solid var(--border);
  }

  .heading {
    position: relative;
  }

  /* Red bar beside the heading of the entry highlighted on the map. */
  .heading::before {
    content: '';
    position: absolute;
    left: -1.25rem;
    top: 0.15rem;
    bottom: 0.15rem;
    width: 3px;
    border-radius: 2px;
    background: var(--accent);
    opacity: 0;
    transition: opacity 0.2s;
  }

  .entry.active .heading::before {
    opacity: 1;
  }

  .meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: calc(2 * var(--grid));
  }

  .date {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 0.8rem;
    line-height: calc(2 * var(--grid));
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  .entry-tools {
    display: flex;
    gap: 0.25rem;
    margin-left: auto;
  }

  .entry-tools button {
    width: 1.9rem;
    height: 1.9rem;
    padding: 0;
    font-size: 0.85rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    color: var(--text-muted);
    cursor: pointer;
  }

  .entry-tools button:hover:not(:disabled) {
    color: var(--accent);
    border-color: var(--accent);
  }

  .entry-tools button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  h2,
  .title-input {
    margin: 0;
    font-family: var(--font-book);
    font-size: 1.6rem;
    font-weight: 600;
    line-height: calc(2 * var(--grid));
    color: var(--text);
  }

  /* Baseline onto the dots (see app.css). */
  h2 {
    position: relative;
    top: -0.125rem;
  }

  /* Inputs: no border or vertical padding beyond whole dots, so their text stays on the
     dot grid like the rendered text; the outline takes no space. Translucent, so the
     dots show through. */
  .title-input,
  .text-input {
    display: block;
    width: calc(100% + 1rem);
    padding: 0 0.5rem;
    margin-left: -0.5rem;
    border: none;
    outline: 1px dashed var(--border);
    border-radius: 6px;
    background: rgb(255 255 255 / 0.55);
  }

  .title-input {
    height: calc(2 * var(--grid));
  }

  .title-input:focus,
  .text-input:focus {
    outline: 1px solid var(--accent);
  }

  .text-input {
    margin-top: var(--grid);
    padding-top: var(--grid);
    padding-bottom: var(--grid);
    min-height: calc(8 * var(--grid));
    resize: none;
    font-family: var(--font-book);
    font-size: 1.125rem;
    line-height: calc(2 * var(--grid));
    color: var(--text);
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    line-height: calc(2 * var(--grid));
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .photos {
    margin-top: var(--grid);
    font-family: var(--font-ui);
    font-size: 0.85rem;
  }

  .photos-header {
    display: flex;
    align-items: center;
    height: calc(2 * var(--grid));
    gap: 0.75rem;
    color: var(--text-muted);
  }

  .photos-header button {
    font: inherit;
    height: calc(1.5 * var(--grid));
    padding: 0 0.7rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    color: var(--text);
    cursor: pointer;
  }

  .photos-header button:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .tray {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
    /* Rows plus gaps add up to whole dots: n rows = 6n dots with the top margin. */
    grid-auto-rows: calc(5.5 * var(--grid));
    gap: calc(0.5 * var(--grid));
    margin: calc(0.5 * var(--grid)) 0 0;
    padding: 0;
    list-style: none;
  }

  .tray li {
    position: relative;
  }

  .tile {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: none;
    border-radius: 4px;
    overflow: hidden;
    cursor: zoom-in;
    background: var(--border);
  }

  .badge {
    position: absolute;
    left: 0.2rem;
    bottom: 0.2rem;
    padding: 0 0.25rem;
    font-size: 0.75rem;
    border-radius: 4px;
    background: rgb(255 255 255 / 0.85);
    pointer-events: auto;
  }

  .badge.off-map {
    color: var(--text-muted);
  }

  .remove {
    position: absolute;
    top: 0.2rem;
    right: 0.2rem;
    width: 1.4rem;
    height: 1.4rem;
    padding: 0;
    font-size: 0.7rem;
    border: none;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.55);
    color: #fff;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.15s;
  }

  .insert,
  .place {
    position: absolute;
    right: 0.2rem;
    bottom: 0.2rem;
    width: 1.6rem;
    height: 1.6rem;
    padding: 0;
    font-size: 0.85rem;
    border: none;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.15s;
  }

  .place {
    right: 2rem;
    background: #fff;
    color: var(--text);
    box-shadow: 0 0 0 1px var(--border);
  }

  .in-text {
    position: absolute;
    left: 0.2rem;
    top: 0.2rem;
    padding: 0 0.25rem;
    font-family: var(--font-book);
    font-size: 0.7rem;
    font-weight: 600;
    border-radius: 4px;
    background: rgb(255 255 255 / 0.85);
    color: var(--accent);
  }

  .tray li:hover .remove,
  .tray li:hover .insert,
  .tray li:hover .place,
  .remove:focus-visible,
  .insert:focus-visible,
  .place:focus-visible {
    opacity: 1;
  }

  .text-wrap {
    margin-top: var(--grid);
  }
</style>
