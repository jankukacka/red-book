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
    max-width: 42rem;
    margin: 0 auto;
    padding: 2.5rem 2.5rem 6rem;
  }

  header {
    margin-bottom: 1.5rem;
  }

  h1,
  .title-input {
    font-family: var(--font-book);
    font-size: 2.4rem;
    font-weight: 600;
    line-height: 1.2;
    margin: 0 0 0.5rem;
    color: var(--text);
  }

  .description,
  .description-input {
    margin: 0 0 0.75rem;
    font-family: var(--font-book);
    font-size: 1.125rem;
    font-style: italic;
    line-height: 1.6;
    color: var(--text);
  }

  .title-input,
  .description-input {
    display: block;
    width: calc(100% + 1rem);
    margin-left: -0.5rem;
    padding: 0.2rem 0.5rem;
    border: 1px dashed var(--border);
    border-radius: 6px;
    background: #fff;
    resize: none;
  }

  .title-input:focus,
  .description-input:focus {
    outline: none;
    border: 1px solid var(--accent);
  }

  .summary {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    color: var(--text-muted);
  }

  .messages {
    margin: 0 0 1.5rem;
    padding: 0.75rem 1rem 0.75rem 2rem;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    color: #7a1d1d;
    background: #fbeaea;
    border-radius: 6px;
  }

  .empty {
    color: var(--text-muted);
    font-style: italic;
  }
</style>
