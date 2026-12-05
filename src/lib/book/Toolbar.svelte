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
  let showLink = $state(false)
  let link = $state('')
  let exportMenu = $state(false)

  function onChange() {
    if (input.files?.length) actions.openFiles(Array.from(input.files))
    input.value = ''
  }

  function onOpenLink(e: SubmitEvent) {
    e.preventDefault()
    if (!link.trim()) return
    actions.openUrl(link)
    link = ''
    showLink = false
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
    <button type="button" class:active={showLink} onclick={() => ((showLink = !showLink), (exportMenu = false))} disabled={loading}>
      Link…
    </button>
    <button type="button" onclick={() => actions.openCloud('open')} disabled={loading}>Cloud…</button>
    {#if hasDiary}
      <button type="button" class:active={editing} onclick={actions.toggleEditing}>
        {editing ? 'Done' : 'Edit'}
      </button>
      <div class="menu">
        <button
          type="button"
          onclick={() => ((exportMenu = !exportMenu), (showLink = false))}
          disabled={!!busy}
          aria-haspopup="true"
          aria-expanded={exportMenu}>Export ▴</button
        >
        {#if exportMenu}
          <div class="menu-list" role="menu">
            <button type="button" role="menuitem" onclick={() => ((exportMenu = false), actions.exportDiary())}>Download zip</button>
            <button type="button" role="menuitem" onclick={() => ((exportMenu = false), actions.openCloud('save'))}>Save to cloud…</button>
          </div>
        {/if}
      </div>
      <button type="button" onclick={actions.closeDiary}>Close</button>
    {/if}
  </div>
  {#if showLink}
    <form class="link-form" onsubmit={onOpenLink}>
      <input
        type="url"
        bind:value={link}
        placeholder="Link to a diary zip (https://…)"
        aria-label="Link to a diary zip"
      />
      <button type="submit" disabled={!link.trim()}>Open</button>
    </form>
  {/if}
  <input bind:this={input} type="file" accept=".gpx,.zip" multiple hidden onchange={onChange} />
</footer>

<style>
  .toolbar {
    position: relative;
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

  .menu {
    position: relative;
  }

  /* The bar is at the bottom of the page, so menus open upwards. */
  .menu-list {
    position: absolute;
    right: 0;
    bottom: calc(100% + 0.4rem);
    z-index: 5;
    display: grid;
    min-width: 11rem;
    padding: 0.25rem;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 -4px 14px rgb(43 38 34 / 0.12);
  }

  .menu-list button {
    border: none;
    text-align: left;
  }

  .link-form {
    position: absolute;
    right: 0.75rem;
    bottom: calc(100% + 0.4rem);
    z-index: 5;
    display: flex;
    gap: 0.4rem;
    width: min(26rem, calc(100vw - 1.5rem));
    padding: 0.5rem;
    background: var(--paper);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 -4px 14px rgb(43 38 34 / 0.12);
  }

  .link-form input {
    flex: 1;
    min-width: 0;
    padding: 0.3rem 0.6rem;
    font: inherit;
    font-size: 0.85rem;
    border: 1px solid var(--border);
    border-radius: 6px;
  }

  .link-form input:focus {
    outline: none;
    border-color: var(--accent);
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
