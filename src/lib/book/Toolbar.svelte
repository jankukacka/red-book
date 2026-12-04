<script lang="ts">
  import type { BookActions } from './actions'

  let {
    hasDiary,
    loading,
    busy,
    editing,
    dirty,
    actions,
  }: {
    hasDiary: boolean
    loading: boolean
    /** Progress text of long-running work; disables export meanwhile. */
    busy: string | undefined
    editing: boolean
    dirty: boolean
    actions: BookActions
  } = $props()

  let input: HTMLInputElement

  function onChange() {
    if (input.files?.length) actions.openFiles(Array.from(input.files))
    input.value = ''
  }
</script>

<!-- App bar along the bottom of the page: name on the left, status and actions on the right. -->
<footer class="toolbar">
  <span class="app-name">Red Book</span>
  <div class="buttons">
    {#if busy}
      <span class="status">{busy}</span>
    {:else if dirty}
      <span
        class="status dirty"
        title="Your changes are saved in this browser, but not in a zip yet. Export to share or back them up."
        >Not exported</span
      >
    {/if}
    <button type="button" onclick={() => input.click()} disabled={loading}>
      {loading ? 'Opening…' : editing ? 'Add GPX…' : 'Open…'}
    </button>
    {#if hasDiary}
      <button type="button" class:active={editing} onclick={actions.toggleEditing}>
        {editing ? 'Done' : 'Edit'}
      </button>
      <button type="button" onclick={actions.exportDiary} disabled={!!busy}>Export</button>
      <button type="button" onclick={actions.closeDiary}>Close</button>
    {/if}
  </div>
  <input bind:this={input} type="file" accept=".gpx,.zip" multiple hidden onchange={onChange} />
</footer>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.3rem 0.75rem;
    font-family: var(--font-ui);
    background: var(--paper);
    border-top: 1px solid var(--border);
  }

  .buttons {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
  }

  .app-name {
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
    white-space: nowrap;
  }

  .status {
    margin-right: 0.4rem;
    overflow: hidden;
    font-size: 0.8rem;
    color: var(--text-muted);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .dirty::before {
    content: '● ';
    color: #d08a1e;
  }

  button {
    font-family: var(--font-ui);
    font-size: 0.85rem;
    padding: 0.2rem 0.7rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    color: var(--text);
    cursor: pointer;
    white-space: nowrap;
  }

  button:hover:not(:disabled) {
    border-color: var(--accent);
    color: var(--accent);
  }

  button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  button.active:hover {
    color: #fff;
  }

  button:disabled {
    cursor: progress;
    opacity: 0.7;
  }
</style>
