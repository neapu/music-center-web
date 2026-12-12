import type {
  BackgroundInfo,
  CdStatus,
  HealthInfo,
  MusicInfo,
  MusicMetaPatch,
  MusicUploadMeta,
  PlaylistCreateInput,
  PlaylistDetail,
  PlaylistSummary,
  PlaylistUpdateInput,
  SystemInfo,
} from './types'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown }
    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error
    }
  } catch {
    // ignore non-json error body
  }
  return `请求失败 (${res.status} ${res.statusText})`
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res))
  }
  return (await res.json()) as T
}

export function coverUrl(fileName?: string | null): string | null {
  if (!fileName) return null
  return `/static/cover/${encodeURIComponent(fileName)}`
}

export function lyricsUrl(fileName?: string | null): string | null {
  if (!fileName) return null
  return `/static/lyrics/${encodeURIComponent(fileName)}`
}

export function backgroundUrl(fileName?: string | null): string | null {
  if (!fileName) return null
  return `/static/background/${encodeURIComponent(fileName)}`
}

export async function fetchMusicList(): Promise<MusicInfo[]> {
  return requestJson<MusicInfo[]>('/api/v1/music')
}

export async function fetchMusicDetail(hash: string): Promise<MusicInfo> {
  return requestJson<MusicInfo>(`/api/v1/music/${encodeURIComponent(hash)}`)
}

export async function uploadMusic(
  file: Blob,
  meta: MusicUploadMeta,
): Promise<MusicInfo> {
  const params = new URLSearchParams({
    hash: meta.hash,
    ext: meta.ext,
    title: meta.title,
    duration: String(meta.duration),
    bitrate: String(meta.bitrate),
  })
  if (meta.artist && meta.artist.trim()) {
    params.set('artist', meta.artist.trim())
  }
  if (meta.album && meta.album.trim()) {
    params.set('album', meta.album.trim())
  }

  return requestJson<MusicInfo>(`/api/v1/music?${params.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  })
}

export async function patchMusic(
  hash: string,
  patch: MusicMetaPatch,
): Promise<MusicInfo> {
  return requestJson<MusicInfo>(`/api/v1/music/${encodeURIComponent(hash)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
}

export async function deleteMusic(
  hash: string,
): Promise<{ deleted: true; hash: string }> {
  return requestJson<{ deleted: true; hash: string }>(
    `/api/v1/music/${encodeURIComponent(hash)}`,
    { method: 'DELETE' },
  )
}

export async function uploadCover(
  hash: string,
  file: Blob,
  ext: string,
): Promise<MusicInfo> {
  const params = new URLSearchParams({ ext })
  return requestJson<MusicInfo>(
    `/api/v1/music/${encodeURIComponent(hash)}/cover?${params.toString()}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    },
  )
}

export async function deleteCover(hash: string): Promise<MusicInfo> {
  return requestJson<MusicInfo>(
    `/api/v1/music/${encodeURIComponent(hash)}/cover`,
    { method: 'DELETE' },
  )
}

export async function uploadLyrics(
  hash: string,
  file: Blob | string,
  ext = 'lrc',
): Promise<MusicInfo> {
  const params = new URLSearchParams({ ext })
  const body =
    typeof file === 'string'
      ? new Blob([file], { type: 'text/plain;charset=utf-8' })
      : file
  return requestJson<MusicInfo>(
    `/api/v1/music/${encodeURIComponent(hash)}/lyrics?${params.toString()}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body,
    },
  )
}

export async function deleteLyrics(hash: string): Promise<MusicInfo> {
  return requestJson<MusicInfo>(
    `/api/v1/music/${encodeURIComponent(hash)}/lyrics`,
    { method: 'DELETE' },
  )
}

export async function fetchLyricsText(fileName: string): Promise<string> {
  const url = lyricsUrl(fileName)
  if (!url) return ''
  const res = await fetch(url)
  if (!res.ok) {
    throw new ApiError(res.status, '无法加载歌词文件')
  }
  return res.text()
}

export async function fetchCdStatus(opts?: {
  device?: string
  refresh?: boolean
}): Promise<CdStatus> {
  const params = new URLSearchParams()
  if (opts?.device) params.set('device', opts.device)
  if (opts?.refresh) params.set('refresh', 'true')
  const qs = params.toString()
  return requestJson<CdStatus>(`/api/v1/cd${qs ? `?${qs}` : ''}`)
}

export async function ejectCd(
  device?: string,
): Promise<{ ejected: true; device: string }> {
  return requestJson<{ ejected: true; device: string }>('/api/v1/cd/eject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(device ? { device } : {}),
  })
}

export interface CdMetadataSavePayload {
  device?: string
  album?: string | null
  artist?: string | null
  metadataSource?: string
  tracks: Array<{
    track: number
    title: string
    artist?: string | null
  }>
}

export async function saveCdMetadata(
  payload: CdMetadataSavePayload,
): Promise<CdStatus> {
  return requestJson<CdStatus>('/api/v1/cd/metadata', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export async function uploadCdCover(
  file: Blob,
  ext: string,
  device?: string,
): Promise<CdStatus> {
  const params = new URLSearchParams({ ext })
  if (device) params.set('device', device)
  return requestJson<CdStatus>(`/api/v1/cd/cover?${params.toString()}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  })
}

export async function deleteCdCover(device?: string): Promise<CdStatus> {
  const params = new URLSearchParams()
  if (device) params.set('device', device)
  const qs = params.toString()
  return requestJson<CdStatus>(`/api/v1/cd/cover${qs ? `?${qs}` : ''}`, {
    method: 'DELETE',
  })
}

export async function fetchBackgrounds(): Promise<BackgroundInfo[]> {
  return requestJson<BackgroundInfo[]>('/api/v1/background')
}

export async function uploadBackground(
  file: Blob,
  ext: string,
): Promise<{ info: BackgroundInfo; created: boolean }> {
  const params = new URLSearchParams({ ext })
  const res = await fetch(`/api/v1/background?${params.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  })
  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorMessage(res))
  }
  const info = (await res.json()) as BackgroundInfo
  return { info, created: res.status === 201 }
}

export async function fetchHealth(): Promise<HealthInfo> {
  return requestJson<HealthInfo>('/api/v1/health')
}

export async function fetchSystemInfo(): Promise<SystemInfo> {
  return requestJson<SystemInfo>('/api/v1/sys/info')
}

export async function fetchPlaylists(): Promise<PlaylistSummary[]> {
  return requestJson<PlaylistSummary[]>('/api/v1/playlists')
}

export async function fetchPlaylistDetail(id: string): Promise<PlaylistDetail> {
  return requestJson<PlaylistDetail>(
    `/api/v1/playlists/${encodeURIComponent(id)}`,
  )
}

export async function createPlaylist(
  input: PlaylistCreateInput,
): Promise<PlaylistDetail> {
  return requestJson<PlaylistDetail>('/api/v1/playlists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export async function updatePlaylist(
  id: string,
  patch: PlaylistUpdateInput,
): Promise<PlaylistDetail> {
  return requestJson<PlaylistDetail>(
    `/api/v1/playlists/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  )
}

export async function deletePlaylist(
  id: string,
): Promise<{ deleted: true; id: string }> {
  return requestJson<{ deleted: true; id: string }>(
    `/api/v1/playlists/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

export async function addTracksToPlaylist(
  id: string,
  hashes: string[],
): Promise<PlaylistDetail> {
  return requestJson<PlaylistDetail>(
    `/api/v1/playlists/${encodeURIComponent(id)}/tracks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashes }),
    },
  )
}

export async function removeTrackFromPlaylist(
  id: string,
  hash: string,
): Promise<PlaylistDetail> {
  return requestJson<PlaylistDetail>(
    `/api/v1/playlists/${encodeURIComponent(id)}/tracks/${encodeURIComponent(hash)}`,
    { method: 'DELETE' },
  )
}

export async function reorderPlaylistTracks(
  id: string,
  hashes: string[],
): Promise<PlaylistDetail> {
  return requestJson<PlaylistDetail>(
    `/api/v1/playlists/${encodeURIComponent(id)}/tracks/order`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashes }),
    },
  )
}
