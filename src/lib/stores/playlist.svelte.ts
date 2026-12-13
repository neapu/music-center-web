import {
  addTracksToPlaylist,
  createPlaylist,
  deletePlaylist,
  fetchPlaylistDetail,
  fetchPlaylists,
  removeTrackFromPlaylist,
  reorderPlaylistTracks,
  updatePlaylist,
} from '../api'
import type {
  MusicInfo,
  PlaylistCreateInput,
  PlaylistDetail,
  PlaylistSummary,
  PlaylistUpdateInput,
} from '../types'
import { toast } from './toast.svelte'

function toSummary(detail: PlaylistDetail): PlaylistSummary {
  const summary: PlaylistSummary = {
    id: detail.id,
    name: detail.name,
    trackCount: detail.trackCount,
    trackHashes: detail.trackHashes,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  }
  if (detail.description !== undefined) summary.description = detail.description
  if (detail.cover !== undefined) summary.cover = detail.cover
  return summary
}

class PlaylistStore {
  list = $state<PlaylistSummary[]>([])
  loading = $state(false)
  selectedId = $state<string | null>(null)
  currentDetail = $state<PlaylistDetail | null>(null)
  detailLoading = $state(false)

  private upsertSummary(detail: PlaylistDetail): void {
    const summary = toSummary(detail)
    const idx = this.list.findIndex((p) => p.id === summary.id)
    if (idx >= 0) {
      const next = [...this.list]
      next[idx] = summary
      this.list = next
    } else {
      this.list = [summary, ...this.list]
    }
    if (this.selectedId === detail.id) {
      this.currentDetail = detail
    }
  }

  getPlaylistsForTrack(hash: string): PlaylistSummary[] {
    return this.list.filter((p) => p.trackHashes.includes(hash))
  }

  async load(silent = false): Promise<void> {
    if (!silent) this.loading = true
    try {
      this.list = await fetchPlaylists()
      if (this.selectedId) {
        if (this.list.some((p) => p.id === this.selectedId)) {
          await this.select(this.selectedId, true)
        } else {
          this.selectedId = this.list[0]?.id ?? null
          if (this.selectedId) {
            await this.select(this.selectedId, true)
          } else {
            this.currentDetail = null
          }
        }
      } else if (this.list.length > 0) {
        await this.select(this.list[0].id, true)
      }
    } catch (err) {
      if (!silent) {
        toast.error(err instanceof Error ? err.message : '加载歌单失败')
      }
    } finally {
      this.loading = false
    }
  }

  async select(id: string, silent = false): Promise<void> {
    this.selectedId = id
    if (!silent) this.detailLoading = true
    try {
      const detail = await fetchPlaylistDetail(id)
      if (this.selectedId === id) {
        this.currentDetail = detail
      }
      this.upsertSummary(detail)
    } catch (err) {
      if (!silent) {
        toast.error(err instanceof Error ? err.message : '加载歌单详情失败')
      }
    } finally {
      this.detailLoading = false
    }
  }

  applyPlaylistUpsert(detail: PlaylistDetail): void {
    const wasEmpty = this.list.length === 0
    this.upsertSummary(detail)
    if (wasEmpty && !this.selectedId) {
      this.selectedId = detail.id
      this.currentDetail = detail
    }
  }

  applyPlaylistDeleted(id: string): void {
    const exists = this.list.some((p) => p.id === id)
    if (exists) {
      this.list = this.list.filter((p) => p.id !== id)
    }
    if (this.selectedId === id) {
      this.selectedId = this.list[0]?.id ?? null
      if (this.selectedId) {
        void this.select(this.selectedId, true)
      } else {
        this.currentDetail = null
      }
    }
  }

  applyMusicUpdated(track: MusicInfo): void {
    if (!this.currentDetail) return
    const idx = this.currentDetail.tracks.findIndex((t) => t.hash === track.hash)
    if (idx < 0) return
    const nextTracks = [...this.currentDetail.tracks]
    nextTracks[idx] = track
    this.currentDetail = {
      ...this.currentDetail,
      tracks: nextTracks,
    }
  }

  async create(input: PlaylistCreateInput): Promise<PlaylistDetail> {
    const created = await createPlaylist(input)
    this.upsertSummary(created)
    this.selectedId = created.id
    this.currentDetail = created
    return created
  }

  async update(
    id: string,
    patch: PlaylistUpdateInput,
  ): Promise<PlaylistDetail> {
    const updated = await updatePlaylist(id, patch)
    this.upsertSummary(updated)
    return updated
  }

  async remove(id: string): Promise<void> {
    await deletePlaylist(id)
    this.list = this.list.filter((p) => p.id !== id)
    if (this.selectedId === id) {
      this.selectedId = this.list[0]?.id ?? null
      if (this.selectedId) {
        await this.select(this.selectedId, true)
      } else {
        this.currentDetail = null
      }
    }
  }

  async addTracks(id: string, hashes: string[]): Promise<PlaylistDetail> {
    const updated = await addTracksToPlaylist(id, hashes)
    this.upsertSummary(updated)
    return updated
  }

  async removeTrack(id: string, hash: string): Promise<PlaylistDetail> {
    const updated = await removeTrackFromPlaylist(id, hash)
    this.upsertSummary(updated)
    return updated
  }

  async toggleTrackInPlaylist(
    playlistId: string,
    hash: string,
  ): Promise<boolean> {
    const summary = this.list.find((p) => p.id === playlistId)
    const exists = summary?.trackHashes.includes(hash) ?? false
    if (exists) {
      await this.removeTrack(playlistId, hash)
      return false
    }
    await this.addTracks(playlistId, [hash])
    return true
  }

  async reorderTracks(id: string, orderedHashes: string[]): Promise<void> {
    const prevDetail =
      this.currentDetail && this.currentDetail.id === id
        ? {
            ...this.currentDetail,
            tracks: [...this.currentDetail.tracks],
            trackHashes: [...this.currentDetail.trackHashes],
          }
        : null

    // Optimistic UI update so drag-and-drop feels instantaneous
    if (prevDetail && this.currentDetail) {
      const trackByHash = new Map<string, MusicInfo>()
      for (const t of prevDetail.tracks) {
        trackByHash.set(t.hash, t)
      }
      const nextTracks = orderedHashes
        .map((h) => trackByHash.get(h))
        .filter((t): t is MusicInfo => Boolean(t))
      this.currentDetail = {
        ...prevDetail,
        tracks: nextTracks,
        trackHashes: nextTracks.map((t) => t.hash),
      }
    }

    try {
      const updated = await reorderPlaylistTracks(id, orderedHashes)
      this.upsertSummary(updated)
    } catch (err) {
      if (prevDetail && this.selectedId === id) {
        this.currentDetail = prevDetail
      }
      toast.error(err instanceof Error ? err.message : '保存曲目顺序失败')
    }
  }
}

export const playlists = new PlaylistStore()
