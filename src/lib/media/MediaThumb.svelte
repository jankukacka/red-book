<script lang="ts">
  import type { MediaItem } from '../model/types'
  import { thumbUrl } from './urls'

  let { item, alt = '' }: { item: MediaItem; alt?: string } = $props()

  let src = $state<string | undefined>()
  let failed = $state(false)

  $effect(() => {
    let cancelled = false
    src = undefined
    failed = false
    thumbUrl(item).then(
      (url) => !cancelled && (src = url),
      () => !cancelled && (failed = true),
    )
    return () => (cancelled = true)
  })
</script>

{#if src}
  <img class="thumb" {src} {alt} draggable="false" />
{:else}
  <span class="thumb placeholder" class:failed title={failed ? 'Could not load photo' : ''}></span>
{/if}

<style>
  .thumb {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .placeholder {
    background: var(--border);
  }

  .placeholder.failed {
    background: repeating-linear-gradient(45deg, #eee, #eee 6px, #ddd 6px, #ddd 12px);
  }
</style>
