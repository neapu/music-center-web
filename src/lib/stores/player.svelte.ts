import {
  deleteCdCover,
  ejectCd,
  fetchCdStatus,
  fetchLyricsText,
  saveCdMetadata,
  uploadCdCover,
} from '../api'
import type { CdMetadataSavePayload } from '../api'
import { parseLrc } from '../lrc'
import type { ParsedLyrics } from '../lrc'
import type {
  CdStatus,
  PlayMode,
  PlayerState,
  WsConnectionStatus,
} from '../types'
import { PlayerWsClient } from '../ws'
import { background } from './background.svelte'
import { library } from './library.svelte'
import { playlists } from './playlist.svelte'
import { toast } from './toast.svelte'

const INITIAL_STATE: PlayerState = {
  status: 'idle',
  source: null,
  mode: 'sequence',
  playlist: [],
  currentIndex: -1,
  currentTrack: null,
  position: 0,
  duration: 0,
  volume: 50,
  muted: false,
}

const INITIAL_CD: CdStatus = {
  connected: false,
  drives: [],
  activeDevice: null,
  hasDisc: false,
  hasAudio: false,
  discId: null,
  tracks: [],
}

const CD_LYRICS_STORAGE_KEY = 'music-center.cd-lyrics.v1'

function loadCdLyricsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CD_LYRICS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, string>
      }
    }
  } catch {
    // ignore storage errors
  }
  return {}
}

function saveCdLyricsMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(CD_LYRICS_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignore quota errors
  }
}

function getCdTrackLyricsKey(discId: string | undefined, track: number): string {
  return `${discId || 'cd'}:${track}`
}

class PlayerStore {
  state = $state<PlayerState>({ ...INITIAL_STATE })
  wsStatus = $state<WsConnectionStatus>('disconnected')
  cdStatus = $state<CdStatus>({ ...INITIAL_CD })
  cdLoading = $state(false)
  queueOpen = $state(false)

  lyrics = $state<ParsedLyrics>({ synced: false, lines: [] })
  rawLyricsText = $state('')
  lyricsLoading = $state(false)
  private loadedLrcFile: string | null = null
  private lastSyncRevision: number | null = null

  private wsClient: PlayerWsClient | null = null

  currentCoverFile = $derived.by(() => {
    const track = this.state.currentTrack
    if (!track) return null
    if (track.source === 'cd') {
      return track.cover ?? this.cdStatus.cover ?? null
    }
    return library.byHash.get(track.hash)?.cover ?? track.cover ?? null
  })

  currentLrcFile = $derived.by(() => {
    const track = this.state.currentTrack
    if (!track || track.source !== 'library') return null
    return library.byHash.get(track.hash)?.lrc ?? track.lrc ?? null
  })

  init(): void {
    if (this.wsClient) return
    this.wsClient = new PlayerWsClient({
      onStatusChange: (status) => {
        this.wsStatus = status
      },
      onState: (nextState) => {
        this.state = nextState
        void this.syncLyricsForCurrentTrack()
      },
      onSyncMeta: (revision) => {
        const prev = this.lastSyncRevision
        this.lastSyncRevision = revision
        if (prev !== null && prev !== revision) {
          void library.load(true)
          void playlists.load(true)
          void background.load(true)
        }
      },
      onProgress: (position, duration) => {
        this.state.position = position
        if (Number.isFinite(duration) && duration > 0) {
          this.state.duration = duration
        }
      },
      onCdStatus: (status) => {
        this.cdStatus = status
      },
      onMusicCreated: (music, revision) => {
        this.lastSyncRevision = revision
        library.applyMusicCreated(music)
      },
      onMusicUpdated: (music, revision) => {
        this.lastSyncRevision = revision
        library.applyMusicUpdated(music)
        playlists.applyMusicUpdated(music)
        if (
          this.state.currentTrack?.source === 'library' &&
          this.state.currentTrack.hash === music.hash
        ) {
          this.state = {
            ...this.state,
            currentTrack: {
              source: 'library',
              ...music,
            },
          }
          void this.syncLyricsForCurrentTrack()
        }
      },
      onMusicDeleted: (hash, revision) => {
        this.lastSyncRevision = revision
        library.applyMusicDeleted(hash)
      },
      onPlaylistCreated: (playlist, revision) => {
        this.lastSyncRevision = revision
        playlists.applyPlaylistUpsert(playlist)
      },
      onPlaylistUpdated: (playlist, revision) => {
        this.lastSyncRevision = revision
        playlists.applyPlaylistUpsert(playlist)
      },
      onPlaylistDeleted: (id, revision) => {
        this.lastSyncRevision = revision
        playlists.applyPlaylistDeleted(id)
      },
      onBackgroundCreated: (info, revision) => {
        this.lastSyncRevision = revision
        background.applyBackgroundCreated(info)
      },
      onError: (message) => {
        toast.error(message)
      },
    })
    this.wsClient.connect()
  }

  destroy(): void {
    this.wsClient?.disconnect()
    this.wsClient = null
  }

  reconnect(): void {
    this.wsClient?.reconnectNow()
  }

  async syncLyricsForCurrentTrack(force = false): Promise<void> {
    const track = this.state.currentTrack
    if (track?.source === 'cd') {
      const cdKey = `cd:${getCdTrackLyricsKey(track.discId ?? this.cdStatus.discId ?? undefined, track.track)}`
      if (!force && this.loadedLrcFile === cdKey) {
        return
      }
      this.loadedLrcFile = cdKey
      const map = loadCdLyricsMap()
      const saved = map[getCdTrackLyricsKey(track.discId ?? this.cdStatus.discId ?? undefined, track.track)]
      this.rawLyricsText = saved ?? ''
      this.lyrics = saved ? parseLrc(saved) : { synced: false, lines: [] }
      return
    }

    const lrcFile = this.currentLrcFile
    if (!lrcFile) {
      this.loadedLrcFile = null
      this.rawLyricsText = ''
      this.lyrics = { synced: false, lines: [] }
      return
    }
    if (!force && this.loadedLrcFile === lrcFile) {
      return
    }
    this.loadedLrcFile = lrcFile
    this.lyricsLoading = true
    try {
      const text = await fetchLyricsText(lrcFile)
      if (this.loadedLrcFile === lrcFile) {
        this.rawLyricsText = text
        this.lyrics = parseLrc(text)
      }
    } catch {
      if (this.loadedLrcFile === lrcFile) {
        this.rawLyricsText = ''
        this.lyrics = { synced: false, lines: [] }
      }
    } finally {
      this.lyricsLoading = false
    }
  }

  setCdTrackLyrics(lrcText: string): void {
    const track = this.state.currentTrack
    if (!track || track.source !== 'cd') return
    const key = getCdTrackLyricsKey(
      track.discId ?? this.cdStatus.discId ?? undefined,
      track.track,
    )
    const map = loadCdLyricsMap()
    map[key] = lrcText
    saveCdLyricsMap(map)
    this.loadedLrcFile = `cd:${key}`
    this.rawLyricsText = lrcText
    this.lyrics = parseLrc(lrcText)
  }

  private async runCommand(
    action: string,
    payload: Record<string, unknown> = {},
  ): Promise<boolean> {
    if (!this.wsClient) return false
    try {
      await this.wsClient.sendCommand(action, payload)
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '指令执行失败')
      return false
    }
  }

  async playLibrary(hashes: string[], index = 0): Promise<void> {
    if (hashes.length === 0) return
    await this.runCommand('play', {
      source: 'library',
      playlist: hashes,
      index,
    })
  }

  async playCd(opts?: {
    tracks?: number[]
    index?: number
    device?: string
  }): Promise<void> {
    const payload: Record<string, unknown> = { source: 'cd' }
    if (opts?.tracks && opts.tracks.length > 0) payload.playlist = opts.tracks
    if (opts?.index !== undefined) payload.index = opts.index
    if (opts?.device) payload.device = opts.device
    await this.runCommand('play', payload)
  }

  async toggle(): Promise<void> {
    await this.runCommand('toggle')
  }

  async pause(): Promise<void> {
    await this.runCommand('pause')
  }

  async resume(): Promise<void> {
    await this.runCommand('resume')
  }

  async stop(): Promise<void> {
    await this.runCommand('stop')
  }

  async next(): Promise<void> {
    await this.runCommand('next')
  }

  async prev(): Promise<void> {
    await this.runCommand('prev')
  }

  async jump(index: number): Promise<void> {
    await this.runCommand('jump', { index })
  }

  async seek(position: number): Promise<void> {
    const clamped = Math.max(0, position)
    this.state.position = clamped
    await this.runCommand('seek', { position: clamped })
  }

  async setMode(mode: PlayMode): Promise<void> {
    await this.runCommand('setMode', { mode })
  }

  async setVolume(volume: number): Promise<void> {
    const clamped = Math.round(Math.min(100, Math.max(0, volume)))
    this.state.volume = clamped
    await this.runCommand('setVolume', { volume: clamped })
  }

  async setMute(muted: boolean): Promise<void> {
    this.state.muted = muted
    await this.runCommand('setMute', { muted })
  }

  async syncState(): Promise<void> {
    await this.runCommand('getState')
  }

  async refreshCd(device?: string, refresh = false): Promise<void> {
    this.cdLoading = true
    try {
      this.cdStatus = await fetchCdStatus({ device, refresh })
      if (refresh) {
        toast.success('已刷新光盘状态与元数据')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '获取 CD 状态失败')
    } finally {
      this.cdLoading = false
    }
  }

  async eject(device?: string): Promise<void> {
    this.cdLoading = true
    try {
      const res = await ejectCd(device)
      toast.success(`已弹出光盘 (${res.device})`)
      await this.refreshCd(res.device, false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '弹出光盘失败')
    } finally {
      this.cdLoading = false
    }
  }

  async saveCdMeta(payload: CdMetadataSavePayload): Promise<CdStatus> {
    const updated = await saveCdMetadata(payload)
    this.cdStatus = updated
    return updated
  }

  async setCdCover(blob: Blob, ext: string, device?: string): Promise<CdStatus> {
    const updated = await uploadCdCover(blob, ext, device)
    this.cdStatus = updated
    return updated
  }

  async clearCdCover(device?: string): Promise<CdStatus> {
    const updated = await deleteCdCover(device)
    this.cdStatus = updated
    return updated
  }
}

export const player = new PlayerStore()
