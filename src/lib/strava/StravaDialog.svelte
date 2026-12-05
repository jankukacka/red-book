<script lang="ts">
  import type { StravaClient, StravaSummaryActivity } from './api'
  import { redirectUri, strava } from './strava.svelte'

  let {
    onImport,
    onClose,
  }: {
    onImport: (client: StravaClient, activities: StravaSummaryActivity[]) => void
    onClose: () => void
  } = $props()

  const PER_PAGE = 30

  let clientId = $state(strava.savedClientId)
  let clientSecret = $state('')

  let activities = $state.raw<StravaSummaryActivity[]>([])
  let selected = $state<Set<number>>(new Set())
  let page = $state(0)
  let more = $state(true)
  let loading = $state(false)
  let error = $state<string | undefined>()

  const client = $derived(strava.client)
  const hasGps = (a: StravaSummaryActivity) => (a.start_latlng?.length ?? 0) === 2

  $effect(() => {
    if (client && page === 0) loadMore(client)
  })

  async function loadMore(c: StravaClient) {
    loading = true
    error = undefined
    try {
      const next = await c.listActivities(page + 1, PER_PAGE)
      activities = [...activities, ...next]
      page += 1
      more = next.length === PER_PAGE
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      more = false
    } finally {
      loading = false
    }
  }

  function connect(e: SubmitEvent) {
    e.preventDefault()
    strava.startLogin({ clientId: clientId.trim(), clientSecret: clientSecret.trim() })
  }

  function toggle(id: number) {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    selected = next
  }

  function startImport() {
    if (!client) return
    // Oldest first, so entries are created in the order they were ridden.
    const chosen = activities.filter((a) => selected.has(a.id)).reverse()
    onImport(client, chosen)
    onClose()
  }

  function disconnect() {
    strava.disconnect()
    activities = []
    selected = new Set()
    page = 0
    more = true
    clientSecret = ''
  }

  const date = (iso: string) => new Date(iso).toLocaleDateString()
  const km = (m: number) => `${(m / 1000).toFixed(m >= 100_000 ? 0 : 1)} km`

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose()
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Strava">
    <header>
      <h2>Import from Strava</h2>
      <button type="button" class="close" onclick={onClose} aria-label="Close">×</button>
    </header>

    {#if !client}
      <form onsubmit={connect}>
        <p class="hint">
          Red Book uses your own Strava API app, so your login goes straight from this page to
          Strava. Create one at
          <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">strava.com/settings/api</a>
          with the <strong>Authorization Callback Domain</strong>
          <code>{new URL(redirectUri()).hostname}</code>, then enter its client id and secret. They stay in
          this tab only.
        </p>
        <label>Client ID
          <input type="text" name="username" bind:value={clientId} required inputmode="numeric" autocomplete="username" spellcheck="false" />
        </label>
        <label>Client secret
          <input type="password" name="password" bind:value={clientSecret} required autocomplete="current-password" />
        </label>
        <button type="submit" class="primary">Connect with Strava</button>
      </form>
    {:else}
      <p class="hint">
        Pick activities to add as entries (track, description, photos). Each one takes 3 of Strava's
        100 requests per 15 minutes.
      </p>
      <ul class="list">
        {#each activities as a (a.id)}
          <li>
            <label class:disabled={!hasGps(a)}>
              <input type="checkbox" checked={selected.has(a.id)} disabled={!hasGps(a)} onchange={() => toggle(a.id)} />
              <span class="name">{a.name}</span>
              <span class="meta">
                {date(a.start_date)} · {km(a.distance)}{a.total_photo_count ? ` · 📷 ${a.total_photo_count}` : ''}{hasGps(a) ? '' : ' · no GPS'}
              </span>
            </label>
          </li>
        {:else}
          <li class="empty">{loading ? 'Loading…' : 'No activities found.'}</li>
        {/each}
      </ul>
      {#if more && activities.length > 0}
        <button type="button" class="more" disabled={loading} onclick={() => loadMore(client)}>
          {loading ? 'Loading…' : 'Load more'}
        </button>
      {/if}
      <button type="button" class="primary import" disabled={selected.size === 0} onclick={startImport}>
        Import {selected.size || ''} {selected.size === 1 ? 'activity' : 'activities'}
      </button>
    {/if}

    {#if error || strava.loginError}<p class="error" role="alert">{error ?? strava.loginError}</p>{/if}

    {#if client}
      <footer>
        <button type="button" onclick={disconnect}>Disconnect</button>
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
    width: min(30rem, calc(100vw - 2rem));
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
  form label {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  form input {
    padding: 0.4rem 0.6rem;
    font: inherit;
    font-size: 0.9rem;
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    background: #fff;
    min-width: 0;
  }
  form input:focus {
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
    gap: 0.15rem;
    max-height: 50dvh;
    overflow-y: auto;
  }
  .list label {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0.25rem 0.4rem;
    border-radius: 6px;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .list label:hover:not(.disabled) {
    background: #fff;
  }
  .list label.disabled {
    opacity: 0.55;
    cursor: default;
  }
  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    color: var(--text-muted);
    white-space: nowrap;
    font-size: 0.8rem;
  }
  .empty {
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .more,
  .import {
    margin-top: 0.6rem;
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
    cursor: default;
    opacity: 0.6;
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
