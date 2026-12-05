<script lang="ts">
  import { formatDistance } from '../format'
  import type { Diary } from '../model/types'
  import type { BookActions } from './actions'
  import { autosize } from './autosize'
  import EntrySection from './EntrySection.svelte'

  let {
    diary,
    messages,
    loading,
    busy,
    editing,
    dirty,
    activeId,
    actions,
  }: {
    diary: Diary | undefined
    messages: string[]
    loading: boolean
    /** Progress text of long-running work; disables export meanwhile. */
    busy: string | undefined
    editing: boolean
    activeId: string | undefined
    dirty: boolean
    actions: BookActions
  } = $props()

  let input: HTMLInputElement
  let showLink = $state(false)
  let link = $state('')
  let exportMenu = $state(false)

  const entries = $derived(diary?.entries ?? [])
  const totalDistance = $derived(entries.reduce((sum, e) => sum + e.stats.distanceM, 0))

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

<article class="book">
  <header>
    <div class="toolbar">
      <span class="app-name">Red Book</span>
      <div class="buttons">
        {#if busy}
          <span class="busy">{busy}</span>
        {:else if dirty}
          <span
            class="dirty"
            title="Your changes are saved in this browser, but not in a zip yet. Export to share or back them up."
            >Not exported</span
          >
        {/if}
        <button type="button" onclick={() => input.click()} disabled={loading}>
          {loading ? 'Opening…' : editing ? 'Add GPX…' : 'Open…'}
        </button>
        <button type="button" class:active={showLink} onclick={() => (showLink = !showLink)} disabled={loading}>
          Link…
        </button>
        <button type="button" onclick={() => actions.openCloud('open')} disabled={loading}>Cloud…</button>
        {#if diary}
          <button type="button" class:active={editing} onclick={actions.toggleEditing}>
            {editing ? 'Done' : 'Edit'}
          </button>
          <div class="menu">
            <button type="button" onclick={() => (exportMenu = !exportMenu)} disabled={!!busy} aria-haspopup="true" aria-expanded={exportMenu}>
              Export ▾
            </button>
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
      <input
        bind:this={input}
        type="file"
        accept=".gpx,.zip"
        multiple
        hidden
        onchange={onChange}
      />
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
        No diary open yet. Open a diary (.zip) or a link to one to read it, or GPX files to start a new one.
        You can also drop files anywhere on the page.
      {/if}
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
    gap: 1rem;
    margin-bottom: 2rem;
    font-family: var(--font-ui);
  }

  .buttons {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  .menu {
    position: relative;
  }

  .menu-list {
    position: absolute;
    right: 0;
    top: calc(100% + 0.25rem);
    z-index: 5;
    display: grid;
    min-width: 11rem;
    padding: 0.25rem;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 4px 14px rgb(43 38 34 / 0.12);
  }

  .menu-list button {
    border: none;
    text-align: left;
    white-space: nowrap;
  }

  .link-form {
    display: flex;
    gap: 0.4rem;
    margin: -1rem 0 1.5rem;
    font-family: var(--font-ui);
  }

  .link-form input {
    flex: 1;
    min-width: 0;
    padding: 0.35rem 0.6rem;
    font: inherit;
    font-size: 0.9rem;
    border: 1px solid var(--border);
    border-radius: 6px;
  }

  .link-form input:focus {
    outline: none;
    border-color: var(--accent);
  }

  .app-name {
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .dirty {
    margin-right: 0.4rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .busy {
    margin-right: 0.4rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .dirty::before {
    content: '● ';
    color: #d08a1e;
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

  button {
    font-family: var(--font-ui);
    font-size: 0.9rem;
    padding: 0.35rem 0.8rem;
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
