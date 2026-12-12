<script lang="ts">
  import { Disc3, Music2, X } from 'lucide-svelte'
  import { coverUrl } from '../lib/api'
  import { formatTime, playModeLabel } from '../lib/format'
  import { library } from '../lib/stores/library.svelte'
  import { player } from '../lib/stores/player.svelte'

  let items = $derived.by(() => {
    const source = player.state.source
    return player.state.playlist.map((entry, index) => {
      if (source === 'cd' || typeof entry === 'number') {
        const trackNum = Number(entry)
        const cdTrack = player.cdStatus.tracks.find((t) => t.track === trackNum)
        return {
          index,
          title: cdTrack?.title || `Track ${trackNum}`,
          subtitle: cdTrack?.artist || player.cdStatus.artist || 'CD 音频',
          duration: cdTrack?.duration ?? 0,
          cover: coverUrl(cdTrack?.cover ?? player.cdStatus.cover),
          isCd: true,
        }
      }
      const info = library.byHash.get(String(entry))
      return {
        index,
        title: info?.title || String(entry).slice(0, 12),
        subtitle: info?.artist || info?.album || '本地曲库',
        duration: info?.duration ?? 0,
        cover: coverUrl(info?.cover),
        isCd: false,
      }
    })
  })
</script>

{#if player.queueOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="drawer-backdrop" onclick={() => (player.queueOpen = false)}></div>

  <aside class="queue-drawer glass-panel" aria-label="播放队列">
    <div class="drawer-header">
      <div>
        <h3>播放队列</h3>
        <p class="drawer-sub">
          {items.length} 首曲目 · {playModeLabel(player.state.mode)}
        </p>
      </div>
      <button
        type="button"
        class="icon-btn"
        onclick={() => (player.queueOpen = false)}
        title="关闭队列"
      >
        <X size={18} />
      </button>
    </div>

    <div class="drawer-list">
      {#if items.length === 0}
        <div class="empty-state">
          <Music2 size={32} />
          <h3>队列为空</h3>
          <p>在曲库或 CD 页面点击任意歌曲即可创建播放队列。</p>
        </div>
      {:else}
        {#each items as item (item.index)}
          {@const active = item.index === player.state.currentIndex}
          <button
            type="button"
            class="queue-row"
            class:active
            onclick={() => player.jump(item.index)}
          >
            <div class="q-cover">
              {#if item.cover}
                <img src={item.cover} alt={item.title} />
              {:else if item.isCd}
                <Disc3 size={16} />
              {:else}
                <Music2 size={16} />
              {/if}
            </div>
            <div class="q-meta">
              <div class="q-title">{item.title}</div>
              <div class="q-sub">{item.subtitle}</div>
            </div>
            <div class="q-right">
              {#if active}
                <span class="eq-bars" class:paused={player.state.status !== 'playing'}>
                  <span></span><span></span><span></span>
                </span>
              {:else if item.duration > 0}
                <span class="q-time">{formatTime(item.duration)}</span>
              {/if}
            </div>
          </button>
        {/each}
      {/if}
    </div>
  </aside>
{/if}

<style>
  .drawer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.16);
    z-index: 40;
  }

  .queue-drawer {
    position: fixed;
    top: 14px;
    right: 14px;
    bottom: 14px;
    width: min(380px, calc(100vw - 28px));
    border-radius: var(--radius-lg);
    display: flex;
    flex-direction: column;
    z-index: 45;
    overflow: hidden;
    background: var(--glass-bg-strong);
  }

  .drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 18px 14px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .drawer-header h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }

  .drawer-sub {
    margin: 3px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  .drawer-list {
    flex: 1;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .queue-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 12px;
    text-align: left;
    transition: background 0.15s ease;
  }

  .queue-row:hover {
    background: rgba(15, 23, 42, 0.05);
  }

  .queue-row.active {
    background: var(--accent-soft);
  }

  .q-cover {
    width: 38px;
    height: 38px;
    border-radius: 8px;
    overflow: hidden;
    flex-shrink: 0;
    background: rgba(79, 70, 229, 0.1);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .q-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .q-meta {
    flex: 1;
    min-width: 0;
  }

  .q-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .queue-row.active .q-title {
    color: var(--accent);
  }

  .q-sub {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .q-time {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
