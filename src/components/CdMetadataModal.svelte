<script lang="ts">
  import {
    Check,
    Disc3,
    Image as ImageIcon,
    Loader2,
    Pencil,
    Search,
    Sparkles,
    Trash2,
    Upload,
    X,
  } from 'lucide-svelte'
  import { onDestroy } from 'svelte'
  import { coverUrl } from '../lib/api'
  import { getFileExt } from '../lib/audio-meta'
  import { formatTime } from '../lib/format'
  import { createOverlayDismiss } from '../lib/modal'
  import {
    fetchCdReleaseDetail,
    fetchOnlineCdCover,
    lookupCdByDiscId,
    searchCdReleases,
  } from '../lib/online-cd'
  import type {
    CdReleaseCandidate,
    CdReleaseDetail,
    FetchedOnlineCover,
  } from '../lib/online-cd'
  import { player } from '../lib/stores/player.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import type { CdStatus } from '../lib/types'

  interface Props {
    cd: CdStatus
    onClose: () => void
  }

  let { cd, onClose }: Props = $props()

  const overlayDismiss = createOverlayDismiss(() => onClose())

  let activeTab = $state<'search' | 'manual'>('search')

  // Online search state
  let query = $state('')
  let searching = $state(false)
  let searchError = $state<string | null>(null)
  let candidates = $state<CdReleaseCandidate[]>([])
  let selectedReleaseId = $state<string | null>(null)
  let releaseDetail = $state<CdReleaseDetail | null>(null)
  let detailLoading = $state(false)
  let detailError = $state<string | null>(null)
  let selectedMediumIdx = $state(0)
  let fetchedCover = $state<FetchedOnlineCover | null>(null)
  let coverLoading = $state(false)
  let coverBusy = $state(false)
  let searchAbort: AbortController | null = null
  let detailAbort: AbortController | null = null
  let coverAbort: AbortController | null = null

  function replaceFetchedCover(next: FetchedOnlineCover | null): void {
    if (fetchedCover?.previewUrl) {
      URL.revokeObjectURL(fetchedCover.previewUrl)
    }
    fetchedCover = next
  }

  // Manual editor state
  let albumDraft = $state('')
  let artistDraft = $state('')
  let trackDrafts = $state<
    Array<{ track: number; title: string; artist: string; duration: number }>
  >([])
  let draftSource = $state('manual')
  let saving = $state(false)

  $effect(() => {
    albumDraft = cd.album ?? ''
    artistDraft = cd.artist ?? ''
    trackDrafts = cd.tracks.map((t) => ({
      track: t.track,
      title: t.title ?? `Track ${t.track}`,
      artist: t.artist ?? cd.artist ?? '',
      duration: t.duration,
    }))
    if (!query && (cd.album || cd.artist)) {
      query = [cd.album, cd.artist].filter(Boolean).join(' ')
    }
  })

  let physicalTrackCount = $derived(cd.tracks.length)
  let activeMedium = $derived(
    releaseDetail?.media[selectedMediumIdx] ?? releaseDetail?.media[0] ?? null,
  )
  let savedCoverUrl = $derived(coverUrl(player.cdStatus.cover ?? cd.cover))

  async function runSearch(e?: SubmitEvent): Promise<void> {
    e?.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return

    searchAbort?.abort()
    const ctrl = new AbortController()
    searchAbort = ctrl

    searching = true
    searchError = null
    try {
      const list = await searchCdReleases(trimmed, physicalTrackCount, ctrl.signal)
      if (ctrl.signal.aborted) return
      candidates = list
      if (list.length > 0) {
        void selectRelease(list[0].id)
      } else {
        selectedReleaseId = null
        releaseDetail = null
      }
    } catch (err) {
      if (ctrl.signal.aborted) return
      candidates = []
      selectedReleaseId = null
      releaseDetail = null
      searchError = err instanceof Error ? err.message : '搜索失败'
    } finally {
      if (!ctrl.signal.aborted) {
        searching = false
      }
    }
  }

  async function runDiscIdLookup(): Promise<void> {
    if (!cd.discId) return
    searchAbort?.abort()
    const ctrl = new AbortController()
    searchAbort = ctrl

    searching = true
    searchError = null
    try {
      const list = await lookupCdByDiscId(cd.discId, ctrl.signal)
      if (ctrl.signal.aborted) return
      candidates = list
      if (list.length > 0) {
        void selectRelease(list[0].id)
      } else {
        selectedReleaseId = null
        releaseDetail = null
        searchError = 'MusicBrainz 未收录此 DiscID，请输入专辑名或歌手进行关键词搜索'
      }
    } catch (err) {
      if (ctrl.signal.aborted) return
      candidates = []
      selectedReleaseId = null
      releaseDetail = null
      searchError = err instanceof Error ? err.message : 'DiscID 查询失败'
    } finally {
      if (!ctrl.signal.aborted) {
        searching = false
      }
    }
  }

  async function selectRelease(id: string): Promise<void> {
    selectedReleaseId = id
    detailAbort?.abort()
    coverAbort?.abort()
    const ctrl = new AbortController()
    detailAbort = ctrl

    detailLoading = true
    detailError = null
    releaseDetail = null
    replaceFetchedCover(null)
    try {
      const detail = await fetchCdReleaseDetail(id, ctrl.signal)
      if (ctrl.signal.aborted) return
      releaseDetail = detail
      const matchingIdx = detail.media.findIndex(
        (m) => m.tracks.length === physicalTrackCount,
      )
      selectedMediumIdx = matchingIdx >= 0 ? matchingIdx : 0

      // Fetch cover in background from Cover Art Archive -> iTunes
      const cCtrl = new AbortController()
      coverAbort = cCtrl
      coverLoading = true
      void fetchOnlineCdCover(
        {
          releaseId: detail.id,
          releaseGroupId: detail.releaseGroupId,
          album: detail.title,
          artist: detail.artist,
        },
        cCtrl.signal,
      )
        .then((cov) => {
          if (!cCtrl.signal.aborted) {
            replaceFetchedCover(cov)
          } else if (cov?.previewUrl) {
            URL.revokeObjectURL(cov.previewUrl)
          }
        })
        .finally(() => {
          if (!cCtrl.signal.aborted) coverLoading = false
        })
    } catch (err) {
      if (!ctrl.signal.aborted) {
        detailError = err instanceof Error ? err.message : '加载专辑音轨失败'
      }
    } finally {
      if (!ctrl.signal.aborted) {
        detailLoading = false
      }
    }
  }

  function loadReleaseIntoEditor(): void {
    if (!releaseDetail || !activeMedium) return
    albumDraft = releaseDetail.title
    artistDraft = releaseDetail.artist
    trackDrafts = cd.tracks.map((pt, idx) => {
      const matched =
        activeMedium.tracks.find((mt) => mt.track === pt.track) ??
        activeMedium.tracks[idx]
      return {
        track: pt.track,
        title: matched?.title || `Track ${pt.track}`,
        artist: matched?.artist || releaseDetail!.artist || '',
        duration: pt.duration,
      }
    })
    draftSource = 'musicbrainz_search'
    activeTab = 'manual'
    toast.info('已载入专辑信息，可按需微调后保存')
  }

  async function applyReleaseDirectly(): Promise<void> {
    if (!releaseDetail || !activeMedium) return
    saving = true
    try {
      await player.saveCdMeta({
        device: cd.activeDevice ?? undefined,
        album: releaseDetail.title || null,
        artist: releaseDetail.artist || null,
        metadataSource: 'musicbrainz_search',
        tracks: cd.tracks.map((pt, idx) => {
          const matched =
            activeMedium.tracks.find((mt) => mt.track === pt.track) ??
            activeMedium.tracks[idx]
          return {
            track: pt.track,
            title: matched?.title || `Track ${pt.track}`,
            artist: matched?.artist || releaseDetail!.artist || null,
          }
        }),
      })
      if (fetchedCover) {
        await player.setCdCover(
          fetchedCover.blob,
          fetchedCover.ext,
          cd.activeDevice ?? undefined,
        )
      }
      toast.success(`已保存光盘元数据《${releaseDetail.title}》`)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存光盘元数据失败')
    } finally {
      saving = false
    }
  }

  function fillArtistToAllTracks(): void {
    const val = artistDraft.trim()
    trackDrafts = trackDrafts.map((t) => ({ ...t, artist: val }))
  }

  async function fetchManualOnlineCover(): Promise<void> {
    if (!albumDraft.trim() && !artistDraft.trim()) {
      toast.error('请先填写专辑名或艺术家')
      return
    }
    coverAbort?.abort()
    const ctrl = new AbortController()
    coverAbort = ctrl
    coverLoading = true
    try {
      const cov = await fetchOnlineCdCover(
        { album: albumDraft.trim(), artist: artistDraft.trim() },
        ctrl.signal,
      )
      if (ctrl.signal.aborted) return
      if (cov) {
        replaceFetchedCover(cov)
        toast.success(
          `已匹配到封面（${cov.source === 'coverartarchive' ? 'Cover Art Archive' : 'iTunes'}），点击「保存到服务端」生效`,
        )
      } else {
        toast.info('未在线找到匹配封面，可尝试上传本地图片')
      }
    } finally {
      if (!ctrl.signal.aborted) coverLoading = false
    }
  }

  async function onManualCoverPick(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    coverBusy = true
    try {
      const ext = getFileExt(file.name, 'jpg')
      await player.setCdCover(file, ext, cd.activeDevice ?? undefined)
      replaceFetchedCover(null)
      toast.success('光盘封面已上传')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传封面失败')
    } finally {
      coverBusy = false
    }
  }

  async function onRemoveSavedCover(): Promise<void> {
    coverBusy = true
    try {
      await player.clearCdCover(cd.activeDevice ?? undefined)
      replaceFetchedCover(null)
      toast.success('已移除光盘封面')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '移除封面失败')
    } finally {
      coverBusy = false
    }
  }

  async function saveManual(e: SubmitEvent): Promise<void> {
    e.preventDefault()
    saving = true
    try {
      await player.saveCdMeta({
        device: cd.activeDevice ?? undefined,
        album: albumDraft.trim() ? albumDraft.trim() : null,
        artist: artistDraft.trim() ? artistDraft.trim() : null,
        metadataSource: draftSource,
        tracks: trackDrafts.map((t) => ({
          track: t.track,
          title: t.title.trim() || `Track ${t.track}`,
          artist: t.artist.trim() ? t.artist.trim() : null,
        })),
      })
      if (fetchedCover) {
        await player.setCdCover(
          fetchedCover.blob,
          fetchedCover.ext,
          cd.activeDevice ?? undefined,
        )
      }
      toast.success('光盘元数据已保存到本地缓存')
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
    } finally {
      saving = false
    }
  }

  onDestroy(() => {
    searchAbort?.abort()
    detailAbort?.abort()
    coverAbort?.abort()
    replaceFetchedCover(null)
  })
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
        <h3>光盘元数据匹配与编辑</h3>
        <p class="modal-sub">
          当前光盘共 {physicalTrackCount} 个音轨 · 保存后按 DiscID 持久化缓存，下次插盘自动识别
        </p>
      </div>
      <button type="button" class="icon-btn" onclick={onClose} aria-label="关闭">
        <X size={18} />
      </button>
    </div>

    <div class="tab-bar">
      <button
        type="button"
        class="tab-btn"
        class:active={activeTab === 'search'}
        onclick={() => (activeTab = 'search')}
      >
        <Search size={15} />
        <span>在线关键词搜盘（MusicBrainz）</span>
      </button>
      <button
        type="button"
        class="tab-btn"
        class:active={activeTab === 'manual'}
        onclick={() => (activeTab = 'manual')}
      >
        <Pencil size={15} />
        <span>手动编辑信息</span>
      </button>
    </div>

    {#if activeTab === 'search'}
      <form class="search-bar" onsubmit={runSearch}>
        <div class="search-input-wrap">
          <Search size={16} />
          <input
            type="search"
            placeholder="输入专辑名、歌手或唱片编号（例如：十一月的萧邦 周杰伦）..."
            bind:value={query}
          />
        </div>
        <button
          type="submit"
          class="btn btn-primary"
          disabled={searching || !query.trim()}
        >
          {#if searching}
            <Loader2 size={15} class="spin" />
            <span>搜索中...</span>
          {:else}
            <Search size={15} />
            <span>搜索专辑</span>
          {/if}
        </button>
        {#if cd.discId}
          <button
            type="button"
            class="btn btn-secondary"
            disabled={searching}
            onclick={runDiscIdLookup}
            title="尝试用当前光盘的 DiscID 在 MusicBrainz 精准匹配"
          >
            <Disc3 size={15} />
            <span>按 DiscID 匹配</span>
          </button>
        {/if}
      </form>

      <div class="search-body">
        <div class="results-col">
          {#if searching && candidates.length === 0}
            <div class="col-empty">
              <Loader2 size={24} class="spin" />
              <p>正在搜索 MusicBrainz 专辑库...</p>
            </div>
          {:else if searchError}
            <div class="col-empty error">
              <p>{searchError}</p>
            </div>
          {:else if candidates.length === 0}
            <div class="col-empty">
              <Disc3 size={30} />
              <p>输入专辑名或歌手开始搜索；若冷门光盘查不到，可切换到「手动编辑信息」。</p>
            </div>
          {:else}
            <div class="results-list">
              {#each candidates as item (item.id)}
                {@const active = selectedReleaseId === item.id}
                {@const trackCountMatches = item.mediaTrackCounts.includes(physicalTrackCount)}
                <button
                  type="button"
                  class="result-row"
                  class:active
                  onclick={() => selectRelease(item.id)}
                >
                  <div class="r-title">{item.title}</div>
                  <div class="r-sub">{item.artist}</div>
                  <div class="r-badges">
                    {#if trackCountMatches}
                      <span class="badge badge-success">音轨数匹配 ({physicalTrackCount})</span>
                    {:else if item.totalTracks > 0}
                      <span class="badge">{item.totalTracks} 轨</span>
                    {/if}
                    {#if item.date}
                      <span class="badge">{item.date.slice(0, 4)}</span>
                    {/if}
                    {#if item.country}
                      <span class="badge">{item.country}</span>
                    {/if}
                  </div>
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <div class="preview-col">
          {#if detailLoading}
            <div class="col-empty">
              <Loader2 size={24} class="spin" />
              <p>正在获取专辑音轨列表...</p>
            </div>
          {:else if detailError && selectedReleaseId}
            <div class="col-empty error">
              <p>{detailError}</p>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                onclick={() => selectRelease(selectedReleaseId!)}
              >
                重试加载音轨
              </button>
            </div>
          {:else if !releaseDetail || !activeMedium}
            <div class="col-empty">
              <Sparkles size={26} />
              <p>选择左侧专辑即可预览音轨详情，支持一键应用或载入编辑器微调。</p>
            </div>
          {:else}
            <div class="preview-head">
              <div class="preview-head-left">
                <div class="preview-cover-thumb">
                  {#if fetchedCover}
                    <img src={fetchedCover.previewUrl} alt={releaseDetail.title} />
                  {:else if coverLoading}
                    <Loader2 size={18} class="spin" />
                  {:else}
                    <Disc3 size={22} />
                  {/if}
                </div>
                <div>
                  <div class="preview-title">{releaseDetail.title}</div>
                  <div class="preview-sub">
                    {releaseDetail.artist} · 本碟 {activeMedium.tracks.length} 轨（物理光盘 {physicalTrackCount} 轨）
                    {#if fetchedCover}
                      · 已获取封面（{fetchedCover.source === 'coverartarchive'
                        ? 'CAA'
                        : 'iTunes'}）
                    {/if}
                  </div>
                </div>
              </div>
              {#if releaseDetail.media.length > 1}
                <select
                  class="field-select disc-select"
                  value={selectedMediumIdx}
                  onchange={(e) =>
                    (selectedMediumIdx = Number(
                      (e.currentTarget as HTMLSelectElement).value,
                    ))}
                >
                  {#each releaseDetail.media as m, idx (m.position)}
                    <option value={idx}>
                      Disc {m.position} ({m.tracks.length} 轨)
                    </option>
                  {/each}
                </select>
              {/if}
            </div>

            <div class="preview-tracks">
              {#each activeMedium.tracks as tr (tr.track)}
                <div class="pt-row">
                  <span class="pt-num">{String(tr.track).padStart(2, '0')}</span>
                  <div class="pt-info">
                    <div class="pt-title">{tr.title}</div>
                    {#if tr.artist && tr.artist !== releaseDetail.artist}
                      <div class="pt-artist">{tr.artist}</div>
                    {/if}
                  </div>
                  <span class="pt-dur">{formatTime(tr.duration)}</span>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" onclick={onClose}>
          取消
        </button>
        <div class="footer-right">
          <button
            type="button"
            class="btn btn-secondary"
            disabled={!releaseDetail || !activeMedium || saving}
            onclick={loadReleaseIntoEditor}
          >
            <Pencil size={15} />
            <span>载入编辑器微调</span>
          </button>
          <button
            type="button"
            class="btn btn-primary"
            disabled={!releaseDetail || !activeMedium || saving}
            onclick={applyReleaseDirectly}
          >
            <Check size={15} />
            <span>{saving ? '保存中...' : '直接保存应用'}</span>
          </button>
        </div>
      </div>
    {:else}
      <form class="manual-form" onsubmit={saveManual}>
        <div class="manual-cover-bar">
          <div class="manual-cover-thumb">
            {#if fetchedCover}
              <img src={fetchedCover.previewUrl} alt="封面预览" />
            {:else if savedCoverUrl}
              <img src={savedCoverUrl} alt="当前光盘封面" />
            {:else}
              <ImageIcon size={24} />
            {/if}
          </div>
          <div class="manual-cover-actions">
            <div class="manual-cover-title">光盘专辑封面</div>
            <div class="cover-btn-row">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                disabled={coverLoading || coverBusy}
                onclick={fetchManualOnlineCover}
              >
                <Search size={14} />
                <span>{coverLoading ? '匹配中...' : '在线匹配封面'}</span>
              </button>
              <label class="btn btn-secondary btn-sm">
                <Upload size={14} />
                <span>{coverBusy ? '上传中...' : '上传本地图片'}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={coverBusy}
                  onchange={onManualCoverPick}
                />
              </label>
              {#if savedCoverUrl || fetchedCover}
                <button
                  type="button"
                  class="btn btn-danger btn-sm"
                  disabled={coverBusy}
                  onclick={onRemoveSavedCover}
                >
                  <Trash2 size={14} />
                  <span>移除</span>
                </button>
              {/if}
            </div>
          </div>
        </div>

        <div class="manual-top">
          <label class="field">
            <span>专辑名称</span>
            <input
              class="field-input"
              placeholder="输入专辑名称..."
              bind:value={albumDraft}
              oninput={() => (draftSource = 'manual')}
            />
          </label>
          <label class="field">
            <span>专辑艺术家</span>
            <div class="artist-row">
              <input
                class="field-input"
                placeholder="输入歌手 / 乐队..."
                bind:value={artistDraft}
                oninput={() => (draftSource = 'manual')}
              />
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                onclick={fillArtistToAllTracks}
                title="将专辑艺术家批量填入下方所有音轨"
              >
                填充全部音轨
              </button>
            </div>
          </label>
        </div>

        <div class="manual-tracks-head">
          <span>音轨名称与艺术家（共 {trackDrafts.length} 轨）</span>
        </div>

        <div class="manual-tracks">
          {#each trackDrafts as item (item.track)}
            <div class="mt-row">
              <span class="mt-num">{String(item.track).padStart(2, '0')}</span>
              <input
                class="field-input"
                placeholder={`Track ${item.track}`}
                bind:value={item.title}
                oninput={() => (draftSource = 'manual')}
                required
              />
              <input
                class="field-input"
                placeholder="音轨艺术家（可选）"
                bind:value={item.artist}
                oninput={() => (draftSource = 'manual')}
              />
              <span class="mt-dur">{formatTime(item.duration)}</span>
            </div>
          {/each}
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick={onClose}>
            取消
          </button>
          <button type="submit" class="btn btn-primary" disabled={saving}>
            <Check size={15} />
            <span>{saving ? '保存中...' : '保存到服务端'}</span>
          </button>
        </div>
      </form>
    {/if}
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
    z-index: 75;
  }

  .modal-card {
    width: min(940px, 100%);
    height: min(700px, calc(100vh - 36px));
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
    padding: 16px 20px 12px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .modal-header h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
  }

  .modal-sub {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  .tab-bar {
    display: flex;
    gap: 8px;
    padding: 10px 20px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .tab-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 8px 14px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);
    transition:
      background 0.14s ease,
      color 0.14s ease;
  }

  .tab-btn:hover {
    background: rgba(15, 23, 42, 0.05);
  }

  .tab-btn.active {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .search-bar {
    display: flex;
    gap: 10px;
    padding: 12px 20px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .search-input-wrap {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    height: 40px;
    border-radius: var(--radius-sm);
    background: var(--surface-input);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .search-input-wrap:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }

  .search-input-wrap input {
    border: none;
    outline: none;
    background: transparent;
    width: 100%;
    font-size: 14px;
    color: var(--text-primary);
  }

  .search-body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
    overflow: hidden;
  }

  .results-col {
    border-right: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .results-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .result-row {
    padding: 10px 12px;
    border-radius: 12px;
    text-align: left;
    border: 1px solid transparent;
    background: rgba(15, 23, 42, 0.02);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .result-row:hover {
    background: rgba(15, 23, 42, 0.05);
  }

  .result-row.active {
    background: var(--accent-soft);
    border-color: rgba(79, 70, 229, 0.28);
  }

  .r-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .r-sub {
    font-size: 12px;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .r-badges {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
    margin-top: 2px;
  }

  .preview-col {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    background: var(--surface-preview);
  }

  .preview-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .preview-head-left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .preview-cover-thumb {
    width: 52px;
    height: 52px;
    border-radius: 10px;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--accent-soft);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-subtle);
  }

  .preview-cover-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .manual-cover-bar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 20px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .manual-cover-thumb {
    width: 64px;
    height: 64px;
    border-radius: 12px;
    overflow: hidden;
    flex-shrink: 0;
    background: var(--accent-soft);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-subtle);
  }

  .manual-cover-thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .manual-cover-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .manual-cover-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .cover-btn-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .preview-title {
    font-size: 14px;
    font-weight: 700;
  }

  .preview-sub {
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .disc-select {
    width: auto;
    min-width: 120px;
  }

  .preview-tracks {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .pt-row {
    display: grid;
    grid-template-columns: 30px minmax(0, 1fr) 52px;
    align-items: center;
    gap: 10px;
    padding: 7px 8px;
    border-radius: 8px;
    background: var(--surface-subtle);
  }

  .pt-num,
  .pt-dur {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .pt-dur {
    text-align: right;
  }

  .pt-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pt-artist {
    font-size: 12px;
    color: var(--text-muted);
  }

  .col-empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 10px;
    padding: 24px;
    color: var(--text-muted);
    font-size: 13px;
  }

  .col-empty.error {
    color: var(--danger);
  }

  .col-empty p {
    margin: 0;
    max-width: 300px;
    line-height: 1.5;
  }

  .manual-form {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .manual-top {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 14px;
    padding: 14px 20px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .artist-row {
    display: flex;
    gap: 8px;
  }

  .btn-sm {
    padding: 7px 12px;
    font-size: 12px;
  }

  .manual-tracks-head {
    padding: 10px 20px 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .manual-tracks {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 6px 20px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .mt-row {
    display: grid;
    grid-template-columns: 28px minmax(0, 1.4fr) minmax(0, 1fr) 50px;
    align-items: center;
    gap: 10px;
  }

  .mt-num,
  .mt-dur {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .mt-dur {
    text-align: right;
  }

  .modal-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 20px;
    border-top: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .footer-right {
    display: flex;
    gap: 8px;
  }

  @media (max-width: 760px) {
    .search-body {
      grid-template-columns: 1fr;
      grid-template-rows: 42% 58%;
    }

    .results-col {
      border-right: none;
      border-bottom: 1px solid var(--border-subtle);
    }

    .manual-top,
    .mt-row {
      grid-template-columns: 1fr;
    }
  }
</style>
