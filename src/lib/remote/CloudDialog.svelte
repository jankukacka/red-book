<script lang="ts">
  import { exportFileName } from '../bundle/export'
  import type { Diary } from '../model/types'
  import { cloud } from './cloud.svelte'
  import { appLinkFor, cloudFileName, S3Store, type RemoteDiary } from './s3'

  let {
    mode,
    diary,
    onOpen,
    onSave,
    onClose,
  }: {
    mode: 'open' | 'save'
    diary: Diary | undefined
    onOpen: (store: S3Store, key: string) => void
    onSave: (store: S3Store, fileName: string) => Promise<void>
    onClose: () => void
  } = $props()

  const saved = cloud.saved
  let endpoint = $state(saved.endpoint)
  let region = $state(saved.region)
  let bucket = $state(saved.bucket)
  let accessKeyId = $state('')
  let secretAccessKey = $state('')
  // svelte-ignore state_referenced_locally
  let fileName = $state(diary ? exportFileName(diary) : 'diary.zip')

  let working = $state(false)
  let error = $state<string | undefined>()
  let items = $state<RemoteDiary[]>([])

  const store = $derived(cloud.store)

  $effect(() => {
    if (store && mode === 'open') refresh(store)
  })

  async function refresh(s: S3Store) {
    working = true
    error = undefined
    try {
      items = await s.list()
    } catch (e) {
      error = text(e)
    } finally {
      working = false
    }
  }

  async function connect(e: SubmitEvent) {
    e.preventDefault()
    working = true
    error = undefined
    try {
      await cloud.connect({ endpoint, region, bucket, accessKeyId, secretAccessKey })
      secretAccessKey = ''
    } catch (err) {
      error = text(err)
    } finally {
      working = false
    }
  }

  async function save(e: SubmitEvent) {
    e.preventDefault()
    if (!store) return
    const name = cloudFileName(fileName)
    working = true
    error = undefined
    try {
      if (
        (await store.exists(`diaries/${name}`)) &&
        !confirm(`"${name}" already exists in this bucket. Replace it?`)
      ) {
        return
      }
      await onSave(store, name)
      onClose()
    } catch (err) {
      error = text(err)
    } finally {
      working = false
    }
  }

  async function remove(item: RemoteDiary) {
    if (!store || !confirm(`Delete "${item.name}" from the bucket? This can't be undone.`)) return
    working = true
    error = undefined
    try {
      await store.delete(item.key)
      items = items.filter((i) => i.key !== item.key)
    } catch (err) {
      error = text(err)
    } finally {
      working = false
    }
  }

  const EXPIRIES = [
    { label: '1 hour', sec: 3600 },
    { label: '1 day', sec: 86400 },
    { label: '7 days', sec: 7 * 86400 },
  ]
  /** The diary whose share panel is open, and its generated link. */
  let sharing = $state<{ key: string; sec: number; link?: string } | undefined>()
  let copied = $state(false)

  async function share(item: RemoteDiary, sec: number) {
    if (!store) return
    sharing = { key: item.key, sec }
    copied = false
    error = undefined
    try {
      const link = appLinkFor(location.href, await store.presign(item.key, sec))
      sharing = { key: item.key, sec, link }
    } catch (err) {
      sharing = undefined
      error = text(err)
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      copied = true
    } catch {
      copied = false // The field is selectable as a fallback.
    }
  }

  function text(e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }

  function size(bytes: number) {
    return bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} kB`
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose()
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Cloud storage">
    <header>
      <h2>{mode === 'save' ? 'Save to cloud' : 'Open from cloud'}</h2>
      <button type="button" class="close" onclick={onClose} aria-label="Close">×</button>
    </header>

    {#if !store}
      <form onsubmit={connect}>
        <p class="hint">
          Connect to your S3-compatible bucket (Cloudflare R2, Backblaze B2, MinIO…). The access
          key is kept in memory for this session only; let your password manager fill it.
        </p>
        <label>Endpoint
          <input type="url" bind:value={endpoint} required placeholder="https://<account>.r2.cloudflarestorage.com" />
        </label>
        <div class="row">
          <label>Bucket <input type="text" bind:value={bucket} required autocomplete="off" /></label>
          <label>Region <input type="text" bind:value={region} placeholder="auto" autocomplete="off" /></label>
        </div>
        <label>Access key ID
          <input type="text" name="username" bind:value={accessKeyId} required autocomplete="username" autocapitalize="off" spellcheck="false" />
        </label>
        <label>Secret access key
          <input type="password" name="password" bind:value={secretAccessKey} required autocomplete="current-password" />
        </label>
        <button type="submit" class="primary" disabled={working}>{working ? 'Connecting…' : 'Connect'}</button>
      </form>
    {:else if mode === 'save'}
      <form onsubmit={save}>
        <p class="hint">Connected to <strong>{store.config.bucket}</strong>. The diary is saved under <code>diaries/</code>.</p>
        <label>File name <input type="text" bind:value={fileName} required /></label>
        <button type="submit" class="primary" disabled={working}>{working ? 'Saving…' : 'Save'}</button>
      </form>
    {:else}
      <p class="hint">Diaries in <strong>{store.config.bucket}</strong>:</p>
      <ul class="list">
        {#each items as item (item.key)}
          <li>
            <button type="button" class="item" onclick={() => (onOpen(store, item.key), onClose())}>
              <span class="name">{item.name}</span>
              <span class="meta">{size(item.size)}{item.modified ? ` · ${item.modified.toLocaleDateString()}` : ''}</span>
            </button>
            <button type="button" class="del" onclick={() => (sharing?.key === item.key ? (sharing = undefined) : share(item, 7 * 86400))} aria-label="Share {item.name}" title="Share link">🔗</button>
            <button type="button" class="del" onclick={() => remove(item)} aria-label="Delete {item.name}" title="Delete">🗑</button>
          </li>
          {#if sharing?.key === item.key}
            <li class="share">
              <label>
                Link works for
                <select value={sharing.sec} onchange={(e) => share(item, Number(e.currentTarget.value))}>
                  {#each EXPIRIES as x (x.sec)}<option value={x.sec}>{x.label}</option>{/each}
                </select>
              </label>
              <div class="copy">
                <input readonly value={sharing.link ?? 'Creating link…'} onfocus={(e) => e.currentTarget.select()} aria-label="Share link" />
                <button type="button" disabled={!sharing.link} onclick={() => sharing?.link && copy(sharing.link)}>{copied ? 'Copied' : 'Copy'}</button>
              </div>
              <p class="hint">Anyone with this link can open the diary until it expires. Keep it private.</p>
            </li>
          {/if}
        {:else}
          <li class="empty">{working ? 'Loading…' : 'No diaries saved here yet.'}</li>
        {/each}
      </ul>
    {/if}

    {#if error}<p class="error" role="alert">{error}</p>{/if}

    {#if store}
      <footer>
        <button type="button" onclick={() => cloud.disconnect()}>Disconnect</button>
      </footer>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: grid;
    place-items: center;
    background: rgb(43 38 34 / 0.45);
    font-family: var(--font-ui);
  }
  .dialog {
    width: min(28rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    overflow-y: auto;
    padding: 1.25rem 1.5rem;
    background: var(--paper);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
  }
  form {
    display: grid;
    gap: 0.7rem;
    margin-top: 0.75rem;
  }
  label {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .row {
    display: grid;
    grid-template-columns: 2fr 1fr;
    gap: 0.6rem;
  }
  input {
    padding: 0.4rem 0.6rem;
    font: inherit;
    font-size: 0.9rem;
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    min-width: 0;
  }
  input:focus {
    outline: none;
    border-color: var(--accent);
  }
  .hint {
    margin: 0.75rem 0 0;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .error {
    margin: 0.75rem 0 0;
    padding: 0.5rem 0.7rem;
    font-size: 0.85rem;
    color: #7a1d1d;
    background: #f9e4e2;
    border-radius: 6px;
  }
  .list {
    list-style: none;
    margin: 0.5rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
  }
  .list li {
    display: flex;
    gap: 0.3rem;
  }
  .list li.share {
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.5rem 0.7rem;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .share .hint {
    margin: 0;
  }
  .copy {
    display: flex;
    gap: 0.4rem;
  }
  .copy input {
    flex: 1;
  }
  select {
    margin-left: 0.4rem;
    font: inherit;
    padding: 0.2rem 0.3rem;
  }
  .empty {
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .item {
    flex: 1;
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    text-align: left;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .meta {
    color: var(--text-muted);
    white-space: nowrap;
    font-size: 0.8rem;
  }
  footer {
    margin-top: 1rem;
    text-align: right;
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
  button:disabled {
    cursor: progress;
    opacity: 0.7;
  }
  button.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  button.primary:hover:not(:disabled) {
    color: #fff;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.3rem;
    padding: 0 0.3rem;
  }
</style>
