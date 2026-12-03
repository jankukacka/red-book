<script lang="ts">
  import { formatDistance } from '../format'
  import type { Diary } from '../model/types'
  import EntrySection from './EntrySection.svelte'

  let {
    diary,
    messages,
    loading,
    onFiles,
  }: {
    diary: Diary | undefined
    messages: string[]
    loading: boolean
    onFiles: (files: File[]) => void
  } = $props()

  let input: HTMLInputElement

  const entries = $derived(diary?.entries ?? [])
  const totalDistance = $derived(entries.reduce((sum, e) => sum + e.stats.distanceM, 0))

  function onChange() {
    if (input.files?.length) onFiles(Array.from(input.files))
    input.value = ''
  }
</script>

<article class="book">
  <header>
    <div class="toolbar">
      <span class="app-name">Red Book</span>
      <button type="button" onclick={() => input.click()} disabled={loading}>
        {loading ? 'Opening…' : 'Open…'}
      </button>
      <input
        bind:this={input}
        type="file"
        accept=".gpx,.zip"
        multiple
        hidden
        onchange={onChange}
      />
    </div>

    {#if diary}
      <h1>{diary.title}</h1>
      {#if diary.description}
        <p class="description">{diary.description}</p>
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

  {#each entries as entry (entry.id)}
    <EntrySection {entry} />
  {:else}
    <p class="empty">
      No diary open yet. Open a diary (.zip) or GPX files, or drop them anywhere on the page.
    </p>
  {/each}
</article>

<style>
  .book {
    max-width: 42rem;
    margin: 0 auto;
    padding: 1.5rem 2.5rem 6rem;
  }

  header {
    margin-bottom: 1.5rem;
  }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 2rem;
    font-family: var(--font-ui);
  }

  .app-name {
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  h1 {
    font-size: 2.4rem;
    font-weight: 600;
    line-height: 1.2;
    margin: 0 0 0.5rem;
  }

  .description {
    margin: 0 0 0.75rem;
    font-style: italic;
  }

  .summary {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    color: var(--text-muted);
  }

  button {
    font-family: var(--font-ui);
    font-size: 0.9rem;
    padding: 0.35rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    color: var(--text);
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    border-color: var(--accent);
    color: var(--accent);
  }

  button:disabled {
    cursor: progress;
    opacity: 0.7;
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
