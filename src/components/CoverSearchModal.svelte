<script lang="ts">
  import { Check, Image as ImageIcon, Loader2, Search, X } from 'lucide-svelte'
  import { onDestroy, onMount } from 'svelte'
  import { createOverlayDismiss } from '../lib/modal'
  import { downloadCoverBlob, searchOnlineCovers } from '../lib/online-cover'
  import type { OnlineCoverCandidate } from '../lib/online-cover'
  import { toast } from '../lib/stores/toast.svelte'

  interface Props {
    initialQuery: string
    onApply: (blob: Blob, ext: string) => void | Promise<void>
    onClose: () => void
  }

  let { initialQuery, onApply, onClose }: Props = $props()

  const overlayDismiss = createOverlayDismiss(() => onClose())

  let query = $state('')
  let loading = $state(false)
  let applyingId = $state<string | null>(null)
  let errorMsg = $state<string | null>(null)
  let results = $state<OnlineCoverCandidate[]>([])
  let abortCtrl: AbortController | null = null

  async function runSearch(q = query): Promise<void> {
    const trimmed = q.trim()
    if (!trimmed) return

    abortCtrl?.abort()
    const ctrl = new AbortController()
    abortCtrl = ctrl

    loading = true
    errorMsg = null
    try {
      const list = await searchOnlineCovers(trimmed, ctrl.signal)
      if (ctrl.signal.aborted) return
      results = list
    } catch (err) {
      if (ctrl.signal.aborted) return
      results = []
      errorMsg = err instanceof Error ? err.message : '搜索封面失败'
    } finally {
      if (!ctrl.signal.aborted) loading = false
    }
  }

  async function pickCover(item: OnlineCoverCandidate): Promise<void> {
    applyingId = item.id
    try {
      const { blob, ext } = await downloadCoverBlob(item.fullUrl)
      await onApply(blob, ext)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '应用封面失败')
    } finally {
      applyingId = null
    }
  }

  onMount(() => {
    query = initialQuery.trim()
    if (query) {
      void runSearch(query)
    }
  })

  onDestroy(() => {
    abortCtrl?.abort()
  })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="modal-overlay"
  onpointerdown={overlayDismiss.onpointerdown}
  onclick={overlayDismiss.onclick}
>
  <div class="modal-card glass-panel">
    <div class="modal-header">
      <div>
        <h3>在线搜索专辑封面</h3>
        <p class="modal-sub">点击任意高清封面即可自动下载并保存到服务端</p>
      </div>
      <button type="button" class="icon-btn" onclick={onClose} aria-label="关闭">
        <X size={18} />
      </button>
    </div>

    <form
      class="search-bar"
      onsubmit={(e) => {
        e.preventDefault()
        void runSearch()
      }}
    >
      <div class="search-input-wrap">
        <Search size={16} />
        <input
          type="search"
          placeholder="输入专辑名、歌名或歌手..."
          bind:value={query}
        />
      </div>
      <button
        type="submit"
        class="btn btn-primary"
        disabled={loading || !query.trim()}
      >
        {#if loading}
          <Loader2 size={15} class="spin" />
          <span>搜索中...</span>
        {:else}
          <Search size={15} />
          <span>搜索</span>
        {/if}
      </button>
    </form>

    <div class="grid-scroll">
      {#if loading && results.length === 0}
        <div class="empty-box">
          <Loader2 size={26} class="spin" />
          <p>正在搜索在线专辑封面...</p>
        </div>
      {:else if errorMsg}
        <div class="empty-box error">
          <p>{errorMsg}</p>
        </div>
      {:else if results.length === 0}
        <div class="empty-box">
          <ImageIcon size={32} />
          <p>未找到匹配封面，请尝试更换专辑名或歌手关键词。</p>
        </div>
      {:else}
        <div class="cover-grid">
          {#each results as item (item.id)}
            <button
              type="button"
              class="cover-tile"
              disabled={applyingId !== null}
              onclick={() => pickCover(item)}
            >
              <div class="tile-img">
                <img src={item.previewUrl} alt={item.album} loading="lazy" />
                {#if applyingId === item.id}
                  <div class="tile-mask">
                    <Loader2 size={22} class="spin" />
                  </div>
                {:else}
                  <div class="tile-hover">
                    <Check size={16} />
                    <span>选用此封面</span>
                  </div>
                {/if}
              </div>
              <div class="tile-title" title={item.album}>{item.album}</div>
              <div class="tile-artist" title={item.artist}>{item.artist}</div>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: var(--overlay-bg);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 78;
  }

  .modal-card {
    width: min(820px, 100%);
    height: min(660px, calc(100vh - 36px));
    border-radius: var(--radius-lg);
    background: var(--surface-modal);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 20px 12px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .modal-header h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
  }

  .modal-sub {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  .search-bar {
    display: flex;
    gap: 10px;
    padding: 12px 20px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .search-input-wrap {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    height: 40px;
    border-radius: var(--radius-sm);
    background: var(--surface-input);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .search-input-wrap:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }

  .search-input-wrap input {
    border: none;
    outline: none;
    background: transparent;
    width: 100%;
    font-size: 14px;
    color: var(--text-primary);
  }

  .grid-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 20px;
  }

  .empty-box {
    height: 100%;
    min-height: 220px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 10px;
    color: var(--text-muted);
    font-size: 13px;
  }

  .empty-box.error {
    color: var(--danger);
  }

  .cover-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 14px;
  }

  .cover-tile {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border-radius: 14px;
    background: rgba(15, 23, 42, 0.03);
    border: 1px solid var(--border-subtle);
    text-align: left;
    transition:
      transform 0.14s ease,
      border-color 0.14s ease,
      background 0.14s ease;
  }

  .cover-tile:hover:not(:disabled) {
    transform: translateY(-2px);
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .tile-img {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    border-radius: 10px;
    overflow: hidden;
    background: rgba(15, 23, 42, 0.06);
  }

  .tile-img img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .tile-hover,
  .tile-mask {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    background: rgba(15, 23, 42, 0.48);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
  }

  .tile-hover {
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  .cover-tile:hover .tile-hover {
    opacity: 1;
  }

  .tile-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tile-artist {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
