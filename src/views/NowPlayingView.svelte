<script lang="ts">
  import {
    Disc3,
    FileText,
    Languages,
    Music2,
    PanelLeftClose,
    PanelRightClose,
    PanelRightOpen,
    Search,
  } from 'lucide-svelte'
  import LyricsSearchModal from '../components/LyricsSearchModal.svelte'
  import { coverUrl } from '../lib/api'
  import { formatTime, playModeLabel } from '../lib/format'
  import { findActiveLineIndex } from '../lib/lrc'
  import { library } from '../lib/stores/library.svelte'
  import { player } from '../lib/stores/player.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import { toSimplifiedChinese } from '../lib/zh-convert'

  const COLLAPSE_KEY = 'music-center.now-playing-collapse.v1'

  function loadCollapsePref(): { info: boolean; lyrics: boolean } {
    try {
      const raw = localStorage.getItem(COLLAPSE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { info?: unknown; lyrics?: unknown }
        return {
          info: Boolean(parsed.info),
          lyrics: Boolean(parsed.lyrics),
        }
      }
    } catch {
      // ignore storage errors
    }
    return { info: false, lyrics: false }
  }

  const initialPref = typeof window !== 'undefined' ? loadCollapsePref() : { info: false, lyrics: false }

  let infoCollapsed = $state(initialPref.info)
  let lyricsCollapsed = $state(initialPref.lyrics)
  let lyricsSearchOpen = $state(false)
  let convertingLyrics = $state(false)
  let lyricsContainer = $state<HTMLDivElement | null>(null)

  function persistCollapse(): void {
    try {
      localStorage.setItem(
        COLLAPSE_KEY,
        JSON.stringify({ info: infoCollapsed, lyrics: lyricsCollapsed }),
      )
    } catch {
      // ignore
    }
  }

  function setInfoCollapsed(val: boolean): void {
    infoCollapsed = val
    persistCollapse()
  }

  function setLyricsCollapsed(val: boolean): void {
    lyricsCollapsed = val
    persistCollapse()
  }

  async function convertCurrentLyricsToSimplified(): Promise<void> {
    const current = player.state.currentTrack
    const raw = player.rawLyricsText
    if (!current || !raw.trim()) return
    convertingLyrics = true
    try {
      const converted = await toSimplifiedChinese(raw)
      if (converted === raw) {
        toast.info('当前歌词已是简体中文')
        return
      }
      if (current.source === 'cd') {
        player.setCdTrackLyrics(converted)
        toast.success('已将 CD 歌词转换为简体中文')
      } else {
        await library.setLyrics(current.hash, converted, 'lrc')
        await player.syncLyricsForCurrentTrack(true)
        toast.success('已将歌词转换为简体中文并保存')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '繁简转换失败')
    } finally {
      convertingLyrics = false
    }
  }

  async function applyOnlineLyrics(lrcText: string): Promise<void> {
    const current = player.state.currentTrack
    if (!current) return
    if (current.source === 'cd') {
      player.setCdTrackLyrics(lrcText)
      toast.success('CD 音轨歌词已应用并缓存')
      return
    }
    try {
      await library.setLyrics(current.hash, lrcText, 'lrc')
      await player.syncLyricsForCurrentTrack(true)
      toast.success('在线歌词已保存并应用')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存歌词失败')
      throw err
    }
  }

  let track = $derived(player.state.currentTrack)
  let currentCover = $derived(coverUrl(player.currentCoverFile))
  let isPlaying = $derived(player.state.status === 'playing')
  let duration = $derived(player.state.duration || track?.duration || 0)

  let activeLyricIdx = $derived.by(() => {
    if (!player.lyrics.synced || player.lyrics.lines.length === 0) return -1
    return findActiveLineIndex(player.lyrics.lines, player.state.position)
  })

  $effect(() => {
    const idx = activeLyricIdx
    if (idx < 0 || lyricsCollapsed || !lyricsContainer) return
    const target = lyricsContainer.querySelector<HTMLElement>(
      `[data-lyric-idx="${idx}"]`,
    )
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })

  let trackTitle = $derived.by(() => {
    if (!track) return '暂未播放曲目'
    return track.title || (track.source === 'cd' ? `Track ${track.track}` : '未知曲目')
  })

  let qualityBadge = $derived.by(() => {
    if (!track) return null
    if (track.source === 'cd') {
      return `CDDA · Track ${track.track}`
    }
    const parts = [track.ext.toUpperCase()]
    if (track.bitrate > 0) parts.push(`${track.bitrate} kbps`)
    return parts.join(' · ')
  })

  let detailRows = $derived.by(() => {
    if (!track) return [] as Array<{ label: string; value: string }>
    const rows: Array<{ label: string; value: string }> = [
      { label: '艺术家', value: track.artist || '未知艺术家' },
      { label: '专辑', value: track.album || '未分类专辑' },
      { label: '时长', value: formatTime(duration) },
      {
        label: '来源',
        value:
          track.source === 'cd'
            ? `CD 光驱${track.device ? ` (${track.device})` : ''}`
            : '本地曲库',
      },
    ]

    if (track.source === 'library') {
      rows.push({
        label: '格式 / 码率',
        value:
          track.bitrate > 0
            ? `${track.ext.toUpperCase()} · ${track.bitrate} kbps`
            : track.ext.toUpperCase(),
      })
    } else {
      rows.push({ label: '音轨序号', value: `Track ${track.track}` })
      if (track.discId) {
        rows.push({ label: 'DiscID', value: track.discId })
      }
    }

    if (player.state.playlist.length > 0 && player.state.currentIndex >= 0) {
      rows.push({
        label: '队列位置',
        value: `${player.state.currentIndex + 1} / ${player.state.playlist.length}`,
      })
    }

    return rows
  })
</script>

<div class="now-playing-view">
  {#if !track}
    <div class="empty-hero">
      <div class="empty-disc glass-panel">
        <Music2 size={44} />
      </div>
      <h2>准备好聆听音乐了吗？</h2>
      <p>从本地曲库或插入的音频 CD 中选择任意曲目，即可在此体验沉浸式播放与滚动歌词。</p>
      <div class="empty-actions">
        <button
          type="button"
          class="btn btn-primary"
          onclick={() => router.navigate('library')}
        >
          浏览音乐曲库
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          onclick={() => router.navigate('cd')}
        >
          查看 CD 光驱
        </button>
      </div>
    </div>
  {:else}
    <div
      class="stage-grid"
      class:info-collapsed={infoCollapsed}
      class:lyrics-collapsed={lyricsCollapsed}
    >
      {#if infoCollapsed}
        <div class="mini-info-slot">
          <button
            type="button"
            class="mini-cover-btn glass-panel"
            class:playing={isPlaying}
            onclick={() => setInfoCollapsed(false)}
            title={`展开歌曲信息：${trackTitle}`}
            aria-label="展开歌曲信息"
          >
            {#if currentCover}
              <img src={currentCover} alt={trackTitle} />
            {:else if track.source === 'cd'}
              <Disc3 size={28} strokeWidth={1.6} />
            {:else}
              <Music2 size={26} strokeWidth={1.6} />
            {/if}
          </button>
        </div>
      {:else}
        <section class="deck-panel glass-card">
          <button
            type="button"
            class="icon-btn deck-collapse-btn"
            onclick={() => setInfoCollapsed(true)}
            title="收起歌曲信息"
            aria-label="收起歌曲信息"
          >
            <PanelLeftClose size={17} />
          </button>

          <div class="artwork-frame" class:playing={isPlaying}>
            {#if currentCover}
              <img src={currentCover} alt={trackTitle} />
            {:else if track.source === 'cd'}
              <div class="artwork-placeholder cd">
                <Disc3 size={78} strokeWidth={1.5} />
                <span>AUDIO CD</span>
              </div>
            {:else}
              <div class="artwork-placeholder">
                <Music2 size={72} strokeWidth={1.5} />
              </div>
            {/if}
          </div>

          <div class="meta-block">
            <div class="meta-top">
              {#if qualityBadge}
                <span class="badge badge-accent">{qualityBadge}</span>
              {/if}
              <span class="badge">{playModeLabel(player.state.mode)}</span>
            </div>
            <h1 class="hero-title">{trackTitle}</h1>
            <p class="hero-sub">
              {track.artist || '未知艺术家'}{track.album ? ` · ${track.album}` : ''}
            </p>
          </div>

          <dl class="info-list">
            {#each detailRows as row (row.label)}
              <div class="info-row">
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            {/each}
          </dl>
        </section>
      {/if}

      {#if lyricsCollapsed}
        <div class="mini-lyrics-slot">
          <button
            type="button"
            class="expand-lyrics-btn glass-panel"
            onclick={() => setLyricsCollapsed(false)}
            title="展开歌词"
          >
            <PanelRightOpen size={16} />
            <span>展开歌词</span>
          </button>
        </div>
      {:else}
        <section class="lyrics-panel">
          <div class="lyrics-toolbar">
            {#if player.lyrics.synced}
              <span class="lyrics-pill-hint glass-panel">点击歌词可跳转</span>
            {/if}
            <div class="lyrics-actions glass-panel">
              {#if player.lyrics.lines.length > 0 && player.rawLyricsText.trim()}
                <button
                  type="button"
                  class="icon-btn"
                  disabled={convertingLyrics}
                  onclick={convertCurrentLyricsToSimplified}
                  title="将当前歌词一键转为简体中文并保存"
                  aria-label="繁转简"
                >
                  <Languages size={16} />
                </button>
              {/if}
              <button
                type="button"
                class="icon-btn"
                onclick={() => (lyricsSearchOpen = true)}
                title="在线搜索歌词"
                aria-label="在线搜索歌词"
              >
                <Search size={16} />
              </button>
              <button
                type="button"
                class="icon-btn"
                onclick={() => setLyricsCollapsed(true)}
                title="收起歌词"
                aria-label="收起歌词"
              >
                <PanelRightClose size={17} />
              </button>
            </div>
          </div>

          <div class="lyrics-scroll" bind:this={lyricsContainer}>
            {#if player.lyricsLoading}
              <div class="lyrics-empty">正在加载歌词...</div>
            {:else if player.lyrics.lines.length === 0}
              <div class="lyrics-empty">
                <FileText size={32} />
                <p>当前曲目暂无歌词</p>
                <span>
                  {track.source === 'cd'
                    ? '可直接在线搜索并匹配当前 CD 音轨的滚动歌词。'
                    : '可在曲库中上传本地 LRC 文件，或直接在线匹配歌词。'}
                </span>
                <button
                  type="button"
                  class="btn btn-primary"
                  style="margin-top: 8px;"
                  onclick={() => (lyricsSearchOpen = true)}
                >
                  <Search size={15} />
                  <span>在线搜索歌词</span>
                </button>
              </div>
            {:else}
              <div class="lyrics-lines">
                {#each player.lyrics.lines as line, idx (idx)}
                  {#if line.time !== null}
                    <button
                      type="button"
                      data-lyric-idx={idx}
                      class="lyric-line synced"
                      class:active={idx === activeLyricIdx}
                      class:past={activeLyricIdx >= 0 && idx < activeLyricIdx}
                      onclick={() => player.seek(line.time!)}
                    >
                      {line.text}
                    </button>
                  {:else}
                    <div class="lyric-line plain">{line.text}</div>
                  {/if}
                {/each}
              </div>
            {/if}
          </div>
        </section>
      {/if}
    </div>
  {/if}
</div>

{#if lyricsSearchOpen && track}
  <LyricsSearchModal
    initialTitle={track.title || (track.source === 'cd' ? '' : '')}
    initialArtist={track.artist ?? ''}
    duration={duration}
    applyLabel={track.source === 'cd' ? '应用并缓存歌词' : '保存并应用歌词'}
    onApply={applyOnlineLyrics}
    onClose={() => (lyricsSearchOpen = false)}
  />
{/if}

<style>
  .now-playing-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .empty-hero {
    margin: auto;
    max-width: 520px;
    width: 100%;
    padding: 40px 24px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  .empty-disc {
    width: 86px;
    height: 86px;
    border-radius: 26px;
    background: var(--glass-bg-strong);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 4px;
  }

  .empty-hero h2 {
    margin: 0;
    font-size: 26px;
    font-weight: 800;
    color: var(--text-primary);
    text-shadow: var(--text-shadow-active);
  }

  .empty-hero p {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    color: var(--text-secondary);
    line-height: 1.7;
    text-shadow: var(--text-shadow-float);
  }

  .empty-actions {
    display: flex;
    gap: 10px;
    margin-top: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .stage-grid {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(340px, 440px) minmax(320px, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 22px;
    height: 100%;
    min-height: 0;
  }

  .stage-grid.info-collapsed {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .stage-grid.lyrics-collapsed {
    grid-template-columns: minmax(340px, 440px) 1fr;
  }

  .stage-grid.info-collapsed.lyrics-collapsed {
    grid-template-columns: auto 1fr;
  }

  .mini-info-slot {
    align-self: start;
    justify-self: start;
  }

  .mini-cover-btn {
    width: 72px;
    height: 72px;
    padding: 4px;
    border-radius: 18px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent);
    background: var(--glass-bg-strong);
    transition:
      transform 0.18s ease,
      box-shadow 0.18s ease;
  }

  .mini-cover-btn:hover {
    transform: scale(1.06);
    box-shadow: var(--shadow-lg);
  }

  .mini-cover-btn.playing {
    box-shadow: 0 10px 26px rgba(79, 70, 229, 0.24);
  }

  .mini-cover-btn img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 14px;
    display: block;
  }

  .mini-lyrics-slot {
    align-self: start;
    justify-self: end;
  }

  .expand-lyrics-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    border-radius: var(--radius-pill);
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    background: var(--glass-bg-strong);
    transition:
      transform 0.15s ease,
      background 0.16s ease,
      color 0.16s ease;
  }

  .expand-lyrics-btn:hover {
    transform: translateY(-1px);
    color: var(--accent);
    background: var(--surface-input-focus);
  }

  .deck-panel {
    position: relative;
    padding: 32px 28px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 22px;
    min-height: 0;
    overflow-y: auto;
  }

  .deck-collapse-btn {
    position: absolute;
    top: 14px;
    right: 14px;
  }

  .artwork-frame {
    width: min(320px, 78%);
    aspect-ratio: 1;
    border-radius: 24px;
    overflow: hidden;
    box-shadow: var(--shadow-lg);
    border: 1px solid var(--glass-border);
    transition: transform 0.35s ease, box-shadow 0.35s ease;
    background: var(--accent-soft);
  }

  .artwork-frame.playing {
    transform: scale(1.02);
    box-shadow: 0 26px 56px rgba(79, 70, 229, 0.2);
  }

  .artwork-frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .artwork-placeholder {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: var(--accent);
  }

  .artwork-placeholder.cd span {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.14em;
  }

  .meta-block {
    text-align: center;
    width: 100%;
  }

  .meta-top {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-bottom: 10px;
    flex-wrap: wrap;
  }

  .hero-title {
    margin: 0;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text-primary);
    word-break: break-word;
  }

  .hero-sub {
    margin: 6px 0 0;
    font-size: 14px;
    color: var(--text-secondary);
  }

  .info-list {
    width: 100%;
    margin: 0;
    padding: 14px 16px;
    border-radius: 14px;
    background: var(--surface-subtle);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .info-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 14px;
    font-size: 13px;
  }

  .info-row dt {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .info-row dd {
    margin: 0;
    color: var(--text-primary);
    font-weight: 500;
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lyrics-panel {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .lyrics-toolbar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 0 4px 8px;
    flex-shrink: 0;
  }

  .lyrics-pill-hint {
    padding: 6px 12px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 500;
    color: var(--accent);
    background: var(--glass-bg-strong);
  }

  .lyrics-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: var(--radius-pill);
    background: var(--glass-bg-strong);
  }

  .lyrics-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 20px 18px;
    scrollbar-width: none;
    mask-image: linear-gradient(
      to bottom,
      transparent 0%,
      #000000 10%,
      #000000 90%,
      transparent 100%
    );
    -webkit-mask-image: linear-gradient(
      to bottom,
      transparent 0%,
      #000000 10%,
      #000000 90%,
      transparent 100%
    );
  }

  .lyrics-scroll::-webkit-scrollbar {
    display: none;
  }

  .lyrics-empty {
    height: 100%;
    min-height: 240px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 8px;
    color: var(--text-primary);
    text-shadow: var(--text-shadow-float);
  }

  .lyrics-empty p {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .lyrics-empty span {
    font-size: 13px;
    max-width: 320px;
    line-height: 1.5;
    color: var(--text-secondary);
  }

  .lyrics-lines {
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 700px;
    margin: 0 auto;
    gap: 14px;
    padding: 56px 0;
  }

  .lyric-line {
    text-align: center;
    padding: 6px 14px;
    border-radius: 12px;
    font-size: 18px;
    font-weight: 500;
    line-height: 1.65;
    max-width: 100%;
    color: var(--lyric-idle);
    text-shadow: var(--text-shadow-float);
    transition:
      color 0.22s ease,
      transform 0.22s ease,
      font-size 0.22s ease,
      text-shadow 0.22s ease;
  }

  .lyric-line.synced:hover {
    color: var(--text-primary);
    transform: scale(1.02);
  }

  .lyric-line.past {
    color: var(--lyric-past);
  }

  .lyric-line.active {
    color: var(--accent);
    font-size: 24px;
    font-weight: 800;
    transform: scale(1.03);
    text-shadow: var(--text-shadow-active);
  }

  .lyric-line.plain {
    color: var(--text-primary);
    font-size: 17px;
  }

  @media (max-width: 980px) {
    .stage-grid,
    .stage-grid.info-collapsed,
    .stage-grid.lyrics-collapsed,
    .stage-grid.info-collapsed.lyrics-collapsed {
      grid-template-columns: 1fr;
      grid-template-rows: auto auto;
      height: auto;
    }

    .lyrics-panel {
      max-width: none;
      justify-self: stretch;
      height: 440px;
    }
  }
</style>
