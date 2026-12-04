<script lang="ts">
  import { thumbUrl } from '../media/urls'
  import type { MediaItem } from '../model/types'
  import { renderMarkdown } from './markdown'

  let {
    text,
    media,
    onOpen,
  }: {
    /** Markdown; untrusted. */
    text: string
    media: MediaItem[]
    /** A photo in the text was clicked; `order` = photos in text order, for browsing. */
    onOpen: (mediaId: string, order: string[]) => void
  } = $props()

  let container: HTMLDivElement
  const html = $derived(renderMarkdown(text))

  // After each render: fill in thumbnails, mark photo-only paragraphs as strips.
  $effect(() => {
    void html // re-run when the text changes
    const byId = new Map(media.map((m) => [m.id, m]))
    let cancelled = false

    for (const img of container.querySelectorAll<HTMLImageElement>('img[data-media-id]')) {
      const item = byId.get(img.dataset.mediaId ?? '')
      if (!item) {
        img.classList.add('missing')
        img.title = 'Photo not found in this entry'
        continue
      }
      img.classList.remove('missing')
      if (item.width && item.height) img.style.aspectRatio = `${item.width} / ${item.height}`
      img.title = img.alt || item.fileName
      thumbUrl(item).then(
        (url) => !cancelled && (img.src = url),
        () => !cancelled && img.classList.add('missing'),
      )
    }

    for (const p of container.querySelectorAll('p')) {
      const onlyPhotos = [...p.childNodes].every(
        (n) =>
          (n instanceof HTMLImageElement && n.dataset.mediaId !== undefined) ||
          n.nodeName === 'BR' ||
          (n.nodeType === Node.TEXT_NODE && !n.textContent?.trim()),
      )
      p.classList.toggle('strip', onlyPhotos && p.childNodes.length > 0)
    }

    return () => (cancelled = true)
  })

  function onClick(e: MouseEvent) {
    const img = (e.target as Element).closest<HTMLImageElement>('img[data-media-id]')
    if (!img || img.classList.contains('missing')) return
    const order = [...container.querySelectorAll<HTMLImageElement>('img[data-media-id]:not(.missing)')]
      .map((i) => i.dataset.mediaId!)
      .filter((id, i, all) => all.indexOf(id) === i)
    onOpen(img.dataset.mediaId!, order)
  }
</script>

<!-- Clicks are delegated to the photo thumbnails inside the rendered text. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="text" bind:this={container} onclick={onClick}>
  <!-- Sanitized in renderMarkdown; entry text is untrusted. -->
  {@html html}
</div>

<style>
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

  /* Photos inline in a sentence: small. */
  .text :global(img.media) {
    height: 4.5em;
    width: auto;
    vertical-align: middle;
    border-radius: 3px;
    background: var(--border);
    cursor: zoom-in;
    object-fit: cover;
  }

  /* A paragraph of only photos: a horizontally scrolling strip. */
  .text :global(p.strip) {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    margin: 1.25rem 0;
    padding-bottom: 0.25rem;
    scrollbar-width: thin;
  }

  .text :global(p.strip br) {
    display: none;
  }

  .text :global(p.strip img.media) {
    flex: none;
    height: 9rem;
    max-width: 85%;
  }

  .text :global(img.media.missing) {
    width: 6rem;
    aspect-ratio: 1;
    cursor: default;
    background: repeating-linear-gradient(45deg, #eee, #eee 6px, #ddd 6px, #ddd 12px);
  }

  .text :global(img.media:not([src])) {
    min-width: 4rem;
  }

  .text :global(.blocked-image) {
    color: var(--text-muted);
    font-style: italic;
  }
</style>
