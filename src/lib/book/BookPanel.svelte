<script lang="ts">
  import { formatDistance } from '../format'
  import type { Diary } from '../model/types'
  import type { BookActions } from './actions'
  import { autosize } from './autosize'
  import EntrySection from './EntrySection.svelte'

  let {
    diary,
    messages,
    editing,
    activeId,
    actions,
  }: {
    diary: Diary | undefined
    messages: string[]
    editing: boolean
    activeId: string | undefined
    actions: BookActions
  } = $props()

  const entries = $derived(diary?.entries ?? [])
  const totalDistance = $derived(entries.reduce((sum, e) => sum + e.stats.distanceM, 0))
</script>

<article class="book">
  <header>
    {#if diary}
      {#if editing}
        <input
          class="title-input"
          value={diary.title}
          placeholder="Diary title"
          aria-label="Diary title"
          oninput={(e) => actions.updateDiary({ title: e.currentTarget.value })}
        />
        <textarea
          class="description-input"
          use:autosize
          rows="1"
          value={diary.description ?? ''}
          placeholder="Short description (optional)"
          aria-label="Diary description"
          oninput={(e) => actions.updateDiary({ description: e.currentTarget.value })}
        ></textarea>
      {:else}
        <h1>{diary.title || 'Untitled diary'}</h1>
        {#if diary.description}
          <p class="description">{diary.description}</p>
        {/if}
      {/if}
      <p class="summary">
        {entries.length}
        {entries.length === 1 ? 'entry' : 'entries'} · {formatDistance(totalDistance)}
      </p>
    {/if}
  </header>

  {#if messages.length > 0}
    <ul class="messages" role="alert">
      {#each messages as message, i (i)}
        <li>{message}</li>
      {/each}
    </ul>
  {/if}

  {#each entries as entry, i (entry.id)}
    <EntrySection
      {entry}
      active={entry.id === activeId}
      {editing}
      {actions}
      isFirst={i === 0}
      isLast={i === entries.length - 1}
    />
  {:else}
    <p class="empty">
      {#if diary}
        No entries. Add GPX files to this diary.
      {:else}
        No diary open yet. Open a diary (.zip) to read it, or GPX files to start a new one. You can
        also drop files anywhere on the page.
      {/if}
    </p>
  {/each}
</article>

<style>
  .book {
    max-width: var(--book-width);
    margin: 0 auto;
    padding: calc(3 * var(--grid)) var(--book-pad-x) calc(6 * var(--grid));
  }

  header {
    margin-bottom: var(--grid);
  }

  h1,
  .title-input {
    font-family: var(--font-book);
    font-size: 2.25rem;
    font-weight: 600;
    line-height: calc(3 * var(--grid));
    margin: 0;
    color: var(--text);
  }

  /* Baseline onto the dots: 36px type on a three-dot line (see app.css). */
  h1 {
    position: relative;
    top: 0.125rem;
  }

  .description,
  .description-input {
    margin: 0;
    font-family: var(--font-book);
    font-size: 1.125rem;
    font-style: italic;
    line-height: calc(2 * var(--grid));
    color: var(--text);
  }

  .title-input,
  .description-input {
    display: block;
    width: calc(100% + 1rem);
    margin-left: -0.5rem;
    /* No border or vertical padding, so the text stays on the dots; the outline takes no
       space. Translucent, so the dots show through. */
    padding: 0 0.5rem;
    border: none;
    outline: 1px dashed var(--border);
    border-radius: 6px;
    background: rgb(255 255 255 / 0.55);
    resize: none;
  }

  .title-input {
    height: calc(3 * var(--grid));
  }

  .description-input {
    margin-top: var(--grid);
  }

  .title-input:focus,
  .description-input:focus {
    outline: 1px solid var(--accent);
  }

  .summary {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    line-height: calc(2 * var(--grid));
    color: var(--text-muted);
  }

  .messages {
    margin: 0 0 calc(2 * var(--grid));
    padding: var(--grid) 1rem var(--grid) 2rem;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    line-height: calc(2 * var(--grid));
    color: #7a1d1d;
    background: #fbeaea;
    border-radius: 6px;
  }

  .empty {
    color: var(--text-muted);
    font-style: italic;
  }
</style>
