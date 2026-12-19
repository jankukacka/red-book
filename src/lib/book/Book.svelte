<script lang="ts">
  import type { Snippet } from 'svelte'
  import { scrollSpy } from './scrollspy'

  let {
    title,
    description,
    open = $bindable(false),
    page = $bindable(),
    onActiveChange,
    children,
  }: {
    title: string
    description?: string
    /** Cover turned (pages visible) or closed (cover visible). */
    open?: boolean
    /** The page's scroll container (for scrolling to an entry). */
    page?: HTMLElement
    onActiveChange: (id: string | undefined) => void
    children: Snippet
  } = $props()

  // Pulling this far past the top of the page closes the book again.
  const CLOSE_PULL = 140
  // …but only once the page has rested at the top for a moment, so the momentum of
  // scrolling up through the diary doesn't close it.
  const REST_MS = 350

  let lastScroll = 0
  let pull = 0
  let touchY: number | undefined

  function onCoverKeydown(e: KeyboardEvent) {
    if (['Enter', ' ', 'ArrowDown', 'PageDown'].includes(e.key)) {
      e.preventDefault()
      open = true
    }
  }

  function onCoverWheel(e: WheelEvent) {
    if (e.deltaY > 0) open = true
  }

  function onCoverTouchMove(e: TouchEvent) {
    const y = e.touches[0].clientY
    if (touchY !== undefined && touchY - y > 30) open = true
  }

  function onPageScroll() {
    lastScroll = performance.now()
    pull = 0
  }

  function atRestOnTop() {
    return page!.scrollTop <= 0 && performance.now() - lastScroll > REST_MS
  }

  function onPageWheel(e: WheelEvent) {
    if (e.deltaY >= 0 || !atRestOnTop()) {
      pull = 0
      return
    }
    pull -= e.deltaY
    if (pull > CLOSE_PULL) close()
  }

  function onPageTouchStart(e: TouchEvent) {
    touchY = atRestOnTop() ? e.touches[0].clientY : undefined
  }

  function onPageTouchMove(e: TouchEvent) {
    if (touchY !== undefined && e.touches[0].clientY - touchY > CLOSE_PULL / 1.5) {
      touchY = undefined
      close()
    }
  }

  function onPageKeydown(e: KeyboardEvent) {
    if (e.target !== page) return
    if ((e.key === 'ArrowUp' || e.key === 'PageUp') && atRestOnTop()) close()
  }

  function close() {
    pull = 0
    open = false
  }
</script>

<div class="book-frame" class:open>
  <div class="board">
    <!-- Wheel, touch and arrow keys at the top of the page close the book again. -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="page"
      role="region"
      aria-label="Diary pages"
      bind:this={page}
      inert={!open}
      tabindex="-1"
      use:scrollSpy={{ onChange: onActiveChange }}
      onscroll={onPageScroll}
      onwheel={onPageWheel}
      ontouchstart={onPageTouchStart}
      ontouchmove={onPageTouchMove}
      onkeydown={onPageKeydown}
    >
      {@render children()}
    </div>

    <div
      class="cover"
      role="button"
      tabindex={open ? -1 : 0}
      inert={open}
      aria-label="Open the diary"
      onclick={() => (open = true)}
      onkeydown={onCoverKeydown}
      onwheel={onCoverWheel}
      ontouchstart={(e) => (touchY = e.touches[0].clientY)}
      ontouchmove={onCoverTouchMove}
    >
      <span class="band" aria-hidden="true"></span>
      <div class="emboss">
        <h1 class="cover-title">{title}</h1>
        {#if description}
          <p class="cover-description">{description}</p>
        {/if}
      </div>
      <span class="hint" aria-hidden="true">⌄</span>
    </div>
  </div>
</div>

<style>
  .book-frame {
    --red: #a8232a;
    --red-dark: #7f1a1f;
    --sheet: #f8f3e6;
    --sheet-edge: #c9bda6;
    --radius: 14px;
    /* Body text (1.125rem Crimson Pro on a two-dot line) has its baseline 1/3 em below
       the middle of the line: 1rem + 0.375rem from the line's top, 0.375rem past a dot row.
       The dots sit a little below that (and left of the text), so the text floats just
       above and right of them. */
    --dot-offset: 0.1875rem;
    --dot-y: calc(0.375rem + var(--dot-offset));
    --emboss-ink: #f6efe6;
    --emboss-shadow:
      0 -1px 0 rgb(0 0 0 / 0.5),
      0 1px 0 rgb(255 255 255 / 0.25),
      0 1px 3px rgb(0 0 0 / 0.2);

    position: relative;
    height: 100%;
    padding: 0.75rem;
    overflow: hidden;
    background: #e6e0d6;
  }

  /* Back board, visible around the pages once the cover is turned. */
  .board {
    position: relative;
    height: 100%;
    border-radius: var(--radius);
    background-color: var(--red);
    background-image: var(--leather);
    box-shadow:
      inset 0 0 0 1px rgb(0 0 0 / 0.12),
      0 2px 6px rgb(0 0 0 / 0.25);
    perspective: 2200px;
    /* Fine grain, so the red reads as a material rather than a flat colour. */
    --leather:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.35 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"),
      radial-gradient(ellipse at 40% 30%, rgb(255 255 255 / 0.06), transparent 70%);
  }

  /* The dotted page. Wider red margin on the left (room for the page stack) and top. */
  .page {
    position: absolute;
    top: 1.1rem;
    left: 1.9rem;
    right: 0.45rem;
    bottom: 0.45rem;
    overflow-y: auto;
    border-radius: calc(var(--radius) - 4px);
    background-color: var(--sheet);
    background-image: radial-gradient(circle, rgb(60 50 40 / 0.3) 0.6px, transparent 0.95px);
    background-size: var(--grid) var(--grid);
    /* Dot rows at --dot-y (+ whole dots) from the top of the page: just below the body
       text baselines. Each dot is drawn at the centre of its tile. */
    /* Dot columns: one --dot-offset left of where the text starts. The column is centred and at most --book-width wide, so the text starts
       at max(0, (W - --book-width) / 2) + --book-pad-x, W the page's inner width. A
       percentage here is a share of W minus one tile, hence 100% + one dot = W. */
    background-position:
      calc(
          max(0px, (100% + var(--grid) - var(--book-width)) / 2) + var(--book-pad-x) - var(--dot-offset) -
            var(--grid) / 2
        )
      calc(var(--dot-y) - var(--grid) / 2);
    /* Dots scroll with the text. */
    background-attachment: local;
    scrollbar-width: thin;
    scrollbar-color: rgb(0 0 0 / 0.2) transparent;
    outline: none;
    /* Page stack: five sheet edges peeking out on the left. */
    box-shadow:
      -3px 0 0 var(--sheet),
      -4px 0 0 var(--sheet-edge),
      -6px 0 0 var(--sheet),
      -7px 0 0 var(--sheet-edge),
      -9px 0 0 var(--sheet),
      -10px 0 0 var(--sheet-edge),
      -12px 0 0 var(--sheet),
      -13px 0 0 var(--sheet-edge),
      -15px 0 0 var(--sheet),
      -16px 0 0 var(--sheet-edge),
      -14px 1px 6px rgb(0 0 0 / 0.3);
  }

  /* Front cover: covers the whole board; turns away to the left when opened. */
  .cover {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: grid;
    /* Title block at the golden section: 1 : 1.618 above : below. */
    grid-template-rows: 1fr auto 1.618fr;
    justify-items: center;
    padding: 2rem 3.5rem 2rem 2rem;
    border-radius: var(--radius);
    background-color: var(--red);
    background-image: var(--leather);
    box-shadow:
      inset 0 0 0 1px rgb(0 0 0 / 0.15),
      inset -6px 0 12px -6px rgb(0 0 0 / 0.25),
      inset 3px 0 6px -3px rgb(255 255 255 / 0.12);
    cursor: pointer;
    transform-origin: left center;
    transition:
      transform 0.8s cubic-bezier(0.4, 0, 0.2, 1),
      opacity 0.3s 0.5s,
      visibility 0s 0.8s;
    outline: none;
  }

  .cover:focus-visible .emboss {
    outline: 1px dashed rgb(0 0 0 / 0.35);
    outline-offset: 0.75rem;
  }

  .open .cover {
    transform: rotateY(-100deg);
    opacity: 0;
    visibility: hidden;
  }

  .book-frame:not(.open) .cover {
    transition:
      transform 0.8s cubic-bezier(0.4, 0, 0.2, 1),
      opacity 0.25s;
  }

  /* Elastic band. */
  .band {
    position: absolute;
    top: 0;
    bottom: 0;
    right: 1.4rem;
    width: 0.7rem;
    background: linear-gradient(
      90deg,
      rgb(0 0 0 / 0.35),
      var(--red-dark) 30%,
      #8c1d22 60%,
      rgb(0 0 0 / 0.3)
    );
    box-shadow: 1px 0 2px rgb(0 0 0 / 0.25);
  }

  .emboss {
    grid-row: 2;
    max-width: 24rem;
    text-align: center;
    font-family: var(--font-book);
  }

  /* Pressed into the cover, lit from above: dark upper edge, light lower edge. */
  .cover-title,
  .cover-description {
    color: var(--emboss-ink);
    text-shadow: var(--emboss-shadow);
    overflow-wrap: anywhere;
  }

  .cover-title {
    margin: 0;
    font-size: 2.6rem;
    font-weight: 600;
    line-height: 1.15;
    letter-spacing: 0.02em;
  }

  .cover-description {
    margin: 0.9rem 0 0;
    font-size: 1.2rem;
    font-style: italic;
    line-height: 1.4;
  }

  .hint {
    grid-row: 3;
    align-self: end;
    font-size: 1.6rem;
    line-height: 1;
    color: var(--emboss-ink);
    text-shadow: var(--emboss-shadow);
    opacity: 0.6;
  }

  @media (prefers-reduced-motion: reduce) {
    .cover,
    .book-frame:not(.open) .cover {
      transition:
        opacity 0.25s,
        visibility 0s 0.25s;
    }

    .open .cover {
      transform: none;
    }
  }

  @media (max-width: 800px) {
    .book-frame {
      padding: 0.5rem;
    }

    .cover {
      padding: 1rem 2.75rem 1rem 1rem;
    }

    .cover-title {
      font-size: 2rem;
    }

    .page {
      top: 0.8rem;
      left: 1.6rem;
    }
  }
</style>
