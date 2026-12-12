<script lang="ts">
  import { Check, ListMusic, Plus, X } from 'lucide-svelte'
  import { coverUrl } from '../lib/api'
  import { createOverlayDismiss } from '../lib/modal'
  import { playlists } from '../lib/stores/playlist.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import type { MusicInfo } from '../lib/types'

  interface Props {
    track?: MusicInfo
    tracks?: MusicInfo[]
    onClose: () => void
  }

  let { track, tracks, onClose }: Props = $props()

  let newName = $state('')
  let creating = $state(false)
  let busyId = $state<string | null>(null)
  const overlayDismiss = createOverlayDismiss(() => onClose())

  let targetTracks = $derived.by(() => {
    if (tracks && tracks.length > 0) return tracks
    return track ? [track] : []
  })
  let targetHashes = $derived(targetTracks.map((t) => t.hash))
  let isBatch = $derived(targetTracks.length > 1 || (tracks !== undefined && tracks.length > 0))

  function isAllIncluded(trackHashes: string[]): boolean {
    if (targetHashes.length === 0) return false
    return targetHashes.every((h) => trackHashes.includes(h))
  }

  async function onSelectPlaylist(playlistId: string, name: string): Promise<void> {
    if (targetHashes.length === 0) return
    busyId = playlistId
    try {
      if (!isBatch && targetHashes.length === 1) {
        const added = await playlists.toggleTrackInPlaylist(
          playlistId,
          targetHashes[0],
        )
        toast.success(
          added ? `已添加到歌单「${name}」` : `已从歌单「${name}」移除`,
        )
      } else {
        await playlists.addTracks(playlistId, targetHashes)
        toast.success(`已将 ${targetHashes.length} 首歌曲添加到歌单「${name}」`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败')
    } finally {
      busyId = null
    }
  }

  async function onQuickCreate(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed || targetHashes.length === 0) return
    creating = true
    try {
      const created = await playlists.create({ name: trimmed })
      await playlists.addTracks(created.id, targetHashes)
      newName = ''
      toast.success(
        isBatch
          ? `已创建歌单「${created.name}」并加入 ${targetHashes.length} 首歌曲`
          : `已创建歌单「${created.name}」并加入当前歌曲`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建歌单失败')
    } finally {
      creating = false
    }
  }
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
        <h3>添加到歌单</h3>
        <p class="track-caption">
          {#if isBatch}
            已选 {targetTracks.length} 首歌曲（点击歌单即可批量加入，支持加入多个歌单）
          {:else if targetTracks[0]}
            {targetTracks[0].title}{targetTracks[0].artist
              ? ` · ${targetTracks[0].artist}`
              : ''}（可同时勾选多个歌单）
          {/if}
        </p>
      </div>
      <button type="button" class="icon-btn" onclick={onClose} aria-label="关闭">
        <X size={18} />
      </button>
    </div>

    <form class="quick-create" onsubmit={onQuickCreate}>
      <input
        class="field-input"
        placeholder="输入新歌单名称，直接创建并加入..."
        maxlength="100"
        bind:value={newName}
        disabled={creating}
      />
      <button
        type="submit"
        class="btn btn-primary"
        disabled={creating || !newName.trim()}
      >
        <Plus size={15} />
        <span>{creating ? '创建中...' : '新建'}</span>
      </button>
    </form>

    <div class="playlist-options">
      {#if playlists.list.length === 0}
        <div class="empty-tip">
          <ListMusic size={28} />
          <p>还没有歌单，在上方输入名称即可创建一个。</p>
        </div>
      {:else}
        {#each playlists.list as item (item.id)}
          {@const included = isAllIncluded(item.trackHashes)}
          {@const thumb = coverUrl(item.cover)}
          <button
            type="button"
            class="pl-option"
            class:included
            disabled={busyId === item.id}
            onclick={() => onSelectPlaylist(item.id, item.name)}
          >
            <div class="pl-thumb">
              {#if thumb}
                <img src={thumb} alt={item.name} />
              {:else}
                <ListMusic size={17} />
              {/if}
            </div>
            <div class="pl-meta">
              <div class="pl-name">{item.name}</div>
              <div class="pl-count">{item.trackCount} 首曲目</div>
            </div>
            <span class="check-box" class:checked={included}>
              {#if included}
                <Check size={14} strokeWidth={2.5} />
              {/if}
            </span>
          </button>
        {/each}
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
    z-index: 65;
  }

  .modal-card {
    width: min(460px, 100%);
    max-height: min(620px, calc(100vh - 36px));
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
    padding: 18px 20px 14px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .modal-header h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
  }

  .track-caption {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  .quick-create {
    display: flex;
    gap: 8px;
    padding: 14px 20px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .playlist-options {
    padding: 10px 14px 16px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .empty-tip {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 32px 16px;
    color: var(--text-muted);
    text-align: center;
    font-size: 13px;
  }

  .empty-tip p {
    margin: 0;
  }

  .pl-option {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 10px;
    border-radius: 12px;
    text-align: left;
    transition: background 0.15s ease;
  }

  .pl-option:hover:not(:disabled) {
    background: rgba(15, 23, 42, 0.04);
  }

  .pl-option.included {
    background: var(--accent-soft);
  }

  .pl-thumb {
    width: 40px;
    height: 40px;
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

  .pl-meta {
    flex: 1;
    min-width: 0;
  }

  .pl-name {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pl-count {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .check-box {
    width: 22px;
    height: 22px;
    border-radius: 7px;
    border: 1.5px solid var(--border-strong);
    background: var(--surface-input);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-contrast);
    flex-shrink: 0;
    transition:
      background 0.15s ease,
      border-color 0.15s ease;
  }

  .check-box.checked {
    background: var(--accent);
    border-color: var(--accent);
  }
</style>
