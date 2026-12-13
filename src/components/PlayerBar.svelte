<script lang="ts">
  import {
    Disc3,
    ListMusic,
    Music2,
    Pause,
    Play,
    Repeat,
    Repeat1,
    Shuffle,
    SkipBack,
    SkipForward,
    Square,
    Volume2,
    VolumeX,
  } from 'lucide-svelte'
  import { coverUrl } from '../lib/api'
  import { PLAY_MODES, formatTime, playModeLabel } from '../lib/format'
  import { player } from '../lib/stores/player.svelte'
  import { router } from '../lib/stores/router.svelte'

  let seeking = $state(false)
  let seekDraft = $state(0)

  let displayPos = $derived(seeking ? seekDraft : player.state.position)
  let duration = $derived(
    player.state.duration || player.state.currentTrack?.duration || 0,
  )
  let progressPercent = $derived(
    duration > 0
      ? Math.min(100, Math.max(0, (displayPos / duration) * 100))
      : 0,
  )
  let displayVolume = $derived(
    player.state.muted ? 0 : Math.round(player.state.volume),
  )
  let currentCover = $derived(coverUrl(player.currentCoverFile))
  let hasTrack = $derived(player.state.currentTrack !== null)
  let isPlaying = $derived(player.state.status === 'playing')

  let trackTitle = $derived.by(() => {
    const t = player.state.currentTrack
    if (!t) return '未在播放'
    return t.title || (t.source === 'cd' ? `Track ${t.track}` : '未知曲目')
  })

  let trackSubtitle = $derived.by(() => {
    const t = player.state.currentTrack
    if (!t) return '从曲库或 CD 光驱选择曲目开始播放'
    const parts: string[] = []
    if (t.artist) parts.push(t.artist)
    if (t.album) parts.push(t.album)
    if (parts.length === 0 && t.source === 'cd') {
      parts.push(`CD 音轨 #${t.track}`)
    }
    return parts.join(' · ') || '未知艺术家'
  })

  function cycleMode(): void {
    const idx = PLAY_MODES.findIndex((m) => m.value === player.state.mode)
    const next = PLAY_MODES[(idx + 1) % PLAY_MODES.length]
    void player.setMode(next.value)
  }

  function onSeekInput(e: Event): void {
    seeking = true
    seekDraft = Number((e.currentTarget as HTMLInputElement).value)
  }

  function onSeekCommit(e: Event): void {
    const val = Number((e.currentTarget as HTMLInputElement).value)
    seeking = false
    void player.seek(val)
  }

  function onVolumeInput(e: Event): void {
    const val = Number((e.currentTarget as HTMLInputElement).value)
    void player.setVolume(val)
  }
</script>

<footer class="player-bar glass-panel">
  <button
    type="button"
    class="track-preview"
    onclick={() => router.navigate('now-playing')}
    title="打开正在播放页面"
  >
    <div class="cover-box">
      {#if currentCover}
        <img src={currentCover} alt={trackTitle} />
      {:else if player.state.currentTrack?.source === 'cd'}
        <Disc3 size={22} />
      {:else}
        <Music2 size={20} />
      {/if}
    </div>
    <div class="track-meta">
      <div class="track-name">{trackTitle}</div>
      <div class="track-sub">{trackSubtitle}</div>
    </div>
  </button>

  <div class="center-controls">
    <div class="transport-row">
      <button
        type="button"
        class="icon-btn"
        class:active={player.state.mode !== 'sequence'}
        onclick={cycleMode}
        title={`播放模式：${playModeLabel(player.state.mode)}（点击切换）`}
      >
        {#if player.state.mode === 'shuffle'}
          <Shuffle size={16} />
        {:else if player.state.mode === 'single_loop'}
          <Repeat1 size={17} />
        {:else}
          <Repeat size={16} />
        {/if}
      </button>

      <button
        type="button"
        class="icon-btn"
        onclick={() => player.prev()}
        disabled={!hasTrack}
        title="上一首"
      >
        <SkipBack size={18} />
      </button>

      <button
        type="button"
        class="play-btn"
        onclick={() => player.toggle()}
        disabled={!hasTrack}
        title={isPlaying ? '暂停 (Space)' : '播放 (Space)'}
      >
        {#if isPlaying}
          <Pause size={18} fill="currentColor" />
        {:else}
          <Play size={18} fill="currentColor" />
        {/if}
      </button>

      <button
        type="button"
        class="icon-btn"
        onclick={() => player.next()}
        disabled={!hasTrack}
        title="下一首"
      >
        <SkipForward size={18} />
      </button>

      <button
        type="button"
        class="icon-btn"
        onclick={() => player.stop()}
        disabled={!hasTrack}
        title="停止"
      >
        <Square size={15} />
      </button>
    </div>

    <div class="progress-row">
      <span class="time-text">{formatTime(displayPos)}</span>
      <input
        type="range"
        class="slider"
        style:--slider-progress="{progressPercent}%"
        min={0}
        max={Math.max(duration, 1)}
        step={0.5}
        value={Math.min(displayPos, Math.max(duration, 1))}
        disabled={!hasTrack || duration <= 0}
        oninput={onSeekInput}
        onchange={onSeekCommit}
        aria-label="播放进度"
      />
      <span class="time-text">{formatTime(duration)}</span>
    </div>
  </div>

  <div class="right-controls">
    <div class="volume-group">
      <button
        type="button"
        class="icon-btn"
        onclick={() => player.setMute(!player.state.muted)}
        title={player.state.muted ? '取消静音 (M)' : '静音 (M)'}
      >
        {#if player.state.muted || player.state.volume === 0}
          <VolumeX size={18} />
        {:else}
          <Volume2 size={18} />
        {/if}
      </button>
      <input
        type="range"
        class="slider volume-slider"
        style:--slider-progress="{displayVolume}%"
        min={0}
        max={100}
        step={1}
        value={displayVolume}
        oninput={onVolumeInput}
        aria-label="音量"
      />
      <span class="volume-text">{displayVolume}%</span>
    </div>

    <button
      type="button"
      class="icon-btn"
      class:active={player.queueOpen}
      onclick={() => (player.queueOpen = !player.queueOpen)}
      title="播放队列"
    >
      <ListMusic size={18} />
    </button>
  </div>
</footer>

<style>
  .player-bar {
    height: var(--playerbar-height);
    margin: 0 14px 14px 14px;
    padding: 10px 18px;
    border-radius: var(--radius-lg);
    display: grid;
    grid-template-columns: minmax(200px, 1fr) minmax(280px, 1.5fr) minmax(200px, 0.9fr);
    align-items: center;
    gap: 16px;
    z-index: 15;
    flex-shrink: 0;
  }

  .track-preview {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    text-align: left;
    padding: 4px 6px;
    border-radius: 12px;
    transition: background 0.16s ease;
  }

  .track-preview:hover {
    background: var(--surface-hover);
  }

  .cover-box {
    width: 50px;
    height: 50px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: linear-gradient(135deg, rgba(79, 70, 229, 0.12), rgba(124, 58, 237, 0.14));
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: var(--shadow-sm);
  }

  .cover-box img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .track-meta {
    min-width: 0;
  }

  .track-name {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .track-sub {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 2px;
  }

  .center-controls {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }

  .transport-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .play-btn {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--accent-contrast);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 6px 16px var(--accent-shadow);
    transition:
      background 0.16s ease,
      transform 0.12s ease;
  }

  .play-btn:hover:not(:disabled) {
    background: var(--accent-hover);
    transform: scale(1.05);
  }

  .progress-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .time-text {
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
    min-width: 34px;
    text-align: center;
  }

  .right-controls {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }

  .volume-group {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .volume-slider {
    width: 86px;
  }

  .volume-text {
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
    min-width: 34px;
    text-align: right;
  }

  @media (max-width: 860px) {
    .player-bar {
      height: 68px;
      margin: 0 10px 72px 10px;
      padding: 8px 12px;
      grid-template-columns: 1fr auto;
      gap: 10px;
    }

    .progress-row,
    .right-controls {
      display: none;
    }

    .cover-box {
      width: 44px;
      height: 44px;
    }
  }
</style>
