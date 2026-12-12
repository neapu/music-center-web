<script lang="ts">
  import {
    AlertCircle,
    Check,
    CheckCircle2,
    FileAudio,
    FileText,
    ListMusic,
    Music2,
    Plus,
    Search,
    Trash2,
    Upload,
  } from 'lucide-svelte'
  import LyricsSearchModal from '../components/LyricsSearchModal.svelte'
  import { ApiError, uploadCover, uploadLyrics, uploadMusic } from '../lib/api'
  import { extractAudioMetadata, getFileExt } from '../lib/audio-meta'
  import { formatBytes, formatTime } from '../lib/format'
  import { library } from '../lib/stores/library.svelte'
  import { playlists } from '../lib/stores/playlist.svelte'
  import { toast } from '../lib/stores/toast.svelte'

  type QueueStatus =
    | 'parsing'
    | 'ready'
    | 'uploading'
    | 'done'
    | 'conflict'
    | 'error'

  interface UploadQueueItem {
    id: number
    file: File
    status: QueueStatus
    message?: string
    hash: string
    ext: string
    title: string
    artist: string
    album: string
    duration: number
    bitrate: number
    coverBlob?: Blob
    coverExt?: string
    coverPreviewUrl?: string
    embeddedLyrics?: string
    lyricsFile?: File
  }

  let items = $state<UploadQueueItem[]>([])
  let dragging = $state(false)
  let seq = 0

  let targetPlaylistIds = $state<Set<string>>(new Set())
  let newPlaylistName = $state('')
  let creatingPlaylist = $state(false)
  let searchingLyricsItemId = $state<number | null>(null)

  let searchingLyricsItem = $derived(
    items.find((i) => i.id === searchingLyricsItemId) ?? null,
  )

  let readyCount = $derived(
    items.filter((i) => i.status === 'ready' || i.status === 'error').length,
  )
  let busy = $derived(
    items.some((i) => i.status === 'parsing' || i.status === 'uploading'),
  )

  function toggleTargetPlaylist(id: string): void {
    const next = new Set(targetPlaylistIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    targetPlaylistIds = next
  }

  async function onQuickCreatePlaylist(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    const name = newPlaylistName.trim()
    if (!name) return
    creatingPlaylist = true
    try {
      const created = await playlists.create({ name })
      const next = new Set(targetPlaylistIds)
      next.add(created.id)
      targetPlaylistIds = next
      newPlaylistName = ''
      toast.success(`已创建并勾选歌单「${created.name}」`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建歌单失败')
    } finally {
      creatingPlaylist = false
    }
  }

  async function addFiles(fileList: FileList | File[]): Promise<void> {
    const files = Array.from(fileList)
    for (const file of files) {
      const id = ++seq
      const placeholder: UploadQueueItem = {
        id,
        file,
        status: 'parsing',
        hash: '',
        ext: getFileExt(file.name, 'mp3'),
        title: file.name,
        artist: '',
        album: '',
        duration: 0,
        bitrate: 0,
      }
      items = [...items, placeholder]

      void extractAudioMetadata(file)
        .then((meta) => {
          const target = items.find((i) => i.id === id)
          if (!target) {
            if (meta.coverPreviewUrl) URL.revokeObjectURL(meta.coverPreviewUrl)
            return
          }
          target.hash = meta.hash
          target.ext = meta.ext
          target.title = meta.title
          target.artist = meta.artist
          target.album = meta.album
          target.duration = meta.duration
          target.bitrate = meta.bitrate
          target.coverBlob = meta.coverBlob
          target.coverExt = meta.coverExt
          target.coverPreviewUrl = meta.coverPreviewUrl
          target.embeddedLyrics = meta.lyricsText
          target.status = library.byHash.has(meta.hash) ? 'conflict' : 'ready'
          if (target.status === 'conflict') {
            target.message = '曲库中已存在相同音频（SHA-256 重复）'
          }
        })
        .catch((err) => {
          const target = items.find((i) => i.id === id)
          if (!target) return
          target.status = 'error'
          target.message = err instanceof Error ? err.message : '解析文件失败'
        })
    }
  }

  function removeItem(id: number): void {
    const target = items.find((i) => i.id === id)
    if (target?.coverPreviewUrl) {
      URL.revokeObjectURL(target.coverPreviewUrl)
    }
    items = items.filter((i) => i.id !== id)
  }

  function attachLyrics(item: UploadQueueItem, e: Event): void {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) {
      item.lyricsFile = file
    }
  }

  async function addHashToTargetPlaylists(hash: string): Promise<number> {
    const ids = Array.from(targetPlaylistIds)
    if (ids.length === 0) return 0
    let added = 0
    for (const plId of ids) {
      await playlists.addTracks(plId, [hash])
      added++
    }
    return added
  }

  async function addConflictToPlaylists(item: UploadQueueItem): Promise<void> {
    if (!item.hash || targetPlaylistIds.size === 0) return
    item.status = 'uploading'
    item.message = '正在加入所选歌单...'
    try {
      const count = await addHashToTargetPlaylists(item.hash)
      item.status = 'done'
      item.message = `已加入 ${count} 个歌单`
      toast.success(`《${item.title}》已加入 ${count} 个歌单`)
    } catch (err) {
      item.status = 'error'
      item.message = err instanceof Error ? err.message : '加入歌单失败'
    }
  }

  async function uploadSingle(item: UploadQueueItem): Promise<void> {
    if (!item.title.trim()) {
      item.status = 'error'
      item.message = '标题不能为空'
      return
    }
    item.status = 'uploading'
    item.message = '正在上传音频流...'

    try {
      let created = await uploadMusic(item.file, {
        hash: item.hash,
        ext: item.ext,
        title: item.title.trim(),
        artist: item.artist.trim() || undefined,
        album: item.album.trim() || undefined,
        duration: Number(item.duration) || 0,
        bitrate: Number(item.bitrate) || 0,
      })

      if (item.coverBlob && item.coverExt) {
        item.message = '正在上传内嵌封面...'
        created = await uploadCover(created.hash, item.coverBlob, item.coverExt)
      }

      if (item.lyricsFile) {
        item.message = '正在上传歌词文件...'
        const lrcExt = getFileExt(item.lyricsFile.name, 'lrc')
        created = await uploadLyrics(created.hash, item.lyricsFile, lrcExt)
      } else if (item.embeddedLyrics) {
        item.message = '正在上传内嵌歌词...'
        created = await uploadLyrics(created.hash, item.embeddedLyrics, 'lrc')
      }

      library.upsertTrack(created)

      let playlistCount = 0
      if (targetPlaylistIds.size > 0) {
        item.message = '正在添加到所选歌单...'
        playlistCount = await addHashToTargetPlaylists(created.hash)
      }

      item.status = 'done'
      item.message =
        playlistCount > 0 ? `已入库并加入 ${playlistCount} 个歌单` : '上传完成'
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        item.status = 'conflict'
        item.message = '服务端已存在相同音频 (409)'
      } else {
        item.status = 'error'
        item.message = err instanceof Error ? err.message : '上传失败'
      }
    }
  }

  async function uploadAll(): Promise<void> {
    const targets = items.filter(
      (i) => i.status === 'ready' || i.status === 'error',
    )
    if (targets.length === 0) return

    let okCount = 0
    for (const item of targets) {
      await uploadSingle(item)
      if (item.status === 'done') okCount++
    }
    if (okCount > 0) {
      toast.success(`成功上传 ${okCount} 首曲目`)
    }
  }

  function onDrop(e: DragEvent): void {
    e.preventDefault()
    dragging = false
    if (e.dataTransfer?.files?.length) {
      void addFiles(e.dataTransfer.files)
    }
  }
</script>

<div class="upload-view">
  <div class="page-header">
    <div>
      <h1 class="page-title">上传音乐</h1>
      <p class="page-subtitle">
        自动计算 SHA-256 与提取音频标签、内嵌封面和歌词，支持上传后直接加入多个歌单
      </p>
    </div>

    <div class="header-actions">
      {#if items.length > 0}
        <button
          type="button"
          class="btn btn-secondary"
          disabled={busy}
          onclick={() => {
            items.forEach((i) => {
              if (i.coverPreviewUrl) URL.revokeObjectURL(i.coverPreviewUrl)
            })
            items = []
          }}
        >
          清空列表
        </button>
        <button
          type="button"
          class="btn btn-primary"
          disabled={readyCount === 0 || busy}
          onclick={uploadAll}
        >
          <Upload size={15} />
          <span>开始上传 ({readyCount})</span>
        </button>
      {/if}
    </div>
  </div>

  <div class="upload-columns">
    <section class="upload-left">
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <label
        class="dropzone glass-card"
        class:dragging
        ondragover={(e) => {
          e.preventDefault()
          dragging = true
        }}
        ondragleave={() => (dragging = false)}
        ondrop={onDrop}
      >
        <div class="drop-icon">
          <FileAudio size={32} />
        </div>
        <div class="drop-title">拖拽音频文件到这里，或点击选择</div>
        <div class="drop-sub">支持 FLAC、MP3、M4A、WAV、OGG 等格式，可一次多选</div>
        <input
          type="file"
          accept="audio/*,.flac,.mp3,.m4a,.wav,.ogg,.opus"
          multiple
          hidden
          onchange={(e) => {
            const input = e.currentTarget as HTMLInputElement
            if (input.files?.length) void addFiles(input.files)
            input.value = ''
          }}
        />
      </label>

      <div class="target-playlists glass-card">
        <div class="tp-header">
          <div class="tp-title">
            <ListMusic size={16} />
            <span>上传后添加到歌单</span>
          </div>
          {#if targetPlaylistIds.size > 0}
            <span class="badge badge-accent">已选 {targetPlaylistIds.size}</span>
          {:else}
            <span class="tp-optional">可选 · 多选</span>
          {/if}
        </div>

        <form class="tp-create" onsubmit={onQuickCreatePlaylist}>
          <input
            class="field-input"
            placeholder="快速新建歌单..."
            maxlength="100"
            bind:value={newPlaylistName}
            disabled={creatingPlaylist}
          />
          <button
            type="submit"
            class="btn btn-secondary btn-sm"
            disabled={creatingPlaylist || !newPlaylistName.trim()}
          >
            <Plus size={14} />
            <span>新建</span>
          </button>
        </form>

        <div class="tp-list">
          {#if playlists.list.length === 0}
            <p class="tp-empty">暂无歌单，可在上方快速新建。</p>
          {:else}
            {#each playlists.list as pl (pl.id)}
              {@const checked = targetPlaylistIds.has(pl.id)}
              <button
                type="button"
                class="tp-row"
                class:checked
                onclick={() => toggleTargetPlaylist(pl.id)}
              >
                <span class="check-box" class:checked>
                  {#if checked}
                    <Check size={13} strokeWidth={2.5} />
                  {/if}
                </span>
                <span class="tp-name">{pl.name}</span>
                <span class="tp-count">{pl.trackCount} 首</span>
              </button>
            {/each}
          {/if}
        </div>
      </div>
    </section>

    <section class="upload-right glass-card">
      <div class="queue-header">
        <span>待上传队列 ({items.length})</span>
        {#if targetPlaylistIds.size > 0 && items.length > 0}
          <span class="queue-hint">上传完成后将自动加入 {targetPlaylistIds.size} 个歌单</span>
        {/if}
      </div>

      {#if items.length === 0}
        <div class="empty-state queue-empty">
          <Music2 size={38} />
          <h3>还没有选择音频文件</h3>
          <p>在左侧拖拽或选择文件后，这里会自动展示解析出的标题、歌手、专辑、内嵌封面与歌词信息。</p>
        </div>
      {:else}
        <div class="queue-list">
          {#each items as item (item.id)}
            <div class="upload-card">
              <div class="card-top">
                <div class="thumb">
                  {#if item.coverPreviewUrl}
                    <img src={item.coverPreviewUrl} alt={item.title} />
                  {:else}
                    <Music2 size={22} />
                  {/if}
                </div>

                <div class="file-head">
                  <div class="file-name">{item.file.name}</div>
                  <div class="file-meta">
                    <span>{formatBytes(item.file.size)}</span>
                    <span>·</span>
                    <span>{item.ext.toUpperCase()}</span>
                    {#if item.duration > 0}
                      <span>·</span>
                      <span>{formatTime(item.duration)}</span>
                    {/if}
                    {#if item.bitrate > 0}
                      <span>·</span>
                      <span>{item.bitrate} kbps</span>
                    {/if}
                  </div>
                </div>

                <div class="card-status">
                  {#if item.status === 'parsing'}
                    <span class="badge">解析中...</span>
                  {:else if item.status === 'ready'}
                    <span class="badge badge-accent">待上传</span>
                  {:else if item.status === 'uploading'}
                    <span class="badge badge-warning">{item.message || '上传中...'}</span>
                  {:else if item.status === 'done'}
                    <span class="badge badge-success">
                      <CheckCircle2 size={13} /> {item.message || '已入库'}
                    </span>
                  {:else if item.status === 'conflict'}
                    <span class="badge badge-warning">
                      <AlertCircle size={13} /> 已存在
                    </span>
                  {:else}
                    <span class="badge badge-danger">
                      <AlertCircle size={13} /> 失败
                    </span>
                  {/if}

                  <button
                    type="button"
                    class="icon-btn"
                    disabled={item.status === 'uploading'}
                    onclick={() => removeItem(item.id)}
                    title="移除"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {#if item.message && (item.status === 'error' || item.status === 'conflict')}
                <div class="status-note">{item.message}</div>
              {/if}

              {#if item.status !== 'parsing'}
                <div class="edit-grid">
                  <label class="mini-field">
                    <span>标题 *</span>
                    <input
                      class="field-input"
                      bind:value={item.title}
                      disabled={item.status === 'uploading' || item.status === 'done'}
                    />
                  </label>
                  <label class="mini-field">
                    <span>歌手</span>
                    <input
                      class="field-input"
                      bind:value={item.artist}
                      placeholder="可选"
                      disabled={item.status === 'uploading' || item.status === 'done'}
                    />
                  </label>
                  <label class="mini-field">
                    <span>专辑</span>
                    <input
                      class="field-input"
                      bind:value={item.album}
                      placeholder="可选"
                      disabled={item.status === 'uploading' || item.status === 'done'}
                    />
                  </label>
                </div>

                <div class="card-footer">
                  <div class="lyrics-controls">
                    <label class="btn btn-secondary btn-sm">
                      <FileText size={14} />
                      <span>
                        {#if item.lyricsFile}
                          外部歌词：{item.lyricsFile.name}
                        {:else if item.embeddedLyrics}
                          已有歌词（点击替换）
                        {:else}
                          附加 LRC 歌词
                        {/if}
                      </span>
                      <input
                        type="file"
                        accept=".lrc,.txt,text/plain"
                        hidden
                        disabled={item.status === 'uploading' || item.status === 'done'}
                        onchange={(e) => attachLyrics(item, e)}
                      />
                    </label>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      disabled={item.status === 'uploading' || item.status === 'done'}
                      onclick={() => (searchingLyricsItemId = item.id)}
                    >
                      <Search size={14} />
                      <span>在线搜词</span>
                    </button>
                    {#if item.embeddedLyrics && !item.lyricsFile && item.status !== 'uploading' && item.status !== 'done'}
                      <span class="badge badge-accent">已配歌词</span>
                    {/if}
                  </div>

                  {#if item.status === 'ready' || item.status === 'error'}
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      onclick={() => uploadSingle(item)}
                    >
                      <Upload size={14} />
                      <span>上传此曲</span>
                    </button>
                  {:else if item.status === 'conflict' && targetPlaylistIds.size > 0}
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      onclick={() => addConflictToPlaylists(item)}
                    >
                      <ListMusic size={14} />
                      <span>仅加入所选歌单</span>
                    </button>
                  {/if}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </section>
  </div>
</div>

{#if searchingLyricsItem}
  <LyricsSearchModal
    initialTitle={searchingLyricsItem.title}
    initialArtist={searchingLyricsItem.artist}
    duration={searchingLyricsItem.duration}
    applyLabel="填入待上传曲目"
    onApply={(lrcText) => {
      const target = items.find((i) => i.id === searchingLyricsItemId)
      if (target) {
        target.embeddedLyrics = lrcText
        target.lyricsFile = undefined
        toast.success(`已为《${target.title}》匹配在线歌词`)
      }
    }}
    onClose={() => (searchingLyricsItemId = null)}
  />
{/if}

<style>
  .upload-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .header-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .upload-columns {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(320px, 400px) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 18px;
  }

  .upload-left {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-height: 0;
    height: 100%;
  }

  .dropzone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 30px 20px;
    border: 2px dashed rgba(79, 70, 229, 0.28);
    cursor: pointer;
    flex-shrink: 0;
    transition:
      border-color 0.16s ease,
      background 0.16s ease;
    text-align: center;
  }

  .dropzone:hover,
  .dropzone.dragging {
    border-color: var(--accent);
    background: var(--glass-bg-strong);
  }

  .drop-icon {
    width: 56px;
    height: 56px;
    border-radius: 16px;
    background: var(--accent-soft);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .drop-title {
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .drop-sub {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.5;
  }

  .target-playlists {
    flex: 1;
    min-height: 0;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    overflow: hidden;
  }

  .tp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
  }

  .tp-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
  }

  .tp-optional {
    font-size: 12px;
    color: var(--text-muted);
  }

  .tp-create {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  .tp-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-right: 2px;
  }

  .tp-empty {
    margin: 12px 0;
    font-size: 13px;
    color: var(--text-muted);
    text-align: center;
  }

  .tp-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    text-align: left;
    transition: background 0.14s ease;
  }

  .tp-row:hover {
    background: rgba(15, 23, 42, 0.04);
  }

  .tp-row.checked {
    background: var(--accent-soft);
  }

  .check-box {
    width: 19px;
    height: 19px;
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

  .tp-name {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tp-count {
    font-size: 12px;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .upload-right {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 16px;
    gap: 12px;
  }

  .queue-header {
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

  .queue-hint {
    font-size: 12px;
    font-weight: 500;
    color: var(--accent);
  }

  .queue-empty {
    margin: auto;
  }

  .queue-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-right: 4px;
  }

  .upload-card {
    padding: 14px 16px;
    border-radius: 14px;
    background: var(--surface-subtle);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .card-top {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .thumb {
    width: 50px;
    height: 50px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--accent-soft);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .file-head {
    flex: 1;
    min-width: 0;
  }

  .file-name {
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .file-meta {
    display: flex;
    gap: 6px;
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 3px;
    flex-wrap: wrap;
  }

  .card-status {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .status-note {
    font-size: 12px;
    color: var(--warning);
    padding: 6px 10px;
    border-radius: 8px;
    background: var(--warning-soft);
  }

  .edit-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .mini-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .card-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .lyrics-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .btn-sm {
    padding: 7px 12px;
    font-size: 13px;
  }

  @media (max-width: 980px) {
    .upload-view {
      height: auto;
    }

    .upload-columns {
      grid-template-columns: 1fr;
      grid-template-rows: auto auto;
    }

    .upload-left,
    .upload-right,
    .target-playlists {
      height: auto;
      overflow: visible;
    }

    .tp-list {
      max-height: 220px;
    }

    .queue-list {
      overflow: visible;
      padding-right: 0;
    }
  }

  @media (max-width: 720px) {
    .edit-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
