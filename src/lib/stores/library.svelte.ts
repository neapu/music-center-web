import {
  deleteCover,
  deleteLyrics,
  deleteMusic,
  fetchMusicList,
  patchMusic,
  uploadCover,
  uploadLyrics,
} from '../api'
import type { MusicInfo, MusicMetaPatch } from '../types'
import { playlists } from './playlist.svelte'
import { toast } from './toast.svelte'

export type LibrarySort = 'recent' | 'title' | 'artist' | 'album' | 'duration'

class LibraryStore {
  tracks = $state<MusicInfo[]>([])
  loading = $state(false)
  error = $state<string | null>(null)
  query = $state('')
  sortBy = $state<LibrarySort>('recent')

  byHash = $derived.by(() => {
    const map = new Map<string, MusicInfo>()
    for (const track of this.tracks) {
      map.set(track.hash, track)
    }
    return map
  })

  filteredTracks = $derived.by(() => {
    const q = this.query.trim().toLowerCase()
    const list = q
      ? this.tracks.filter((t) => {
          return (
            t.title.toLowerCase().includes(q) ||
            (t.artist?.toLowerCase().includes(q) ?? false) ||
            (t.album?.toLowerCase().includes(q) ?? false) ||
            t.ext.toLowerCase().includes(q)
          )
        })
      : [...this.tracks]

    if (this.sortBy === 'recent') return list
    if (this.sortBy === 'duration') {
      return list.sort((a, b) => b.duration - a.duration)
    }

    const collator = new Intl.Collator('zh-CN', { sensitivity: 'base' })
    return list.sort((a, b) => {
      if (this.sortBy === 'title') return collator.compare(a.title, b.title)
      if (this.sortBy === 'artist') {
        return collator.compare(a.artist ?? 'zzz', b.artist ?? 'zzz')
      }
      return collator.compare(a.album ?? 'zzz', b.album ?? 'zzz')
    })
  })

  totalDuration = $derived.by(() =>
    this.tracks.reduce((sum, t) => sum + (t.duration || 0), 0),
  )

  async load(silent = false): Promise<void> {
    if (!silent) this.loading = true
    this.error = null
    try {
      this.tracks = await fetchMusicList()
    } catch (err) {
      const msg = err instanceof Error ? err.message : '加载曲库失败'
      this.error = msg
      if (!silent) toast.error(msg)
    } finally {
      this.loading = false
    }
  }

  upsertTrack(track: MusicInfo): void {
    const idx = this.tracks.findIndex((t) => t.hash === track.hash)
    if (idx >= 0) {
      const next = [...this.tracks]
      next[idx] = track
      this.tracks = next
    } else {
      this.tracks = [track, ...this.tracks]
    }
  }

  applyMusicCreated(track: MusicInfo): void {
    this.upsertTrack(track)
  }

  applyMusicUpdated(track: MusicInfo): void {
    this.upsertTrack(track)
  }

  applyMusicDeleted(hash: string): void {
    if (!this.tracks.some((t) => t.hash === hash)) return
    this.tracks = this.tracks.filter((t) => t.hash !== hash)
  }

  async updateMeta(hash: string, patch: MusicMetaPatch): Promise<MusicInfo> {
    const updated = await patchMusic(hash, patch)
    this.upsertTrack(updated)
    return updated
  }

  async setCover(hash: string, blob: Blob, ext: string): Promise<MusicInfo> {
    const updated = await uploadCover(hash, blob, ext)
    this.upsertTrack(updated)
    return updated
  }

  async clearCover(hash: string): Promise<MusicInfo> {
    const updated = await deleteCover(hash)
    this.upsertTrack(updated)
    return updated
  }

  async setLyrics(
    hash: string,
    file: Blob | string,
    ext = 'lrc',
  ): Promise<MusicInfo> {
    const updated = await uploadLyrics(hash, file, ext)
    this.upsertTrack(updated)
    return updated
  }

  async clearLyrics(hash: string): Promise<MusicInfo> {
    const updated = await deleteLyrics(hash)
    this.upsertTrack(updated)
    return updated
  }

  async remove(hash: string): Promise<void> {
    await deleteMusic(hash)
    this.tracks = this.tracks.filter((t) => t.hash !== hash)
    void playlists.load(true)
  }
}

export const library = new LibraryStore()
