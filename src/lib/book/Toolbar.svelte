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
  /** The open dropdown menu, if any. The link form is a popover of its own. */
  let menu = $state<'open' | 'export' | undefined>()
  let toolbar: HTMLElement
  /** Menus are placed against the bar, not inside the scrolling button row (which would clip
   *  them): offset of the menu's right edge from the bar's, so it lines up with its button. */
  let menuRight = $state(0)

  function toggle(which: 'open' | 'export', e: MouseEvent) {
    showLink = false
    menu = menu === which ? undefined : which
    if (menu) {
      const button = (e.currentTarget as HTMLElement).getBoundingClientRect()
      const bar = toolbar.getBoundingClientRect()
      menuRight = Math.max(0, bar.right - button.right)
    }
  }

  /** Run a menu entry and close the menu. */
  function pick(action: () => void) {
    menu = undefined
    action()
  }

  function onWindowClick(e: MouseEvent) {
    const target = e.target as Element
    // A clicked menu item may already be gone from the page (its menu closed): not an outside click.
    if (target.isConnected && !target.closest('.menu, .link-form')) {
      menu = undefined
      showLink = false
    }
  }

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

<svelte:window onclick={onWindowClick} />

<!-- App bar along the bottom of the page: name on the left, status and actions on the right. -->
<footer class="toolbar" bind:this={toolbar}>
  <span class="app-name">Red Book</span>
  <div class="buttons" onscroll={() => (menu = undefined)}>
    {#if busy}
      <span class="status">{busy}</span>
    {:else if dirty}
      <span
        class="status dirty"
        title="Your changes are saved in this browser, but not in a zip yet. Export to share or back them up."
        >Not exported</span
      >
    {/if}
    <div class="menu">
      <button
        type="button"
        onclick={(e) => toggle('open', e)}
        disabled={loading}
        aria-haspopup="true"
        aria-expanded={menu === 'open'}>{loading ? 'Opening…' : 'Open ▴'}</button
      >
      {#if menu === 'open'}
        <div class="menu-list" role="menu" style:right="{menuRight}px">
          <button type="button" role="menuitem" onclick={() => pick(() => input.click())}>
            {editing ? 'Add GPX or open zip…' : 'From file…'}
          </button>
          <button type="button" role="menuitem" onclick={() => pick(() => (showLink = true))}>From link…</button>
          <button type="button" role="menuitem" onclick={() => pick(() => actions.openCloud('open'))}>From cloud…</button>
        </div>
      {/if}
    </div>
    {#if hasDiary}
      <button type="button" class:active={editing} onclick={actions.toggleEditing}>
        {editing ? 'Done' : 'Edit'}
      </button>
      <div class="menu">
        <button
          type="button"
          onclick={(e) => toggle('export', e)}
          disabled={!!busy}
          aria-haspopup="true"
          aria-expanded={menu === 'export'}>Export ▴</button
        >
        {#if menu === 'export'}
          <div class="menu-list" role="menu" style:right="{menuRight}px">
            <button type="button" role="menuitem" onclick={() => pick(actions.exportDiary)}>Download zip</button>
            <button type="button" role="menuitem" onclick={() => pick(() => actions.openCloud('save'))}>Save to cloud…</button>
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

  /* Scrolls sideways (scrollbar hidden) when the buttons don't fit, e.g. on phones.
     Not positioned, so the menus inside are placed against the bar and not clipped. */
  .buttons {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    padding-block: 2px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .buttons::-webkit-scrollbar {
    display: none;
  }

  .app-name {
    flex-shrink: 0;
  }

  /* The bar is at the bottom of the page, so menus open upwards. */
  .menu-list {
    position: absolute;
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
    flex-shrink: 0;
    margin-right: 0.4rem;
    font-size: 0.8rem;
    color: var(--text-muted);
    white-space: nowrap;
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
