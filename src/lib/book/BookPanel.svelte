<script lang="ts">
  import { formatDistance } from '../format'
  import type { Entry } from '../model/types'
  import EntrySection from './EntrySection.svelte'

  let {
    entries,
    errors,
    onFiles,
  }: { entries: Entry[]; errors: string[]; onFiles: (files: File[]) => void } = $props()

  let input: HTMLInputElement

  const totalDistance = $derived(entries.reduce((sum, e) => sum + e.stats.distanceM, 0))

  function onChange() {
    if (input.files?.length) onFiles(Array.from(input.files))
    input.value = ''
  }
</script>

<article class="book">
  <header>
    <h1>Red Book</h1>
    {#if entries.length > 0}
      <p class="summary">
        {entries.length}
        {entries.length === 1 ? 'entry' : 'entries'} · {formatDistance(totalDistance)}
      </p>
    {/if}
    <button type="button" onclick={() => input.click()}>Open GPX files…</button>
    <input bind:this={input} type="file" accept=".gpx" multiple hidden onchange={onChange} />
  </header>

  {#if errors.length > 0}
    <ul class="errors" role="alert">
      {#each errors as error, i (i)}
        <li>{error}</li>
      {/each}
    </ul>
  {/if}

  {#each entries as entry (entry.id)}
    <EntrySection {entry} />
  {:else}
    <p class="empty">No diary open yet. Open GPX files or drop them anywhere on the page.</p>
  {/each}
</article>

<style>
  .book {
    max-width: 42rem;
    margin: 0 auto;
    padding: 3rem 2.5rem 6rem;
  }

  header {
    margin-bottom: 1.5rem;
  }

  h1 {
    font-size: 2.4rem;
    font-weight: 600;
    margin: 0 0 0.25rem;
    color: var(--accent);
  }

  .summary {
    margin: 0 0 1rem;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    color: var(--text-muted);
  }

  button {
    font-family: var(--font-ui);
    font-size: 0.9rem;
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    color: var(--text);
    cursor: pointer;
  }

  button:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .errors {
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
