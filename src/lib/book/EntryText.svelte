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
  /* Every margin and height is whole dots of the page grid (see --grid). */
  .text :global(:first-child) {
    margin-top: 0;
  }

  .text :global(:last-child) {
    margin-bottom: 0;
  }

  .text :global(h1),
  .text :global(h2),
  .text :global(h3) {
    font-size: 1.25rem;
    line-height: calc(2 * var(--grid));
    margin: calc(2 * var(--grid)) 0 0;
    /* Baseline onto the dots (see app.css). */
    position: relative;
    top: -0.025rem;
  }

  .text :global(p),
  .text :global(ul),
  .text :global(ol) {
    margin: 0 0 var(--grid);
  }

  /* List text starts two dot columns in. */
  .text :global(ul),
  .text :global(ol) {
    padding-left: calc(2 * var(--grid));
  }

  .text :global(blockquote) {
    margin: var(--grid) 0;
    /* Border + padding = one dot, so the quote's text starts on the next dot column. */
    padding-left: calc(var(--grid) - 3px);
    border-left: 3px solid var(--border);
    color: var(--text-muted);
    font-style: italic;
  }

  .text :global(a) {
    color: var(--accent);
  }

  .text :global(hr) {
    height: calc(2 * var(--grid));
    border: none;
    text-align: center;
    margin: var(--grid) 0;
    overflow: visible;
  }

  .text :global(hr)::after {
    content: '⁂';
    color: var(--text-muted);
  }

  /* Photos inline in a sentence: small. Two lines high and bottom-aligned, so the line
     grows by exactly one line and the text stays on the dots. */
  .text :global(img.media) {
    height: calc(4 * var(--grid));
    width: auto;
    vertical-align: bottom;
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
    /* Fixed height (whole dots) so a scrollbar can't add stray pixels. */
    height: calc(9 * var(--grid));
    margin: var(--grid) 0;
    padding-bottom: 0.25rem;
    scrollbar-width: thin;
  }

  .text :global(p.strip br) {
    display: none;
  }

  .text :global(p.strip img.media) {
    flex: none;
    height: 100%;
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
