<script lang="ts">
  import {
    Check,
    GripVertical,
    ListMusic,
    Music2,
    Pencil,
    Play,
    Plus,
    Search,
    Shuffle,
    Trash2,
    X,
  } from 'lucide-svelte'
  import { onMount } from 'svelte'
  import { coverUrl } from '../lib/api'
  import { formatTime } from '../lib/format'
  import { createOverlayDismiss } from '../lib/modal'
  import { library } from '../lib/stores/library.svelte'
  import { player } from '../lib/stores/player.svelte'
  import { playlists } from '../lib/stores/playlist.svelte'
  import { toast } from '../lib/stores/toast.svelte'

  let createOpen = $state(false)
  let createName = $state('')
  let createDesc = $state('')
  let creating = $state(false)

  let editOpen = $state(false)
  let editName = $state('')
  let editDesc = $state('')
  let savingEdit = $state(false)

  let pickerOpen = $state(false)
  let pickerQuery = $state('')
  let pickerSelected = $state<Set<string>>(new Set())
  let addingTracks = $state(false)

  // Drag-and-drop state
  let dragIndex = $state<number | null>(null)
  let dropTargetIndex = $state<number | null>(null)
  let dropPosition = $state<'before' | 'after'>('before')

  const createOverlay = createOverlayDismiss(() => (createOpen = false))
  const editOverlay = createOverlayDismiss(() => (editOpen = false))
  const pickerOverlay = createOverlayDismiss(() => (pickerOpen = false))

  onMount(() => {
    void playlists.load()
  })

  let detail = $derived(playlists.currentDetail)
  let detailTotalDuration = $derived.by(() =>
    (detail?.tracks ?? []).reduce((sum, t) => sum + (t.duration || 0), 0),
  )
  let activeHash = $derived(
    player.state.currentTrack?.source === 'library'
      ? player.state.currentTrack.hash
      : null,
  )

  let availableToPick = $derived.by(() => {
    const existing = new Set(detail?.trackHashes ?? [])
    const q = pickerQuery.trim().toLowerCase()
    return library.tracks.filter((t) => {
      if (existing.has(t.hash)) return false
      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        (t.artist?.toLowerCase().includes(q) ?? false) ||
        (t.album?.toLowerCase().includes(q) ?? false)
      )
    })
  })

  async function submitCreate(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    if (!createName.trim()) return
    creating = true
    try {
      const created = await playlists.create({
        name: createName.trim(),
        description: createDesc.trim() || undefined,
      })
      createName = ''
      createDesc = ''
      createOpen = false
      toast.success(`已创建歌单「${created.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建歌单失败')
    } finally {
      creating = false
    }
  }

  function openEdit(): void {
    if (!detail) return
    editName = detail.name
    editDesc = detail.description ?? ''
    editOpen = true
  }

  async function submitEdit(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    if (!detail || !editName.trim()) return
    savingEdit = true
    try {
      await playlists.update(detail.id, {
        name: editName.trim(),
        description: editDesc.trim() ? editDesc.trim() : null,
      })
      editOpen = false
      toast.success('歌单信息已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
    } finally {
      savingEdit = false
    }
  }

  async function confirmDeletePlaylist(): Promise<void> {
    if (!detail) return
    if (
      !window.confirm(
        `确定要删除歌单「${detail.name}」吗？（不会删除曲库中的原始音频文件）`,
      )
    ) {
      return
    }
    try {
      const name = detail.name
      await playlists.remove(detail.id)
      toast.success(`已删除歌单「${name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败')
    }
  }

  function openPicker(): void {
    pickerQuery = ''
    pickerSelected = new Set()
    pickerOpen = true
  }

  function togglePickerHash(hash: string): void {
    const next = new Set(pickerSelected)
    if (next.has(hash)) next.delete(hash)
    else next.add(hash)
    pickerSelected = next
  }

  async function confirmAddSelected(): Promise<void> {
    if (!detail || pickerSelected.size === 0) return
    addingTracks = true
    try {
      const hashes = Array.from(pickerSelected)
      await playlists.addTracks(detail.id, hashes)
      pickerOpen = false
      toast.success(`已添加 ${hashes.length} 首歌曲到歌单`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '添加歌曲失败')
    } finally {
      addingTracks = false
    }
  }

  async function removeFromPlaylist(hash: string, title: string): Promise<void> {
    if (!detail) return
    try {
      await playlists.removeTrack(detail.id, hash)
      toast.success(`已将《${title}》移出歌单`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除失败')
    }
  }

  function playPlaylistFrom(index = 0): void {
    if (!detail || detail.trackHashes.length === 0) return
    void player.playLibrary(detail.trackHashes, index)
  }

  async function shufflePlaylist(): Promise<void> {
    if (!detail || detail.trackHashes.length === 0) return
    await player.setMode('shuffle')
    const idx = Math.floor(Math.random() * detail.trackHashes.length)
    await player.playLibrary(detail.trackHashes, idx)
  }

  // Drag-and-drop handlers
  function onDragStart(e: DragEvent, index: number): void {
    dragIndex = index
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(index))
    }
  }

  function onDragOver(e: DragEvent, index: number): void {
    if (dragIndex === null) return
    e.preventDefault()
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move'
    }
    const target = e.currentTarget as HTMLElement
    const rect = target.getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    dropTargetIndex = index
    dropPosition = e.clientY < midY ? 'before' : 'after'
  }

  function resetDrag(): void {
    dragIndex = null
    dropTargetIndex = null
  }

  function onDrop(e: DragEvent, targetIndex: number): void {
    e.preventDefault()
    if (dragIndex === null || !detail) {
      resetDrag()
      return
    }

    const from = dragIndex
    let insertAt = dropPosition === 'after' ? targetIndex + 1 : targetIndex
    if (from < insertAt) {
      insertAt -= 1
    }

    resetDrag()

    if (from === insertAt || insertAt < 0 || insertAt >= detail.tracks.length) {
      return
    }

    const hashes = detail.tracks.map((t) => t.hash)
    const [moved] = hashes.splice(from, 1)
    hashes.splice(insertAt, 0, moved)
    void playlists.reorderTracks(detail.id, hashes)
  }
</script>

<div class="playlists-view">
  <div class="page-header">
    <div>
      <h1 class="page-title">歌单</h1>
      <p class="page-subtitle">
        共 {playlists.list.length} 个歌单 · 支持自由创建、多歌单收藏与拖拽调整曲目顺序
      </p>
    </div>

    <button
      type="button"
      class="btn btn-primary"
      onclick={() => (createOpen = true)}
    >
      <Plus size={16} />
      <span>新建歌单</span>
    </button>
  </div>

  {#if playlists.list.length === 0 && !playlists.loading}
    <div class="glass-card empty-state">
      <ListMusic size={42} />
      <h3>还没有任何歌单</h3>
      <p>创建一个歌单来整理你的音乐，同一首歌曲可以同时加入多个歌单。</p>
      <button
        type="button"
        class="btn btn-primary"
        onclick={() => (createOpen = true)}
      >
        <Plus size={15} />
        <span>创建第一个歌单</span>
      </button>
    </div>
  {:else}
    <div class="split-layout">
      <aside class="pl-sidebar glass-card">
        <div class="pl-list-header">全部歌单 ({playlists.list.length})</div>
        <div class="pl-list">
          {#each playlists.list as item (item.id)}
            {@const active = playlists.selectedId === item.id}
            {@const thumb = coverUrl(item.cover)}
            <button
              type="button"
              class="pl-card-row"
              class:active
              onclick={() => playlists.select(item.id)}
            >
              <div class="pl-thumb">
                {#if thumb}
                  <img src={thumb} alt={item.name} />
                {:else}
                  <ListMusic size={18} />
                {/if}
              </div>
              <div class="pl-row-meta">
                <div class="pl-row-name">{item.name}</div>
                <div class="pl-row-count">{item.trackCount} 首曲目</div>
              </div>
            </button>
          {/each}
        </div>
      </aside>

      <section class="pl-detail glass-card">
        {#if !detail}
          <div class="empty-state">
            <p>{playlists.detailLoading ? '加载歌单详情中...' : '请选择左侧歌单'}</p>
          </div>
        {:else}
          {@const heroCover = coverUrl(detail.cover)}
          <div class="detail-hero">
            <div class="detail-cover">
              {#if heroCover}
                <img src={heroCover} alt={detail.name} />
              {:else}
                <ListMusic size={40} />
              {/if}
            </div>
            <div class="detail-meta">
              <h2>{detail.name}</h2>
              {#if detail.description}
                <p class="detail-desc">{detail.description}</p>
              {/if}
              <p class="detail-stats">
                {detail.trackCount} 首曲目 · 总时长 {formatTime(detailTotalDuration)}
              </p>
              <div class="detail-actions">
                <button
                  type="button"
                  class="btn btn-primary"
                  disabled={detail.tracks.length === 0}
                  onclick={() => playPlaylistFrom(0)}
                >
                  <Play size={15} fill="currentColor" />
                  <span>播放歌单</span>
                </button>
                <button
                  type="button"
                  class="btn btn-secondary"
                  disabled={detail.tracks.length === 0}
                  onclick={shufflePlaylist}
                >
                  <Shuffle size={15} />
                  <span>随机播放</span>
                </button>
                <button
                  type="button"
                  class="btn btn-secondary"
                  onclick={openPicker}
                >
                  <Plus size={15} />
                  <span>添加歌曲</span>
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  onclick={openEdit}
                  title="编辑歌单信息"
                >
                  <Pencil size={16} />
                </button>
                <button
                  type="button"
                  class="icon-btn danger"
                  onclick={confirmDeletePlaylist}
                  title="删除歌单"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>

          {#if detail.tracks.length === 0}
            <div class="empty-state">
              <Music2 size={36} />
              <h3>歌单里还没有歌曲</h3>
              <p>点击上方「添加歌曲」，或在「音乐曲库」中将任意歌曲加入此歌单。</p>
            </div>
          {:else}
            <div class="drag-tip">
              <span>按住左侧手柄上下拖拽即可自由调整歌曲顺序</span>
            </div>

            <div class="pl-tracks">
              {#each detail.tracks as track, idx (track.hash)}
                {@const isCurrent = track.hash === activeHash}
                {@const thumb = coverUrl(track.cover)}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class="pl-track-row"
                  class:active={isCurrent}
                  class:dragging={dragIndex === idx}
                  class:drop-before={dropTargetIndex === idx &&
                    dropPosition === 'before' &&
                    dragIndex !== idx}
                  class:drop-after={dropTargetIndex === idx &&
                    dropPosition === 'after' &&
                    dragIndex !== idx}
                  draggable="true"
                  ondragstart={(e) => onDragStart(e, idx)}
                  ondragover={(e) => onDragOver(e, idx)}
                  ondrop={(e) => onDrop(e, idx)}
                  ondragend={resetDrag}
                >
                  <div class="drag-handle" title="拖拽调整顺序">
                    <GripVertical size={16} />
                  </div>

                  <button
                    type="button"
                    class="row-main"
                    onclick={() => playPlaylistFrom(idx)}
                  >
                    <div class="row-index">
                      {#if isCurrent}
                        <span
                          class="eq-bars"
                          class:paused={player.state.status !== 'playing'}
                        >
                          <span></span><span></span><span></span>
                        </span>
                      {:else}
                        {idx + 1}
                      {/if}
                    </div>

                    <div class="row-cover">
                      {#if thumb}
                        <img src={thumb} alt={track.title} loading="lazy" />
                      {:else}
                        <Music2 size={16} />
                      {/if}
                    </div>

                    <div class="row-info">
                      <div class="row-title">{track.title}</div>
                      <div
                        class="row-sub"
                        title={track.album
                          ? `${track.artist || '未知艺术家'} · ${track.album}`
                          : track.artist || '未知艺术家'}
                      >
                        <span>{track.artist || '未知艺术家'}</span>
                        {#if track.album}
                          <span class="dot">·</span>
                          <span>{track.album}</span>
                        {/if}
                      </div>
                    </div>

                    <div class="row-format">
                      <span class="badge">{track.ext.toUpperCase()}</span>
                      {#if track.bitrate > 0}
                        <span class="bitrate">{track.bitrate}k</span>
                      {/if}
                    </div>

                    <div class="row-dur">{formatTime(track.duration)}</div>
                  </button>

                  <button
                    type="button"
                    class="icon-btn danger"
                    onclick={() => removeFromPlaylist(track.hash, track.title)}
                    title="从歌单移除"
                  >
                    <X size={15} />
                  </button>
                </div>
              {/each}
            </div>
          {/if}
        {/if}
      </section>
    </div>
  {/if}
</div>

{#if createOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="modal-overlay"
    onpointerdown={createOverlay.onpointerdown}
    onclick={createOverlay.onclick}
  >
    <form class="modal-box glass-panel" onsubmit={submitCreate}>
      <div class="modal-head">
        <h3>新建歌单</h3>
        <button
          type="button"
          class="icon-btn"
          onclick={() => (createOpen = false)}
        >
          <X size={18} />
        </button>
      </div>
      <div class="modal-body">
        <label class="field">
          <span>歌单名称 *</span>
          <input
            class="field-input"
            maxlength="100"
            placeholder="例如：深夜听歌、最爱无损..."
            bind:value={createName}
            required
          />
        </label>
        <label class="field">
          <span>简介（可选）</span>
          <textarea
            class="field-textarea"
            rows="3"
            maxlength="500"
            placeholder="记录一下这个歌单的主题..."
            bind:value={createDesc}
          ></textarea>
        </label>
      </div>
      <div class="modal-foot">
        <button
          type="button"
          class="btn btn-secondary"
          onclick={() => (createOpen = false)}
        >
          取消
        </button>
        <button
          type="submit"
          class="btn btn-primary"
          disabled={creating || !createName.trim()}
        >
          {creating ? '创建中...' : '创建'}
        </button>
      </div>
    </form>
  </div>
{/if}

{#if editOpen && detail}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="modal-overlay"
    onpointerdown={editOverlay.onpointerdown}
    onclick={editOverlay.onclick}
  >
    <form class="modal-box glass-panel" onsubmit={submitEdit}>
      <div class="modal-head">
        <h3>编辑歌单信息</h3>
        <button
          type="button"
          class="icon-btn"
          onclick={() => (editOpen = false)}
        >
          <X size={18} />
        </button>
      </div>
      <div class="modal-body">
        <label class="field">
          <span>歌单名称 *</span>
          <input
            class="field-input"
            maxlength="100"
            bind:value={editName}
            required
          />
        </label>
        <label class="field">
          <span>简介</span>
          <textarea
            class="field-textarea"
            rows="3"
            maxlength="500"
            placeholder="留空则清除简介"
            bind:value={editDesc}
          ></textarea>
        </label>
      </div>
      <div class="modal-foot">
        <button
          type="button"
          class="btn btn-secondary"
          onclick={() => (editOpen = false)}
        >
          取消
        </button>
        <button
          type="submit"
          class="btn btn-primary"
          disabled={savingEdit || !editName.trim()}
        >
          {savingEdit ? '保存中...' : '保存'}
        </button>
      </div>
    </form>
  </div>
{/if}

{#if pickerOpen && detail}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="modal-overlay"
    onpointerdown={pickerOverlay.onpointerdown}
    onclick={pickerOverlay.onclick}
  >
    <div class="modal-box picker-modal glass-panel">
      <div class="modal-head">
        <h3>向「{detail.name}」添加歌曲</h3>
        <button
          type="button"
          class="icon-btn"
          onclick={() => (pickerOpen = false)}
        >
          <X size={18} />
        </button>
      </div>

      <div class="picker-search">
        <Search size={15} />
        <input
          type="search"
          placeholder="搜索曲库歌曲..."
          bind:value={pickerQuery}
        />
      </div>

      <div class="picker-list">
        {#if availableToPick.length === 0}
          <div class="empty-state">
            <p>没有可添加的歌曲（曲库歌曲均已在此歌单中或无匹配结果）。</p>
          </div>
        {:else}
          {#each availableToPick as t (t.hash)}
            {@const checked = pickerSelected.has(t.hash)}
            <button
              type="button"
              class="picker-row"
              class:checked
              onclick={() => togglePickerHash(t.hash)}
            >
              <span class="check-box" class:checked>
                {#if checked}
                  <Check size={13} strokeWidth={2.5} />
                {/if}
              </span>
              <div class="picker-meta">
                <div class="picker-title">{t.title}</div>
                <div class="picker-sub">
                  {t.artist || '未知艺术家'}{t.album ? ` · ${t.album}` : ''}
                </div>
              </div>
              <span class="picker-dur">{formatTime(t.duration)}</span>
            </button>
          {/each}
        {/if}
      </div>

      <div class="modal-foot">
        <span class="selected-count">已选择 {pickerSelected.size} 首</span>
        <div class="foot-btns">
          <button
            type="button"
            class="btn btn-secondary"
            onclick={() => (pickerOpen = false)}
          >
            取消
          </button>
          <button
            type="button"
            class="btn btn-primary"
            disabled={addingTracks || pickerSelected.size === 0}
            onclick={confirmAddSelected}
          >
            {addingTracks ? '添加中...' : '确认添加'}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .playlists-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .split-layout {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(280px, 320px) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 18px;
    align-items: stretch;
  }

  .pl-sidebar {
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .pl-list-header {
    padding: 4px 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .pl-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-right: 2px;
  }

  .pl-card-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 12px;
    text-align: left;
    transition: background 0.15s ease;
  }

  .pl-card-row:hover {
    background: rgba(15, 23, 42, 0.04);
  }

  .pl-card-row.active {
    background: var(--accent-soft);
  }

  .pl-thumb {
    width: 42px;
    height: 42px;
    border-radius: 10px;
    overflow: hidden;
    flex-shrink: 0;
    background: rgba(79, 70, 229, 0.1);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .pl-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .pl-row-meta {
    min-width: 0;
    flex: 1;
  }

  .pl-row-name {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pl-card-row.active .pl-row-name {
    color: var(--accent);
  }

  .pl-row-count {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .pl-detail {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .detail-hero {
    display: flex;
    align-items: center;
    gap: 20px;
    flex-wrap: wrap;
    padding-bottom: 18px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .detail-cover {
    width: 108px;
    height: 108px;
    border-radius: 18px;
    overflow: hidden;
    flex-shrink: 0;
    background: linear-gradient(135deg, rgba(79, 70, 229, 0.14), rgba(124, 58, 237, 0.15));
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: var(--shadow-sm);
  }

  .detail-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .detail-meta {
    flex: 1;
    min-width: 220px;
  }

  .detail-meta h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 700;
  }

  .detail-desc {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .detail-stats {
    margin: 6px 0 12px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .detail-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .drag-tip {
    font-size: 12px;
    color: var(--text-muted);
    padding: 0 6px;
    flex-shrink: 0;
  }

  .pl-tracks {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-right: 4px;
  }

  .pl-track-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: 12px;
    transition:
      background 0.14s ease,
      opacity 0.14s ease;
  }

  .pl-track-row:hover {
    background: rgba(15, 23, 42, 0.04);
  }

  .pl-track-row.active {
    background: var(--accent-soft);
  }

  .pl-track-row.dragging {
    opacity: 0.42;
  }

  .pl-track-row.drop-before::before,
  .pl-track-row.drop-after::after {
    content: '';
    position: absolute;
    left: 10px;
    right: 10px;
    height: 2px;
    border-radius: 999px;
    background: var(--accent);
    box-shadow: 0 0 8px rgba(79, 70, 229, 0.45);
  }

  .pl-track-row.drop-before::before {
    top: -1px;
  }

  .pl-track-row.drop-after::after {
    bottom: -1px;
  }

  .drag-handle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 32px;
    color: var(--text-muted);
    cursor: grab;
    flex-shrink: 0;
    border-radius: 6px;
  }

  .drag-handle:hover {
    color: var(--text-primary);
    background: rgba(15, 23, 42, 0.05);
  }

  .drag-handle:active {
    cursor: grabbing;
  }

  .row-main {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: 28px 40px minmax(0, 1fr) auto 54px;
    align-items: center;
    gap: 12px;
    text-align: left;
    padding: 5px 2px;
  }

  .row-index {
    display: flex;
    justify-content: center;
    font-size: 13px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .row-cover {
    width: 40px;
    height: 40px;
    border-radius: 9px;
    overflow: hidden;
    background: rgba(79, 70, 229, 0.09);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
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
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pl-track-row.active .row-title {
    color: var(--accent);
  }

  .row-sub {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 2px;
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

  .row-dur {
    text-align: right;
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .icon-btn.danger:hover:not(:disabled) {
    background: var(--danger-soft);
    color: var(--danger);
  }

  .modal-overlay {
    position: fixed;
    inset: 0;
    background: var(--overlay-bg);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 65;
  }

  .modal-box {
    width: min(460px, 100%);
    max-height: calc(100vh - 36px);
    border-radius: var(--radius-lg);
    background: var(--surface-modal);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .picker-modal {
    width: min(560px, 100%);
  }

  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .modal-head h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }

  .modal-body {
    padding: 18px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .modal-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    padding: 14px 20px;
    border-top: 1px solid var(--border-subtle);
  }

  .picker-modal .modal-foot {
    justify-content: space-between;
  }

  .foot-btns {
    display: flex;
    gap: 8px;
  }

  .selected-count {
    font-size: 13px;
    color: var(--text-muted);
  }

  .picker-search {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 12px 20px 6px;
    padding: 0 12px;
    height: 38px;
    border-radius: 10px;
    background: var(--surface-input);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .picker-search input {
    border: none;
    outline: none;
    background: transparent;
    width: 100%;
    font-size: 14px;
    color: var(--text-primary);
  }

  .picker-list {
    padding: 8px 14px 12px;
    overflow-y: auto;
    max-height: 360px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .picker-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 10px;
    text-align: left;
  }

  .picker-row:hover {
    background: rgba(15, 23, 42, 0.04);
  }

  .picker-row.checked {
    background: var(--accent-soft);
  }

  .check-box {
    width: 20px;
    height: 20px;
    border-radius: 6px;
    border: 1.5px solid var(--border-strong);
    background: var(--surface-input);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-contrast);
    flex-shrink: 0;
  }

  .check-box.checked {
    background: var(--accent);
    border-color: var(--accent);
  }

  .picker-meta {
    flex: 1;
    min-width: 0;
  }

  .picker-title {
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .picker-sub {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .picker-dur {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 980px) {
    .playlists-view {
      height: auto;
    }

    .split-layout {
      grid-template-columns: 1fr;
      grid-template-rows: auto auto;
    }

    .pl-sidebar,
    .pl-detail {
      height: auto;
      overflow: visible;
    }

    .pl-list {
      max-height: 260px;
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
