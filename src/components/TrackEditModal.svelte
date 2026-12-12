<script lang="ts">
  import {
    FileText,
    Image as ImageIcon,
    Languages,
    Search,
    Trash2,
    Upload,
    X,
  } from 'lucide-svelte'
  import CoverSearchModal from './CoverSearchModal.svelte'
  import LyricsSearchModal from './LyricsSearchModal.svelte'
  import { coverUrl, fetchLyricsText } from '../lib/api'
  import { getFileExt } from '../lib/audio-meta'
  import { formatTime } from '../lib/format'
  import { createOverlayDismiss } from '../lib/modal'
  import { library } from '../lib/stores/library.svelte'
  import { player } from '../lib/stores/player.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import type { MusicInfo } from '../lib/types'
  import { toSimplifiedChinese } from '../lib/zh-convert'

  interface Props {
    track: MusicInfo
    onClose: () => void
  }

  let { track, onClose }: Props = $props()

  let title = $state('')
  let artist = $state('')
  let album = $state('')
  let saving = $state(false)
  let coverBusy = $state(false)
  let lyricsBusy = $state(false)
  let lyricsText = $state('')
  let lyricsLoaded = $state(false)
  let onlineSearchOpen = $state(false)
  let coverSearchOpen = $state(false)
  const overlayDismiss = createOverlayDismiss(() => onClose())

  let currentTrack = $derived(library.byHash.get(track.hash) ?? track)
  let currentCover = $derived(coverUrl(currentTrack.cover))

  $effect(() => {
    title = track.title
    artist = track.artist ?? ''
    album = track.album ?? ''
  })

  $effect(() => {
    const lrcFile = currentTrack.lrc
    if (!lrcFile) {
      lyricsText = ''
      lyricsLoaded = true
      return
    }
    lyricsLoaded = false
    void fetchLyricsText(lrcFile)
      .then((text) => {
        lyricsText = text
      })
      .catch(() => {
        lyricsText = ''
      })
      .finally(() => {
        lyricsLoaded = true
      })
  })

  async function saveMeta(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    if (!title.trim()) {
      toast.error('歌曲标题不能为空')
      return
    }
    saving = true
    try {
      await library.updateMeta(track.hash, {
        title: title.trim(),
        artist: artist.trim() ? artist.trim() : null,
        album: album.trim() ? album.trim() : null,
      })
      toast.success('歌曲元数据已更新')
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
    } finally {
      saving = false
    }
  }

  async function onCoverPick(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    coverBusy = true
    try {
      const ext = getFileExt(file.name, 'jpg')
      await library.setCover(track.hash, file, ext)
      toast.success('封面已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传封面失败')
    } finally {
      coverBusy = false
    }
  }

  async function onRemoveCover(): Promise<void> {
    coverBusy = true
    try {
      await library.clearCover(track.hash)
      toast.success('已移除封面')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除封面失败')
    } finally {
      coverBusy = false
    }
  }

  async function onApplyOnlineCover(blob: Blob, ext: string): Promise<void> {
    coverBusy = true
    try {
      await library.setCover(track.hash, blob, ext)
      toast.success('在线封面已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存封面失败')
      throw err
    } finally {
      coverBusy = false
    }
  }

  async function onLyricsFilePick(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    lyricsBusy = true
    try {
      const ext = getFileExt(file.name, 'lrc')
      await library.setLyrics(track.hash, file, ext)
      lyricsText = await file.text()
      void player.syncLyricsForCurrentTrack(true)
      toast.success('歌词文件已上传')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传歌词失败')
    } finally {
      lyricsBusy = false
    }
  }

  async function onSaveLyricsText(): Promise<void> {
    if (!lyricsText.trim()) {
      toast.error('歌词内容不能为空')
      return
    }
    lyricsBusy = true
    try {
      await library.setLyrics(track.hash, lyricsText, 'lrc')
      void player.syncLyricsForCurrentTrack(true)
      toast.success('歌词已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存歌词失败')
    } finally {
      lyricsBusy = false
    }
  }

  async function onRemoveLyrics(): Promise<void> {
    lyricsBusy = true
    try {
      await library.clearLyrics(track.hash)
      lyricsText = ''
      void player.syncLyricsForCurrentTrack(true)
      toast.success('已删除歌词')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除歌词失败')
    } finally {
      lyricsBusy = false
    }
  }

  async function onConvertLyricsToSimplified(): Promise<void> {
    if (!lyricsText.trim()) return
    lyricsBusy = true
    try {
      const converted = await toSimplifiedChinese(lyricsText)
      if (converted === lyricsText) {
        toast.info('当前歌词已是简体中文')
      } else {
        lyricsText = converted
        toast.success('已转换为简体中文，点击「保存文本歌词」即可持久化')
      }
    } finally {
      lyricsBusy = false
    }
  }

  async function onApplyOnlineLyrics(lrcText: string): Promise<void> {
    lyricsBusy = true
    try {
      await library.setLyrics(track.hash, lrcText, 'lrc')
      lyricsText = lrcText
      void player.syncLyricsForCurrentTrack(true)
      toast.success('在线歌词已保存')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存歌词失败')
      throw err
    } finally {
      lyricsBusy = false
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
        <h3>编辑曲目信息</h3>
        <p class="hash-line">
          {track.ext.toUpperCase()} · {track.bitrate > 0 ? `${track.bitrate} kbps · ` : ''}{formatTime(track.duration)} · {track.hash.slice(0, 12)}…
        </p>
      </div>
      <button type="button" class="icon-btn" onclick={onClose} aria-label="关闭">
        <X size={18} />
      </button>
    </div>

    <div class="modal-body">
      <section class="media-section">
        <div class="cover-preview-wrap">
          {#if currentCover}
            <img src={currentCover} alt={currentTrack.title} />
          {:else}
            <ImageIcon size={32} />
          {/if}
        </div>
        <div class="media-actions">
          <div class="section-label">专辑封面</div>
          <p class="section-hint">支持 JPG、PNG、WebP，内容去重自动复用。</p>
          <div class="btn-row">
            <button
              type="button"
              class="btn btn-secondary"
              disabled={coverBusy}
              onclick={() => (coverSearchOpen = true)}
            >
              <Search size={15} />
              <span>在线搜索封面</span>
            </button>
            <label class="btn btn-secondary">
              <Upload size={15} />
              <span>{coverBusy ? '上传中...' : '上传 / 替换'}</span>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={coverBusy}
                onchange={onCoverPick}
              />
            </label>
            {#if currentTrack.cover}
              <button
                type="button"
                class="btn btn-danger"
                disabled={coverBusy}
                onclick={onRemoveCover}
              >
                <Trash2 size={15} />
                <span>移除</span>
              </button>
            {/if}
          </div>
        </div>
      </section>

      <form class="meta-form" onsubmit={saveMeta}>
        <div class="section-label">基础元数据</div>
        <div class="form-grid">
          <label class="field">
            <span>歌曲标题 *</span>
            <input class="field-input" bind:value={title} required />
          </label>
          <label class="field">
            <span>歌手 / 艺术家</span>
            <input class="field-input" bind:value={artist} placeholder="留空则清除" />
          </label>
          <label class="field">
            <span>专辑</span>
            <input class="field-input" bind:value={album} placeholder="留空则清除" />
          </label>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary" disabled={saving}>
            {saving ? '保存中...' : '保存元数据'}
          </button>
        </div>
      </form>

      <section class="lyrics-section">
        <div class="lyrics-header">
          <div>
            <div class="section-label">歌词管理（LRC / 文本）</div>
            <p class="section-hint">
              {currentTrack.lrc ? `当前文件：${currentTrack.lrc}` : '尚未关联歌词'}
            </p>
          </div>
          <div class="btn-row">
            <button
              type="button"
              class="btn btn-secondary"
              disabled={lyricsBusy}
              onclick={() => (onlineSearchOpen = true)}
            >
              <Search size={15} />
              <span>在线搜索</span>
            </button>
            <label class="btn btn-secondary">
              <FileText size={15} />
              <span>选择文件</span>
              <input
                type="file"
                accept=".lrc,.txt,text/plain"
                hidden
                disabled={lyricsBusy}
                onchange={onLyricsFilePick}
              />
            </label>
            {#if currentTrack.lrc}
              <button
                type="button"
                class="btn btn-danger"
                disabled={lyricsBusy}
                onclick={onRemoveLyrics}
              >
                <Trash2 size={15} />
                <span>删除</span>
              </button>
            {/if}
          </div>
        </div>

        <textarea
          class="field-textarea lyrics-editor"
          rows="6"
          placeholder={lyricsLoaded ? '在此粘贴或编辑 LRC 歌词，例如 [00:12.50] 第一句歌词' : '加载歌词中...'}
          bind:value={lyricsText}
        ></textarea>

        <div class="form-actions">
          <button
            type="button"
            class="btn btn-secondary"
            disabled={lyricsBusy || !lyricsText.trim()}
            onclick={onConvertLyricsToSimplified}
          >
            <Languages size={15} />
            <span>繁→简</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={lyricsBusy || !lyricsText.trim()}
            onclick={onSaveLyricsText}
          >
            {lyricsBusy ? '保存中...' : '保存文本歌词'}
          </button>
        </div>
      </section>
    </div>
  </div>
</div>

{#if onlineSearchOpen}
  <LyricsSearchModal
    initialTitle={title || currentTrack.title}
    initialArtist={artist || currentTrack.artist || ''}
    duration={currentTrack.duration}
    onApply={onApplyOnlineLyrics}
    onClose={() => (onlineSearchOpen = false)}
  />
{/if}

{#if coverSearchOpen}
  <CoverSearchModal
    initialQuery={[album || currentTrack.album || title || currentTrack.title, artist || currentTrack.artist || '']
      .filter(Boolean)
      .join(' ')}
    onApply={onApplyOnlineCover}
    onClose={() => (coverSearchOpen = false)}
  />
{/if}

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
    z-index: 60;
  }

  .modal-card {
    width: min(640px, 100%);
    max-height: calc(100vh - 36px);
    border-radius: var(--radius-lg);
    background: var(--surface-modal);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 18px 22px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .modal-header h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
  }

  .hash-line {
    margin: 3px 0 0;
    font-size: 12px;
    color: var(--text-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .modal-body {
    padding: 20px 22px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  .media-section {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .cover-preview-wrap {
    width: 96px;
    height: 96px;
    border-radius: 16px;
    overflow: hidden;
    flex-shrink: 0;
    background: rgba(79, 70, 229, 0.08);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-subtle);
  }

  .cover-preview-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .section-label {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .section-hint {
    margin: 3px 0 10px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .btn-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .meta-form,
  .lyrics-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 16px;
    border-top: 1px solid var(--border-subtle);
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .lyrics-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .lyrics-editor {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    line-height: 1.55;
    resize: vertical;
  }
</style>
