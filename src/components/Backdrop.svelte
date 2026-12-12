<script lang="ts">
  import { backgroundUrl, coverUrl } from '../lib/api'
  import { background } from '../lib/stores/background.svelte'
  import { player } from '../lib/stores/player.svelte'

  let imageUrl = $derived.by(() => {
    if (background.mode === 'none') return null
    if (background.mode === 'server') {
      return backgroundUrl(background.selectedFileName)
    }
    return coverUrl(player.currentCoverFile)
  })

  let effectiveBlur = $derived(
    background.mode === 'cover' ? Math.max(42, background.blurPx) : background.blurPx,
  )
</script>

<div class="backdrop-root" aria-hidden="true">
  <div class="ambient-mesh"></div>

  {#if imageUrl}
    <div
      class="backdrop-image"
      style="background-image: url('{imageUrl}'); filter: blur({effectiveBlur}px) saturate(1.25);"
    ></div>
  {/if}

  <div
    class="backdrop-veil"
    style="background: rgba(var(--veil-rgb), {imageUrl ? background.veilOpacity : 0.45});"
  ></div>
</div>

<style>
  .backdrop-root {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
    background: var(--bg-base);
  }

  .ambient-mesh {
    position: absolute;
    inset: -10%;
    background: var(--ambient-mesh);
  }

  .backdrop-image {
    position: absolute;
    inset: -48px;
    background-size: cover;
    background-position: center;
    transform: scale(1.08);
    transition:
      background-image 0.55s ease,
      filter 0.35s ease;
    opacity: 1;
  }

  .backdrop-veil {
    position: absolute;
    inset: 0;
    transition: background 0.35s ease;
  }
</style>
