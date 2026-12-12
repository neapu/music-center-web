<script lang="ts">
  import { Check, FileText, Languages, Loader2, Music2, Search, X } from 'lucide-svelte'
  import { onDestroy, onMount } from 'svelte'
  import { formatTime } from '../lib/format'
  import { createOverlayDismiss } from '../lib/modal'
  import { searchOnlineLyrics } from '../lib/online-lyrics'
  import type { OnlineLyricsCandidate } from '../lib/online-lyrics'
  import { toSimplifiedChinese } from '../lib/zh-convert'

  interface Props {
    initialTitle: string
    initialArtist?: string
    duration?: number
    applyLabel?: string
    onApply: (lrcText: string) => void | Promise<void>
    onClose: () => void
  }

  let {
    initialTitle,
    initialArtist = '',
    duration,
    applyLabel = '保存并应用歌词',
    onApply,
    onClose,
  }: Props = $props()

  let query = $state('')
  let loading = $state(false)
  let applying = $state(false)
  let errorMsg = $state<string | null>(null)
  let results = $state<OnlineLyricsCandidate[]>([])
  let selectedId = $state<number | null>(null)
  let preferSynced = $state(true)
  let convertToSimplified = $state(false)
  let simplifiedPreview = $state('')
  let abortController: AbortController | null = null
  const overlayDismiss = createOverlayDismiss(() => onClose())

  let selected = $derived.by(
    () => results.find((r) => r.id === selectedId) ?? results[0] ?? null,
  )

  let rawPreviewText = $derived.by(() => {
    if (!selected) return ''
    if (preferSynced && selected.syncedLyrics) return selected.syncedLyrics
    return selected.plainLyrics ?? selected.syncedLyrics ?? ''
  })

  $effect(() => {
    const raw = rawPreviewText
    if (!convertToSimplified || !raw) {
      simplifiedPreview = raw
      return
    }
    let cancelled = false
    void toSimplifiedChinese(raw).then((converted) => {
      if (!cancelled) {
        simplifiedPreview = converted
      }
    })
    return () => {
      cancelled = true
    }
  })

  let previewText = $derived(convertToSimplified ? simplifiedPreview : rawPreviewText)

  function isDurationMatch(candDuration: number): boolean {
    if (!duration || duration <= 0 || candDuration <= 0) return false
    return Math.abs(candDuration - duration) <= 3
  }

  async function runSearch(q = query): Promise<void> {
    const trimmed = q.trim()
    if (!trimmed) return

    abortController?.abort()
    const ctrl = new AbortController()
    abortController = ctrl

    loading = true
    errorMsg = null
    try {
      const list = await searchOnlineLyrics(trimmed, duration, ctrl.signal)
      if (ctrl.signal.aborted) return
      results = list
      const firstPlayable =
        list.find((r) => r.syncedLyrics || r.plainLyrics) ?? list[0] ?? null
      selectedId = firstPlayable?.id ?? null
      preferSynced = Boolean(firstPlayable?.syncedLyrics)
    } catch (err) {
      if (ctrl.signal.aborted) return
      results = []
      selectedId = null
      errorMsg = err instanceof Error ? err.message : '搜索歌词失败'
    } finally {
      if (!ctrl.signal.aborted) {
        loading = false
      }
    }
  }

  async function handleApply(): Promise<void> {
    if (!previewText.trim()) return
    applying = true
    try {
      await onApply(previewText)
      onClose()
    } finally {
      applying = false
    }
  }

  function selectCandidate(item: OnlineLyricsCandidate): void {
    selectedId = item.id
    if (item.syncedLyrics && !item.plainLyrics) {
      preferSynced = true
    } else if (!item.syncedLyrics && item.plainLyrics) {
      preferSynced = false
    }
  }

  onMount(() => {
    const initialQuery = [initialTitle.trim(), initialArtist.trim()]
      .filter(Boolean)
      .join(' ')
    query = initialQuery
    if (initialQuery) {
      void runSearch(initialQuery)
    }
  })

  onDestroy(() => {
    abortController?.abort()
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
        <h3>在线搜索歌词</h3>
        <p class="modal-sub">
          数据源：LRCLIB · 支持时间轴 LRC 与纯文本歌词
          {#if duration && duration > 0}
            · 当前曲目时长 {formatTime(duration)}
          {/if}
        </p>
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
          placeholder="输入歌名、歌手关键词（如去掉 Live/Remastered 可提高命中率）..."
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

    <div class="modal-body">
      <div class="results-col">
        {#if loading && results.length === 0}
          <div class="col-empty">
            <Loader2 size={26} class="spin" />
            <p>正在搜索在线歌词...</p>
          </div>
        {:else if errorMsg}
          <div class="col-empty error">
            <p>{errorMsg}</p>
          </div>
        {:else if results.length === 0}
          <div class="col-empty">
            <FileText size={28} />
            <p>未找到匹配歌词，请尝试简化关键词（例如仅输入歌名）。</p>
          </div>
        {:else}
          <div class="results-list">
            {#each results as item (item.id)}
              {@const active = selected?.id === item.id}
              <button
                type="button"
                class="result-row"
                class:active
                onclick={() => selectCandidate(item)}
              >
                <div class="r-top">
                  <span class="r-title">{item.title}</span>
                  {#if item.duration > 0}
                    <span class="r-dur">{formatTime(item.duration)}</span>
                  {/if}
                </div>
                <div class="r-sub">
                  {item.artist}{item.album ? ` · ${item.album}` : ''}
                </div>
                <div class="r-badges">
                  {#if item.syncedLyrics}
                    <span class="badge badge-accent">时间轴 LRC</span>
                  {:else if item.plainLyrics}
                    <span class="badge">纯文本</span>
                  {:else if item.instrumental}
                    <span class="badge badge-warning">纯音乐</span>
                  {/if}
                  {#if isDurationMatch(item.duration)}
                    <span class="badge badge-success">时长匹配</span>
                  {/if}
                </div>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <div class="preview-col">
        {#if !selected}
          <div class="col-empty">
            <Music2 size={28} />
            <p>在左侧选择一条结果即可预览完整歌词。</p>
          </div>
        {:else if !selected.syncedLyrics && !selected.plainLyrics}
          <div class="col-empty">
            <Music2 size={28} />
            <p>该条目被标记为纯音乐，无歌词文本。</p>
          </div>
        {:else}
          <div class="preview-head">
            <div class="preview-title">{selected.title} — {selected.artist}</div>
            <div class="preview-tools">
              <button
                type="button"
                class="t2s-btn"
                class:active={convertToSimplified}
                onclick={() => (convertToSimplified = !convertToSimplified)}
                title="将繁体歌词转换为简体中文"
              >
                <Languages size={14} />
                <span>{convertToSimplified ? '已转简体' : '繁→简'}</span>
              </button>
              {#if selected.syncedLyrics && selected.plainLyrics}
                <div class="mode-switch">
                  <button
                    type="button"
                    class:active={preferSynced}
                    onclick={() => (preferSynced = true)}
                  >
                    时间轴 LRC
                  </button>
                  <button
                    type="button"
                    class:active={!preferSynced}
                    onclick={() => (preferSynced = false)}
                  >
                    纯文本
                  </button>
                </div>
              {/if}
            </div>
          </div>
          <pre class="preview-text">{previewText}</pre>
        {/if}
      </div>
    </div>

    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" onclick={onClose}>
        取消
      </button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={applying || !previewText.trim()}
        onclick={handleApply}
      >
        <Check size={15} />
        <span>{applying ? '应用中...' : applyLabel}</span>
      </button>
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
    z-index: 75;
  }

  .modal-card {
    width: min(920px, 100%);
    height: min(680px, calc(100vh - 36px));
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

  .modal-body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
    overflow: hidden;
  }

  .results-col {
    border-right: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .results-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .result-row {
    padding: 10px 12px;
    border-radius: 12px;
    text-align: left;
    border: 1px solid transparent;
    background: rgba(15, 23, 42, 0.02);
    display: flex;
    flex-direction: column;
    gap: 5px;
    transition:
      background 0.14s ease,
      border-color 0.14s ease;
  }

  .result-row:hover {
    background: rgba(15, 23, 42, 0.05);
  }

  .result-row.active {
    background: var(--accent-soft);
    border-color: rgba(79, 70, 229, 0.28);
  }

  .r-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .r-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .r-dur {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .r-sub {
    font-size: 12px;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .r-badges {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
    margin-top: 2px;
  }

  .preview-col {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    background: var(--surface-preview);
  }

  .preview-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .preview-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .preview-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .t2s-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
    background: rgba(15, 23, 42, 0.06);
    transition:
      background 0.14s ease,
      color 0.14s ease;
  }

  .t2s-btn:hover {
    background: rgba(15, 23, 42, 0.1);
    color: var(--text-primary);
  }

  .t2s-btn.active {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .mode-switch {
    display: inline-flex;
    padding: 3px;
    border-radius: 9px;
    background: rgba(15, 23, 42, 0.06);
    gap: 2px;
  }

  .mode-switch button {
    padding: 4px 10px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 500;
    color: var(--text-secondary);
  }

  .mode-switch button.active {
    background: var(--surface-input-focus);
    color: var(--accent);
    box-shadow: var(--shadow-sm);
  }

  .preview-text {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin: 0;
    padding: 16px 18px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    line-height: 1.7;
    color: var(--text-primary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .col-empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 10px;
    padding: 24px;
    color: var(--text-muted);
    font-size: 13px;
  }

  .col-empty.error {
    color: var(--danger);
  }

  .col-empty p {
    margin: 0;
    max-width: 280px;
    line-height: 1.5;
  }

  .modal-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    padding: 12px 20px;
    border-top: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  @media (max-width: 760px) {
    .modal-body {
      grid-template-columns: 1fr;
      grid-template-rows: 42% 58%;
    }

    .results-col {
      border-right: none;
      border-bottom: 1px solid var(--border-subtle);
    }
  }
</style>
