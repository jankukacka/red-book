<script lang="ts">
  import { formatDate, formatDistance, formatDuration, formatElevation } from '../format'
  import type { Entry } from '../model/types'
  import { renderMarkdown } from './markdown'

  let { entry }: { entry: Entry } = $props()

  const stats = $derived(entry.stats)
  // Sanitized in renderMarkdown; entry text is untrusted.
  const html = $derived(entry.text ? renderMarkdown(entry.text) : '')
</script>

<section class="entry">
  {#if stats.startTime !== undefined}
    <p class="date">{formatDate(stats.startTime)}</p>
  {/if}
  <h2>{entry.title}</h2>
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
  {#if html}
    <div class="text">{@html html}</div>
  {/if}
</section>

<style>
  .entry {
    padding: 2rem 0;
    border-top: 1px solid var(--border);
  }

  .date {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 0.8rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  h2 {
    margin: 0.2rem 0 0.6rem;
    font-size: 1.6rem;
    font-weight: 600;
    line-height: 1.25;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-family: var(--font-ui);
    font-size: 0.9rem;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .text {
    margin-top: 1.25rem;
  }

  .text :global(:first-child) {
    margin-top: 0;
  }

  .text :global(h1),
  .text :global(h2),
  .text :global(h3) {
    font-size: 1.2rem;
    margin: 1.5rem 0 0.5rem;
  }

  .text :global(p) {
    margin: 0 0 1em;
  }

  .text :global(blockquote) {
    margin: 1.25rem 0;
    padding-left: 1rem;
    border-left: 3px solid var(--border);
    color: var(--text-muted);
    font-style: italic;
  }

  .text :global(a) {
    color: var(--accent);
  }

  .text :global(hr) {
    border: none;
    text-align: center;
    margin: 1.5rem 0;
  }

  .text :global(hr)::after {
    content: '⁂';
    color: var(--text-muted);
  }
</style>
