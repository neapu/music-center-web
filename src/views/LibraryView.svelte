<script lang="ts">
  import {
    Check,
    CheckSquare,
    FileText,
    ListPlus,
    Music2,
    Pencil,
    Play,
    RefreshCw,
    Search,
    Shuffle,
    Trash2,
    Upload,
    X,
  } from 'lucide-svelte'
  import AddToPlaylistModal from '../components/AddToPlaylistModal.svelte'
  import TrackEditModal from '../components/TrackEditModal.svelte'
  import { coverUrl } from '../lib/api'
  import { formatTime } from '../lib/format'
  import { library } from '../lib/stores/library.svelte'
  import { player } from '../lib/stores/player.svelte'
  import { playlists } from '../lib/stores/playlist.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import type { MusicInfo } from '../lib/types'

  let editingTrack = $state<MusicInfo | null>(null)
  let addingToPlaylistTrack = $state<MusicInfo | null>(null)
  let batchPlaylistOpen = $state(false)
  let deletingHash = $state<string | null>(null)

  let batchMode = $state(false)
  let selectedHashes = $state<Set<string>>(new Set())
  let lastClickedIdx = $state<number | null>(null)
  let batchDeleting = $state(false)

  let activeHash = $derived(
    player.state.currentTrack?.source === 'library'
      ? player.state.currentTrack.hash
      : null,
  )

  let selectedTracks = $derived.by(() =>
    library.filteredTracks.filter((t) => selectedHashes.has(t.hash)),
  )

  let allFilteredSelected = $derived(
    library.filteredTracks.length > 0 &&
      selectedTracks.length === library.filteredTracks.length,
  )

  function toggleBatchMode(): void {
    batchMode = !batchMode
    selectedHashes = new Set()
    lastClickedIdx = null
  }

  function toggleSelectRow(index: number, hash: string, e: MouseEvent): void {
    const next = new Set(selectedHashes)
    if (e.shiftKey && lastClickedIdx !== null) {
      const start = Math.min(lastClickedIdx, index)
      const end = Math.max(lastClickedIdx, index)
      for (let i = start; i <= end; i++) {
        const item = library.filteredTracks[i]
        if (item) next.add(item.hash)
      }
    } else if (next.has(hash)) {
      next.delete(hash)
    } else {
      next.add(hash)
    }
    selectedHashes = next
    lastClickedIdx = index
  }

  function toggleSelectAll(): void {
    if (allFilteredSelected) {
      selectedHashes = new Set()
    } else {
      selectedHashes = new Set(library.filteredTracks.map((t) => t.hash))
    }
  }

  function playSelected(): void {
    const hashes = selectedTracks.map((t) => t.hash)
    if (hashes.length === 0) return
    void player.playLibrary(hashes, 0)
  }

  async function batchDeleteSelected(): Promise<void> {
    const targets = selectedTracks
    if (targets.length === 0) return
    if (
      !window.confirm(
        `确定要从服务端永久删除选中的 ${targets.length} 首歌曲吗？此操作不可撤销。`,
      )
    ) {
      return
    }
    batchDeleting = true
    let ok = 0
    try {
      for (const track of targets) {
        try {
          await library.remove(track.hash)
          ok++
        } catch {
          // continue deleting remaining tracks
        }
      }
      selectedHashes = new Set()
      toast.success(`已删除 ${ok} 首歌曲`)
    } finally {
      batchDeleting = false
    }
  }

  function playFromIndex(index: number): void {
    const hashes = library.filteredTracks.map((t) => t.hash)
    if (hashes.length === 0) return
    void player.playLibrary(hashes, index)
  }

  async function playShuffleAll(): Promise<void> {
    const hashes = library.filteredTracks.map((t) => t.hash)
    if (hashes.length === 0) return
    await player.setMode('shuffle')
    const randomIdx = Math.floor(Math.random() * hashes.length)
    await player.playLibrary(hashes, randomIdx)
  }

  async function confirmDelete(track: MusicInfo): Promise<void> {
    if (!window.confirm(`确定要从服务端删除《${track.title}》吗？此操作不可撤销。`)) {
      return
    }
    deletingHash = track.hash
    try {
      await library.remove(track.hash)
      toast.success(`已删除《${track.title}》`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    } finally {
      deletingHash = null
    }
  }
</script>

<div class="library-view">
  <div class="page-header">
    <div>
      <h1 class="page-title">音乐曲库</h1>
      <p class="page-subtitle">
        共 {library.tracks.length} 首曲目 · 总时长 {formatTime(library.totalDuration)}
      </p>
    </div>

    <div class="header-right">
      <div class="search-box">
        <Search size={15} />
        <input
          type="search"
          class="search-input"
          placeholder="搜索歌名、歌手、专辑或格式..."
          bind:value={library.query}
        />
      </div>

      <div class="header-actions">
        <button
          type="button"
          class="btn btn-primary"
          disabled={library.filteredTracks.length === 0}
          onclick={() => playFromIndex(0)}
        >
          <Play size={15} fill="currentColor" />
          <span>播放全部</span>
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          disabled={library.filteredTracks.length === 0}
          onclick={playShuffleAll}
        >
          <Shuffle size={15} />
          <span>随机播放</span>
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          class:batch-active={batchMode}
          disabled={library.tracks.length === 0}
          onclick={toggleBatchMode}
        >
          {#if batchMode}
            <X size={15} />
            <span>退出批量</span>
          {:else}
            <CheckSquare size={15} />
            <span>批量管理</span>
          {/if}
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          onclick={() => router.navigate('upload')}
        >
          <Upload size={15} />
          <span>上传</span>
        </button>
        <button
          type="button"
          class="icon-btn"
          onclick={() => library.load()}
          disabled={library.loading}
          title="刷新曲库"
        >
          <RefreshCw size={17} class={library.loading ? 'spin' : ''} />
        </button>
      </div>
    </div>
  </div>

  {#if batchMode}
    <div class="batch-bar glass-card">
      <div class="batch-left">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          onclick={toggleSelectAll}
        >
          <CheckSquare size={14} />
          <span>{allFilteredSelected ? '取消全选' : '全选当前'}</span>
        </button>
        <span class="batch-count">
          已选 <strong>{selectedTracks.length}</strong> / {library.filteredTracks.length} 首（按住 Shift 点击可连选）
        </span>
      </div>
      <div class="batch-actions">
        <button
          type="button"
          class="btn btn-primary btn-sm"
          disabled={selectedTracks.length === 0}
          onclick={playSelected}
        >
          <Play size={14} fill="currentColor" />
          <span>播放所选</span>
        </button>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          disabled={selectedTracks.length === 0}
          onclick={() => (batchPlaylistOpen = true)}
        >
          <ListPlus size={14} />
          <span>添加到歌单</span>
        </button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          disabled={selectedTracks.length === 0 || batchDeleting}
          onclick={batchDeleteSelected}
        >
          <Trash2 size={14} />
          <span>{batchDeleting ? '删除中...' : '批量删除'}</span>
        </button>
      </div>
    </div>
  {/if}

  <div class="table-card glass-card">
    {#if library.loading && library.tracks.length === 0}
      <div class="empty-state">
        <p>正在加载曲库...</p>
      </div>
    {:else if library.tracks.length === 0}
      <div class="empty-state">
        <Music2 size={38} />
        <h3>曲库还是空的</h3>
        <p>上传你的第一首无损或 MP3 音频文件，服务端会自动校验并入库。</p>
        <button
          type="button"
          class="btn btn-primary"
          onclick={() => router.navigate('upload')}
        >
          <Upload size={15} />
          <span>前往上传音乐</span>
        </button>
      </div>
    {:else if library.filteredTracks.length === 0}
      <div class="empty-state">
        <Search size={34} />
        <h3>没有匹配的曲目</h3>
        <p>试试更换关键词，或者清空搜索条件。</p>
      </div>
    {:else}
      <div class="track-list">
        {#each library.filteredTracks as track, index (track.hash)}
          {@const isCurrent = track.hash === activeHash}
          {@const thumb = coverUrl(track.cover)}
          {@const memberCount = playlists.getPlaylistsForTrack(track.hash).length}
          {@const isSelected = batchMode && selectedHashes.has(track.hash)}
          <div
            class="track-row"
            class:active={!batchMode && isCurrent}
            class:selected={isSelected}
          >
            <button
              type="button"
              class="row-main"
              onclick={(e) => {
                if (batchMode) {
                  toggleSelectRow(index, track.hash, e)
                } else {
                  playFromIndex(index)
                }
              }}
            >
              <div class="row-index">
                {#if batchMode}
                  <span class="select-box" class:checked={isSelected}>
                    {#if isSelected}
                      <Check size={13} strokeWidth={2.5} />
                    {/if}
                  </span>
                {:else if isCurrent}
                  <span
                    class="eq-bars"
                    class:paused={player.state.status !== 'playing'}
                  >
                    <span></span><span></span><span></span>
                  </span>
                {:else}
                  <span>{index + 1}</span>
                {/if}
              </div>

              <div class="row-cover">
                {#if thumb}
                  <img src={thumb} alt={track.title} loading="lazy" />
                {:else}
                  <Music2 size={17} />
                {/if}
              </div>

              <div class="row-info">
                <div class="row-title">
                  <span>{track.title}</span>
                  {#if track.lrc}
                    <span class="lrc-pill" title="已关联歌词">
                      <FileText size={11} />
                      词
                    </span>
                  {/if}
                </div>
                <div class="row-sub">
                  <span>{track.artist || '未知艺术家'}</span>
                  {#if track.album}
                    <span class="inline-album">
                      <span class="dot">·</span>
                      <span>{track.album}</span>
                    </span>
                  {/if}
                </div>
              </div>

              <div class="row-album" title={track.album || ''}>
                {track.album || '—'}
              </div>

              <div class="row-format">
                <span class="badge">{track.ext.toUpperCase()}</span>
                {#if track.bitrate > 0}
                  <span class="bitrate">{track.bitrate}k</span>
                {/if}
              </div>

              <div class="row-duration">{formatTime(track.duration)}</div>
            </button>

            {#if !batchMode}
              <div class="row-actions">
                <button
                  type="button"
                  class="icon-btn"
                  class:active={memberCount > 0}
                  onclick={() => (addingToPlaylistTrack = track)}
                  title={memberCount > 0
                    ? `添加到歌单（已加入 ${memberCount} 个歌单）`
                    : '添加到歌单'}
                >
                  <ListPlus size={16} />
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  onclick={() => (editingTrack = track)}
                  title="编辑元数据 / 封面 / 歌词"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  class="icon-btn danger"
                  disabled={deletingHash === track.hash}
                  onclick={() => confirmDelete(track)}
                  title="删除歌曲"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

{#if editingTrack}
  <TrackEditModal
    track={editingTrack}
    onClose={() => (editingTrack = null)}
  />
{/if}

{#if addingToPlaylistTrack}
  <AddToPlaylistModal
    track={addingToPlaylistTrack}
    onClose={() => (addingToPlaylistTrack = null)}
  />
{/if}

{#if batchPlaylistOpen && selectedTracks.length > 0}
  <AddToPlaylistModal
    tracks={selectedTracks}
    onClose={() => (batchPlaylistOpen = false)}
  />
{/if}

<style>
  .library-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    flex: 1;
    justify-content: flex-end;
    min-width: 260px;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .search-box {
    display: flex;
    align-items: center;
    gap: 8px;
    width: min(300px, 100%);
    min-width: 180px;
    padding: 0 12px;
    height: 36px;
    border-radius: var(--radius-sm);
    background: var(--surface-input);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .search-box:focus-within {
    border-color: var(--accent);
    background: var(--surface-input-focus);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }

  .search-input {
    border: none;
    outline: none;
    background: transparent;
    width: 100%;
    font-size: 13px;
    color: var(--text-primary);
  }

  .table-card {
    flex: 1;
    min-height: 0;
    padding: 8px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .track-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-right: 4px;
  }

  .track-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: 12px;
    transition: background 0.15s ease;
  }

  .track-row:hover {
    background: var(--surface-hover);
  }

  .track-row.active,
  .track-row.selected {
    background: var(--accent-soft);
  }

  .batch-active {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
  }

  .batch-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    flex-wrap: wrap;
    flex-shrink: 0;
  }

  .batch-left,
  .batch-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .batch-count {
    font-size: 13px;
    color: var(--text-secondary);
  }

  .btn-sm {
    padding: 7px 12px;
    font-size: 13px;
  }

  .select-box {
    width: 19px;
    height: 19px;
    border-radius: 6px;
    border: 1.5px solid var(--border-strong);
    background: var(--surface-input);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-contrast);
  }

  .select-box.checked {
    background: var(--accent);
    border-color: var(--accent);
  }

  .row-main {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 32px 44px minmax(0, 1.35fr) minmax(0, 1fr) auto 58px;
    align-items: center;
    gap: 14px;
    text-align: left;
    padding: 6px 4px;
  }

  .row-index {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .row-cover {
    width: 44px;
    height: 44px;
    border-radius: 10px;
    overflow: hidden;
    background: rgba(79, 70, 229, 0.09);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(255, 255, 255, 0.7);
  }

  .row-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .row-info {
    min-width: 0;
  }

  .row-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .row-title > span:first-child {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .track-row.active .row-title {
    color: var(--accent);
  }

  .lrc-pill {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 1px 6px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 500;
    background: var(--accent-soft);
    color: var(--accent);
    flex-shrink: 0;
  }

  .row-sub {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 3px;
  }

  .inline-album {
    display: none;
  }

  .row-album {
    font-size: 13px;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dot {
    margin: 0 5px;
  }

  .row-format {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .bitrate {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .row-duration {
    font-size: 13px;
    color: var(--text-muted);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .icon-btn.danger:hover:not(:disabled) {
    background: var(--danger-soft);
    color: var(--danger);
  }

  :global(.spin) {
    animation: spin 0.9s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 1080px) {
    .row-main {
      grid-template-columns: 30px 44px minmax(0, 1fr) auto 56px;
      gap: 12px;
    }

    .row-album {
      display: none;
    }

    .inline-album {
      display: inline;
    }
  }

  @media (max-width: 980px) {
    .library-view {
      height: auto;
    }

    .table-card {
      overflow: visible;
    }
  }

  @media (max-width: 720px) {
    .row-main {
      grid-template-columns: 24px 40px minmax(0, 1fr) 48px;
      gap: 10px;
    }

    .row-format {
      display: none;
    }
  }
</style>
