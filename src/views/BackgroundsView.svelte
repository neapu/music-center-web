<script lang="ts">
  import {
    Check,
    Image as ImageIcon,
    Moon,
    Palette,
    RefreshCw,
    Sparkles,
    Sun,
    Upload,
  } from 'lucide-svelte'
  import { onMount } from 'svelte'
  import { backgroundUrl } from '../lib/api'
  import { formatBytes, formatDate } from '../lib/format'
  import { background } from '../lib/stores/background.svelte'
  import type { BackgroundMode } from '../lib/stores/background.svelte'
  import { THEMES, theme } from '../lib/stores/theme.svelte'

  let dragging = $state(false)

  onMount(() => {
    void background.load()
  })

  async function handleFiles(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return
    let lastUploaded: string | null = null
    for (const file of Array.from(files)) {
      const info = await background.upload(file)
      if (info) lastUploaded = info.fileName
    }
    if (lastUploaded) {
      background.selectBackground(lastUploaded)
    }
  }

  const modeCards: Array<{
    id: BackgroundMode
    title: string
    desc: string
  }> = [
    {
      id: 'cover',
      title: '跟随专辑封面柔光',
      desc: '根据当前播放歌曲的专辑封面自动生成浅色氛围光晕',
    },
    {
      id: 'server',
      title: '使用服务端背景图',
      desc: '从下方已上传的背景图库中选择一张作为全局氛围背景',
    },
    {
      id: 'none',
      title: '纯净浅色渐变',
      desc: '不叠加图片，保持极简柔和的浅色毛玻璃基底',
    },
  ]
</script>

<div class="bg-view">
  <div class="page-header">
    <div>
      <h1 class="page-title">主题与背景</h1>
      <p class="page-subtitle">
        自由切换浅色/深色毛玻璃主题、管理服务端背景图并调节雾面通透度与模糊度
      </p>
    </div>

    <div class="header-actions">
      <label class="btn btn-primary">
        <Upload size={15} />
        <span>{background.uploading ? '上传中...' : '上传背景图'}</span>
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          disabled={background.uploading}
          onchange={(e) => {
            const input = e.currentTarget as HTMLInputElement
            void handleFiles(input.files)
            input.value = ''
          }}
        />
      </label>
      <button
        type="button"
        class="icon-btn"
        onclick={() => background.load()}
        disabled={background.loading}
        title="刷新列表"
      >
        <RefreshCw size={17} class={background.loading ? 'spin' : ''} />
      </button>
    </div>
  </div>

  <section class="theme-section glass-card">
    <div class="theme-head">
      <div class="theme-title">
        <Palette size={16} />
        <span>颜色主题</span>
      </div>
      <span class="theme-hint">支持 3 套浅色 + 3 套深色毛玻璃主题</span>
    </div>
    <div class="theme-grid">
      {#each THEMES as opt (opt.id)}
        {@const active = theme.current === opt.id}
        <button
          type="button"
          class="theme-chip"
          class:active
          onclick={() => theme.setTheme(opt.id)}
        >
          <span class="swatch" style="background: {opt.previewBg};">
            <span class="swatch-card" style="background: {opt.previewCard};">
              <span class="swatch-dot" style="background: {opt.accent};"></span>
            </span>
          </span>
          <span class="chip-meta">
            <span class="chip-name">{opt.name}</span>
            <span class="chip-mode">
              {#if opt.mode === 'dark'}
                <Moon size={11} /> 深色
              {:else}
                <Sun size={11} /> 浅色
              {/if}
            </span>
          </span>
          {#if active}
            <span class="check-dot"><Check size={12} /></span>
          {/if}
        </button>
      {/each}
    </div>
  </section>

  <div class="mode-grid">
    {#each modeCards as card (card.id)}
      <button
        type="button"
        class="mode-card glass-card"
        class:active={background.mode === card.id}
        onclick={() => background.setMode(card.id)}
      >
        <div class="mode-head">
          <span class="mode-icon">
            {#if card.id === 'cover'}
              <Sparkles size={18} />
            {:else if card.id === 'server'}
              <ImageIcon size={18} />
            {:else}
              <Sun size={18} />
            {/if}
          </span>
          <span class="mode-title">{card.title}</span>
          {#if background.mode === card.id}
            <span class="check-dot"><Check size={13} /></span>
          {/if}
        </div>
        <p class="mode-desc">{card.desc}</p>
      </button>
    {/each}
  </div>

  {#if background.mode !== 'none'}
    <div class="tuning-card glass-card">
      <div class="tune-item">
        <div class="tune-head">
          <span>浅色雾面浓度</span>
          <span>{Math.round(background.veilOpacity * 100)}%</span>
        </div>
        <input
          type="range"
          class="slider"
          min={0}
          max={0.95}
          step={0.01}
          value={background.veilOpacity}
          oninput={(e) =>
            background.setVeilOpacity(Number((e.currentTarget as HTMLInputElement).value))}
        />
      </div>

      <div class="tune-item">
        <div class="tune-head">
          <span>背景模糊强度</span>
          <span>{background.blurPx} px</span>
        </div>
        <input
          type="range"
          class="slider"
          min={0}
          max={80}
          step={2}
          value={background.blurPx}
          oninput={(e) =>
            background.setBlurPx(Number((e.currentTarget as HTMLInputElement).value))}
        />
      </div>
    </div>
  {/if}

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="gallery-section glass-card"
    class:dragging
    ondragover={(e) => {
      e.preventDefault()
      dragging = true
    }}
    ondragleave={() => (dragging = false)}
    ondrop={(e) => {
      e.preventDefault()
      dragging = false
      void handleFiles(e.dataTransfer?.files ?? null)
    }}
  >
    <div class="section-header">
      <h2>服务端背景图库 ({background.list.length})</h2>
      <span class="drag-hint">支持直接拖拽图片到此区域上传</span>
    </div>

    {#if background.loading && background.list.length === 0}
      <div class="empty-state">
        <p>正在加载背景图列表...</p>
      </div>
    {:else if background.list.length === 0}
      <div class="empty-state">
        <ImageIcon size={38} />
        <h3>暂无背景图</h3>
        <p>上传一张风景、插画或柔和纹理图片，服务端会自动按内容去重保存。</p>
      </div>
    {:else}
      <div class="gallery-grid">
        {#each background.list as item (item.fileName)}
          {@const selected =
            background.mode === 'server' &&
            background.selectedFileName === item.fileName}
          {@const url = backgroundUrl(item.fileName)}
          <button
            type="button"
            class="bg-card glass-card"
            class:selected
            onclick={() => background.selectBackground(item.fileName)}
          >
            <div class="bg-thumb">
              {#if url}
                <img src={url} alt={item.fileName} loading="lazy" />
              {/if}
              {#if selected}
                <span class="selected-badge">
                  <Check size={14} /> 使用中
                </span>
              {/if}
            </div>
            <div class="bg-meta">
              <span class="badge">{item.ext.toUpperCase()}</span>
              <span>{formatBytes(item.size)}</span>
              <span class="bg-date">{formatDate(item.createdAt)}</span>
            </div>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .bg-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .theme-section {
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    flex-shrink: 0;
  }

  .theme-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .theme-title {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 14px;
    font-weight: 600;
  }

  .theme-hint {
    font-size: 12px;
    color: var(--text-muted);
  }

  .theme-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 10px;
  }

  .theme-chip {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 8px 10px;
    border-radius: 12px;
    background: var(--surface-subtle);
    border: 1px solid var(--border-subtle);
    text-align: left;
    transition:
      border-color 0.15s ease,
      transform 0.12s ease,
      background 0.15s ease;
  }

  .theme-chip:hover {
    transform: translateY(-1px);
    background: var(--surface-hover);
  }

  .theme-chip.active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .swatch {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    padding: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border: 1px solid var(--border-subtle);
  }

  .swatch-card {
    width: 100%;
    height: 100%;
    border-radius: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .swatch-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  .chip-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .chip-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .chip-mode {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 11px;
    color: var(--text-muted);
    margin-top: 1px;
  }

  @media (max-width: 1260px) {
    .theme-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .theme-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mode-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    flex-shrink: 0;
  }

  .mode-card {
    padding: 16px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition:
      border-color 0.16s ease,
      box-shadow 0.16s ease,
      transform 0.14s ease;
  }

  .mode-card:hover {
    transform: translateY(-1px);
  }

  .mode-card.active {
    border-color: var(--accent);
    background: var(--glass-bg-strong);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }

  .mode-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mode-icon {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    background: var(--accent-soft);
    color: var(--accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .mode-title {
    font-size: 14px;
    font-weight: 600;
    flex: 1;
  }

  .check-dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--accent);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .mode-desc {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.5;
  }

  .tuning-card {
    padding: 16px 20px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
    flex-shrink: 0;
  }

  .tune-item {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .tune-head {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: var(--text-secondary);
    font-weight: 500;
  }

  .gallery-section {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 16px;
    border-radius: var(--radius-md);
    transition: outline 0.16s ease;
  }

  .gallery-section.dragging {
    outline: 2px dashed var(--accent);
    outline-offset: 6px;
  }

  .section-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 12px;
    gap: 10px;
    flex-shrink: 0;
  }

  .section-header h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }

  .drag-hint {
    font-size: 12px;
    color: var(--text-muted);
  }

  .gallery-grid {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    align-content: start;
    gap: 14px;
    padding: 2px 4px 4px 2px;
  }

  .bg-card {
    padding: 8px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition:
      transform 0.15s ease,
      border-color 0.15s ease;
  }

  .bg-card:hover {
    transform: translateY(-2px);
  }

  .bg-card.selected {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }

  .bg-thumb {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 10;
    border-radius: 10px;
    overflow: hidden;
    background: rgba(15, 23, 42, 0.05);
  }

  .bg-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .selected-badge {
    position: absolute;
    top: 8px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--accent);
    color: #ffffff;
    font-size: 12px;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.35);
  }

  .bg-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 4px 2px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .bg-date {
    margin-left: auto;
  }

  @media (max-width: 980px) {
    .bg-view {
      height: auto;
    }

    .gallery-section,
    .gallery-grid {
      overflow: visible;
    }
  }

  @media (max-width: 820px) {
    .mode-grid,
    .tuning-card {
      grid-template-columns: 1fr;
    }
  }
</style>
