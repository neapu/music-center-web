<script lang="ts">
  import {
    ArrowUpFromLine,
    Disc3,
    Pencil,
    Play,
    RefreshCw,
    Search,
    Shuffle,
    Usb,
  } from 'lucide-svelte'
  import { onMount } from 'svelte'
  import CdMetadataModal from '../components/CdMetadataModal.svelte'
  import { coverUrl } from '../lib/api'
  import { formatTime } from '../lib/format'
  import { player } from '../lib/stores/player.svelte'

  let selectedDevice = $state<string | undefined>(undefined)
  let metadataModalOpen = $state(false)

  onMount(() => {
    void player.refreshCd(undefined, false)
  })

  let cd = $derived(player.cdStatus)
  let discCover = $derived(coverUrl(cd.cover))
  let activeCdTrackNum = $derived.by(() => {
    const current = player.state.currentTrack
    if (!current || current.source !== 'cd') return null
    if (cd.discId && current.discId && current.discId !== cd.discId) return null
    return current.track
  })
  let totalDuration = $derived.by(() =>
    cd.tracks.reduce((sum, t) => sum + (t.duration || 0), 0),
  )
  let activeDriveInfo = $derived.by(
    () =>
      cd.drives.find((d) => d.device === cd.activeDevice) ??
      cd.drives[0] ??
      null,
  )

  function onDeviceChange(device: string): void {
    selectedDevice = device
    void player.refreshCd(device, false)
  }

  function playDiscFrom(index = 0): void {
    const tracks = cd.tracks.map((t) => t.track)
    if (tracks.length === 0) return
    void player.playCd({
      tracks,
      index,
      device: cd.activeDevice ?? selectedDevice,
    })
  }

  async function shuffleDisc(): Promise<void> {
    const tracks = cd.tracks.map((t) => t.track)
    if (tracks.length === 0) return
    await player.setMode('shuffle')
    const idx = Math.floor(Math.random() * tracks.length)
    await player.playCd({
      tracks,
      index: idx,
      device: cd.activeDevice ?? selectedDevice,
    })
  }
</script>

<div class="cd-view">
  <div class="page-header">
    <div>
      <h1 class="page-title">CD 光驱</h1>
      <p class="page-subtitle">实时监听 USB 光驱热插拔、自动识别音频 CD 与在线元数据</p>
    </div>

    <div class="header-actions">
      {#if cd.hasAudio}
        <button
          type="button"
          class="btn btn-primary"
          onclick={() => (metadataModalOpen = true)}
        >
          <Search size={15} />
          <span>搜索 / 编辑元数据</span>
        </button>
      {/if}

      <button
        type="button"
        class="btn btn-secondary"
        disabled={player.cdLoading}
        onclick={() => player.refreshCd(cd.activeDevice ?? selectedDevice, true)}
      >
        <RefreshCw size={15} class={player.cdLoading ? 'spin' : ''} />
        <span>重新探测光盘</span>
      </button>

      {#if cd.connected}
        <button
          type="button"
          class="btn btn-danger"
          disabled={player.cdLoading}
          onclick={() => player.eject(cd.activeDevice ?? selectedDevice)}
        >
          <ArrowUpFromLine size={15} />
          <span>弹出光盘</span>
        </button>
      {/if}
    </div>
  </div>

  <div class="cd-columns">
    <aside class="cd-left glass-card">
      <div class="disc-art" class:ready={cd.hasAudio} class:has-cover={Boolean(discCover)}>
        {#if discCover}
          <img src={discCover} alt={cd.album || 'CD 封面'} />
        {:else if !cd.connected}
          <Usb size={52} strokeWidth={1.5} />
        {:else}
          <Disc3 size={64} strokeWidth={1.5} />
        {/if}
      </div>

      <div class="status-badges">
        {#if !cd.connected}
          <span class="badge">未检测到光驱</span>
        {:else if !cd.hasDisc}
          <span class="badge badge-warning">未放入光盘</span>
        {:else if !cd.hasAudio}
          <span class="badge badge-warning">非音频光盘</span>
        {:else}
          <span class="badge badge-success">音频 CD 就绪</span>
        {/if}

        {#if cd.hasAudio && cd.metadataSource}
          <span class="badge badge-accent">{cd.metadataSource}</span>
        {/if}
      </div>

      <div class="disc-title-block">
        {#if cd.hasAudio}
          <h2>{cd.album || '未知专辑'}</h2>
          <p class="disc-artist">{cd.artist || '未知艺术家'}</p>
        {:else if !cd.connected}
          <h2>等待 USB 光驱接入</h2>
          <p class="disc-artist">插入光驱后将自动识别并推送状态</p>
        {:else if !cd.hasDisc}
          <h2>光驱已就绪</h2>
          <p class="disc-artist">放入音频 CD 后将自动读取音轨与元数据</p>
        {:else}
          <h2>无法播放此光盘</h2>
          <p class="disc-artist">当前光盘不包含标准 Audio CD 音轨</p>
        {/if}
      </div>

      {#if cd.hasAudio}
        <div class="disc-actions">
          <button
            type="button"
            class="btn btn-primary"
            onclick={() => playDiscFrom(0)}
          >
            <Play size={15} fill="currentColor" />
            <span>播放整盘</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            onclick={shuffleDisc}
          >
            <Shuffle size={15} />
            <span>随机播放</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            onclick={() => (metadataModalOpen = true)}
          >
            <Pencil size={15} />
            <span>匹配 / 编辑信息</span>
          </button>
        </div>
      {/if}

      {#if cd.drives.length > 1}
        <div class="drive-picker">
          <label for="cd-drive-select">当前光驱</label>
          <select
            id="cd-drive-select"
            class="field-select"
            value={cd.activeDevice ?? ''}
            onchange={(e) =>
              onDeviceChange((e.currentTarget as HTMLSelectElement).value)}
          >
            {#each cd.drives as drive (drive.device)}
              <option value={drive.device}>
                {drive.vendor || ''} {drive.model || drive.device} ({drive.device})
              </option>
            {/each}
          </select>
        </div>
      {/if}

      <dl class="drive-details">
        <div class="detail-row">
          <dt>光驱设备</dt>
          <dd>{cd.activeDevice || '—'}</dd>
        </div>
        <div class="detail-row">
          <dt>设备型号</dt>
          <dd>
            {activeDriveInfo
              ? `${activeDriveInfo.vendor ?? ''} ${activeDriveInfo.model ?? ''}`.trim() ||
                '标准光驱'
              : '—'}
          </dd>
        </div>
        <div class="detail-row">
          <dt>音轨数量</dt>
          <dd>{cd.hasAudio ? `${cd.tracks.length} 首` : '0 首'}</dd>
        </div>
        <div class="detail-row">
          <dt>总时长</dt>
          <dd>{cd.hasAudio ? formatTime(totalDuration) : '—'}</dd>
        </div>
        {#if cd.discId}
          <div class="detail-row">
            <dt>DiscID</dt>
            <dd class="mono" title={cd.discId}>{cd.discId}</dd>
          </div>
        {/if}
      </dl>
    </aside>

    <section class="cd-right glass-card">
      <div class="tracks-header">
        <span>音轨列表 ({cd.tracks.length})</span>
        {#if cd.hasAudio}
          <span class="tracks-hint">点击任意音轨立即从该音轨起播</span>
        {/if}
      </div>

      {#if !cd.connected}
        <div class="empty-state tracks-empty">
          <Usb size={40} />
          <h3>未检测到 USB 光驱</h3>
          <p>插入 USB CD/DVD 光驱后，服务端会通过 udev 热插拔事件实时推送状态到本页面。</p>
        </div>
      {:else if !cd.hasDisc}
        <div class="empty-state tracks-empty">
          <Disc3 size={42} />
          <h3>光驱已连接，尚未放入光盘</h3>
          <p>请放入一张音频 CD，服务端会自动解析音轨并匹配在线专辑信息。</p>
        </div>
      {:else if !cd.hasAudio}
        <div class="empty-state tracks-empty">
          <Disc3 size={42} />
          <h3>当前光盘不包含音频音轨</h3>
          <p>已检测到光盘，但不是标准 Audio CD（CDDA）。请更换音频光盘后重试。</p>
        </div>
      {:else}
        <div class="cd-tracks">
          {#each cd.tracks as track, idx (track.track)}
            {@const active = activeCdTrackNum === track.track}
            <button
              type="button"
              class="cd-track-row"
              class:active
              onclick={() => playDiscFrom(idx)}
            >
              <div class="cd-num">
                {#if active}
                  <span
                    class="eq-bars"
                    class:paused={player.state.status !== 'playing'}
                  >
                    <span></span><span></span><span></span>
                  </span>
                {:else}
                  {String(track.track).padStart(2, '0')}
                {/if}
              </div>
              <div class="cd-meta">
                <div class="cd-title">{track.title || `Track ${track.track}`}</div>
                <div class="cd-sub">
                  {track.artist || cd.artist || '未知艺术家'}
                </div>
              </div>
              <div class="cd-dur">{formatTime(track.duration)}</div>
            </button>
          {/each}
        </div>
      {/if}
    </section>
  </div>
</div>

{#if metadataModalOpen && cd.hasAudio}
  <CdMetadataModal {cd} onClose={() => (metadataModalOpen = false)} />
{/if}

<style>
  .cd-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .cd-columns {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(320px, 400px) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 18px;
  }

  .cd-left {
    height: 100%;
    min-height: 0;
    overflow-y: auto;
    padding: 26px 22px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
  }

  .disc-art {
    width: 156px;
    height: 156px;
    border-radius: 28px;
    overflow: hidden;
    background: linear-gradient(135deg, rgba(148, 163, 184, 0.16), rgba(203, 213, 225, 0.24));
    color: var(--text-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border: 1px solid rgba(255, 255, 255, 0.85);
    box-shadow: var(--shadow-sm);
  }

  .disc-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .disc-art.ready {
    background: linear-gradient(135deg, rgba(79, 70, 229, 0.16), rgba(14, 165, 233, 0.18));
    color: var(--accent);
    box-shadow: 0 16px 34px rgba(79, 70, 229, 0.16);
  }

  .status-badges {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .disc-title-block {
    text-align: center;
    width: 100%;
  }

  .disc-title-block h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    word-break: break-word;
  }

  .disc-artist {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .disc-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
    width: 100%;
  }

  .drive-picker {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .drive-details {
    width: 100%;
    margin: auto 0 0;
    padding: 14px 16px;
    border-radius: 14px;
    background: var(--surface-subtle);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .detail-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
  }

  .detail-row dt {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .detail-row dd {
    margin: 0;
    color: var(--text-primary);
    font-weight: 500;
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .detail-row dd.mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
  }

  .cd-right {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 16px;
    gap: 10px;
  }

  .tracks-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--border-subtle);
    font-size: 14px;
    font-weight: 600;
    flex-shrink: 0;
  }

  .tracks-hint {
    font-size: 12px;
    font-weight: 400;
    color: var(--text-muted);
  }

  .tracks-empty {
    margin: auto;
  }

  .cd-tracks {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-right: 4px;
  }

  .cd-track-row {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr) 64px;
    align-items: center;
    gap: 12px;
    padding: 11px 12px;
    border-radius: 12px;
    text-align: left;
    transition: background 0.15s ease;
  }

  .cd-track-row:hover {
    background: rgba(15, 23, 42, 0.04);
  }

  .cd-track-row.active {
    background: var(--accent-soft);
  }

  .cd-num {
    display: flex;
    justify-content: center;
    font-size: 13px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .cd-meta {
    min-width: 0;
  }

  .cd-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cd-track-row.active .cd-title {
    color: var(--accent);
  }

  .cd-sub {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cd-dur {
    text-align: right;
    font-size: 13px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 980px) {
    .cd-view {
      height: auto;
    }

    .cd-columns {
      grid-template-columns: 1fr;
      grid-template-rows: auto auto;
    }

    .cd-left,
    .cd-right {
      height: auto;
      overflow: visible;
    }

    .cd-tracks {
      overflow: visible;
      padding-right: 0;
    }
  }
</style>
