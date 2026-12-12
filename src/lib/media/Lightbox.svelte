<script lang="ts">
  import type { MediaItem } from '../model/types'

  let {
    items,
    index = $bindable(),
    captions,
    onClose,
  }: {
    items: MediaItem[]
    index: number
    /** From the entry text, by media id. */
    captions?: Map<string, string>
    onClose: () => void
  } = $props()

  const item = $derived(items[index])
  const caption = $derived(item && captions?.get(item.id))
  let src = $state<string | undefined>()
  let error = $state<string | undefined>()
  /** Fit to screen vs. actual size (scrollable). */
  let zoomed = $state(false)

  $effect(() => {
    const current = item
    let url: string | undefined
    let cancelled = false
    src = undefined
    error = undefined
    zoomed = false
    current
      ?.loadFile()
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        src = url
      })
      .catch((e) => !cancelled && (error = e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  })

  const go = (delta: number) => {
    if (items.length > 1) index = (index + delta + items.length) % items.length
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === 'ArrowRight') go(1)
    else return
    e.preventDefault()
  }

  const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  const placementText = (m: MediaItem) =>
    m.placement === 'gps'
      ? 'Placed by GPS'
      : m.placement === 'time'
        ? 'Placed by time on the track'
        : m.placement === 'manual'
          ? 'Placed manually'
          : m.position
            ? 'On the map'
            : 'Not on the map'
</script>

<svelte:window onkeydown={onKeydown} />

<div class="lightbox" role="dialog" aria-modal="true" aria-label="Photo viewer">
  <button class="backdrop" type="button" aria-label="Close" onclick={onClose}></button>

  <div class="stage" class:zoomed>
    {#if src}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <img
        {src}
        alt={caption ?? item.fileName}
        title={zoomed ? 'Click to fit' : 'Click for actual size'}
        onclick={() => (zoomed = !zoomed)}
      />
    {:else if error}
      <p class="status">Could not load photo: {error}</p>
    {:else}
      <p class="status">Loading…</p>
    {/if}
  </div>

  {#if items.length > 1}
    <button class="nav prev" type="button" aria-label="Previous photo" onclick={() => go(-1)}>‹</button>
    <button class="nav next" type="button" aria-label="Next photo" onclick={() => go(1)}>›</button>
  {/if}
  <button class="close" type="button" aria-label="Close" onclick={onClose}>✕</button>

  {#if item}
    <footer>
      {#if caption}<p class="caption">{caption}</p>{/if}
      <span>{index + 1} / {items.length}</span>
      <span class="name">{item.fileName}</span>
      {#if item.time !== undefined}<span>{timeFormat.format(item.time)}</span>{/if}
      <span>{placementText(item)}</span>
    </footer>
  {/if}
</div>

<style>
  .lightbox {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    grid-template-rows: 1fr auto;
    font-family: var(--font-ui);
    color: #eee;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    border: none;
    background: rgb(15 13 12 / 0.94);
    cursor: default;
  }

  /* Flex (not grid) so the image's max-height: 100% resolves against the stage's
     definite height; margin: auto centers without clipping when zoomed and scrolling. */
  .stage {
    position: relative;
    min-height: 0;
    display: flex;
    padding: 2.5rem 4rem 0.5rem;
    overflow: hidden;
    pointer-events: none;
  }

  .stage img {
    margin: auto;
    min-width: 0;
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    cursor: zoom-in;
    pointer-events: auto;
    box-shadow: 0 4px 30px rgb(0 0 0 / 0.5);
  }

  .stage.zoomed {
    overflow: auto;
    pointer-events: auto;
  }

  .stage.zoomed img {
    max-width: none;
    max-height: none;
    cursor: zoom-out;
  }

  .stage .status {
    margin: auto;
  }

  .status {
    color: #aaa;
  }

  button.nav,
  button.close {
    position: absolute;
    border: none;
    background: rgb(255 255 255 / 0.08);
    color: #eee;
    cursor: pointer;
    border-radius: 999px;
  }

  button.nav:hover,
  button.close:hover {
    background: rgb(255 255 255 / 0.2);
  }

  .nav {
    top: 50%;
    width: 2.75rem;
    height: 2.75rem;
    margin-top: -1.4rem;
    font-size: 1.8rem;
    line-height: 1;
  }

  .prev {
    left: 0.75rem;
  }

  .next {
    right: 0.75rem;
  }

  .close {
    top: 0.6rem;
    right: 0.75rem;
    width: 2.25rem;
    height: 2.25rem;
    font-size: 1rem;
  }

  footer {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem 1.5rem;
    padding: 0.6rem 1rem 0.9rem;
    font-size: 0.85rem;
    color: #bbb;
  }

  .caption {
    flex-basis: 100%;
    margin: 0;
    text-align: center;
    font-family: var(--font-book);
    font-size: 1.05rem;
    color: #f4f1ea;
  }

  .name {
    color: #eee;
  }

  /* Small screens: the photo takes the full width; arrows float over it. */
  @media (max-width: 800px) {
    .stage {
      padding-inline: 0;
    }

    button.nav {
      background: rgb(0 0 0 / 0.4);
    }

    .prev {
      left: 0.4rem;
    }

    .next {
      right: 0.4rem;
    }
  }
</style>
