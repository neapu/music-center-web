export interface MusicInfo {
  hash: string
  ext: string
  title: string
  artist?: string
  album?: string
  duration: number
  bitrate: number
  cover?: string
  lrc?: string
}

export interface MusicUploadMeta {
  hash: string
  ext: string
  title: string
  artist?: string
  album?: string
  duration: number
  bitrate: number
}

export interface MusicMetaPatch {
  title?: string
  artist?: string | null
  album?: string | null
}

export interface BackgroundInfo {
  fileName: string
  hash: string
  ext: string
  size: number
  createdAt: number
}

export interface HealthInfo {
  status: string
  uptime: number
  timestamp: string
}

export interface SystemInfo {
  package: {
    name: string
    version: string
  }
  os: {
    platform: string
    arch: string
  }
  storage: {
    total: number
    free: number
  }
}

export type PlaySource = 'library' | 'cd'

export type PlayMode =
  | 'sequence'
  | 'list_loop'
  | 'single_loop'
  | 'shuffle'
  | 'single_once'

export type PlayStatus = 'idle' | 'playing' | 'paused' | 'stopped'

export type StateChangeReason =
  | 'connect'
  | 'play'
  | 'track_change'
  | 'status_change'
  | 'mode_change'
  | 'volume_change'
  | 'sync'

export interface LibraryTrack extends MusicInfo {
  source: 'library'
}

export interface CdTrack {
  source: 'cd'
  track: number
  device?: string
  discId?: string
  title?: string
  artist?: string
  album?: string
  cover?: string
  startTime?: number
  duration: number
}

export type TrackInfo = LibraryTrack | CdTrack
export type PlaylistItem = string | number

export interface PlayerState {
  status: PlayStatus
  source: PlaySource | null
  mode: PlayMode
  playlist: PlaylistItem[]
  currentIndex: number
  currentTrack: TrackInfo | null
  position: number
  duration: number
  volume: number
  muted: boolean
}

export interface CdDriveInfo {
  device: string
  vendor?: string
  model?: string
  transport?: string
  hasDisc: boolean
  hasAudio: boolean
  audioTrackCount: number
}

export interface CdStatus {
  connected: boolean
  drives: CdDriveInfo[]
  activeDevice: string | null
  hasDisc: boolean
  hasAudio: boolean
  discId: string | null
  album?: string
  artist?: string
  cover?: string
  metadataSource?: string
  tracks: CdTrack[]
}

export type WsConnectionStatus = 'connecting' | 'connected' | 'disconnected'

export type ServerWsMessage =
  | { type: 'state'; reason: StateChangeReason; data: PlayerState }
  | { type: 'sync_meta'; data: { revision: number } }
  | { type: 'progress'; data: { position: number; duration: number } }
  | { type: 'cd_status'; data: CdStatus }
  | { type: 'music_created'; revision: number; data: MusicInfo }
  | { type: 'music_updated'; revision: number; data: MusicInfo }
  | { type: 'music_deleted'; revision: number; data: { hash: string } }
  | { type: 'playlist_created'; revision: number; data: PlaylistDetail }
  | { type: 'playlist_updated'; revision: number; data: PlaylistDetail }
  | { type: 'playlist_deleted'; revision: number; data: { id: string } }
  | { type: 'background_created'; revision: number; data: BackgroundInfo }
  | { type: 'ack'; requestId: string; action: string }
  | { type: 'error'; requestId?: string; message: string }

export interface PlaylistSummary {
  id: string
  name: string
  description?: string
  trackCount: number
  cover?: string
  trackHashes: string[]
  createdAt: number
  updatedAt: number
}

export interface PlaylistDetail extends PlaylistSummary {
  tracks: MusicInfo[]
}

export interface PlaylistCreateInput {
  name: string
  description?: string
}

export interface PlaylistUpdateInput {
  name?: string
  description?: string | null
}

export type RouteId =
  | 'now-playing'
  | 'library'
  | 'playlists'
  | 'cd'
  | 'upload'
  | 'backgrounds'
  | 'system'
