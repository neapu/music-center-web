export interface CdReleaseCandidate {
  id: string
  title: string
  artist: string
  date: string
  country: string
  mediaTrackCounts: number[]
  totalTracks: number
  score: number
}

export interface CdReleaseTrack {
  track: number
  title: string
  artist: string
  duration: number
}

export interface CdReleaseMedium {
  position: number
  title: string
  format: string
  tracks: CdReleaseTrack[]
}

export interface CdReleaseDetail {
  id: string
  releaseGroupId?: string
  title: string
  artist: string
  date: string
  country: string
  media: CdReleaseMedium[]
}

export interface FetchedOnlineCover {
  blob: Blob
  ext: string
  source: 'coverartarchive' | 'itunes'
  previewUrl: string
}

interface MbArtistCredit {
  name?: string
  joinphrase?: string
  artist?: { name?: string }
}

function joinArtistCredits(credits?: MbArtistCredit[]): string {
  if (!Array.isArray(credits) || credits.length === 0) return ''
  return credits
    .map((c) => `${c.name ?? c.artist?.name ?? ''}${c.joinphrase ?? ''}`)
    .join('')
    .trim()
}

const MB_MIN_INTERVAL_MS = 1150
let lastMbRequestAt = 0
const releaseDetailCache = new Map<string, CdReleaseDetail>()

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function waitForMbSlot(signal?: AbortSignal): Promise<void> {
  const now = Date.now()
  const waitMs = Math.max(0, lastMbRequestAt + MB_MIN_INTERVAL_MS - now)
  if (waitMs > 0) {
    await sleepAbortable(waitMs, signal)
  }
  lastMbRequestAt = Date.now()
}

async function fetchMbJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const maxAttempts = 3

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await waitForMbSlot(signal)

    const timeoutCtrl = new AbortController()
    const timer = setTimeout(() => timeoutCtrl.abort(), 14000)
    const onAbort = () => timeoutCtrl.abort()
    signal?.addEventListener('abort', onAbort, { once: true })

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: timeoutCtrl.signal,
      })

      if (res.status === 503 || res.status === 429) {
        if (attempt < maxAttempts) {
          await sleepAbortable(attempt * 1500, signal)
          continue
        }
        throw new Error('MusicBrainz 请求受限 (503)，请稍等几秒后点击重试')
      }

      if (!res.ok) {
        throw new Error(`MusicBrainz 查询失败 (${res.status})`)
      }
      return (await res.json()) as T
    } catch (err) {
      if (signal?.aborted) throw err
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('在线搜索光盘信息超时，请检查网络后重试')
      }
      throw err
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }

  throw new Error('MusicBrainz 查询失败，请稍后重试')
}

export async function searchCdReleases(
  query: string,
  targetTrackCount?: number,
  signal?: AbortSignal,
): Promise<CdReleaseCandidate[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const params = new URLSearchParams({
    query: trimmed,
    fmt: 'json',
    limit: '20',
  })

  const data = await fetchMbJson<{
    releases?: Array<{
      id?: string
      title?: string
      score?: number
      date?: string
      country?: string
      'track-count'?: number
      'artist-credit'?: MbArtistCredit[]
      media?: Array<{ 'track-count'?: number }>
    }>
  }>(`https://musicbrainz.org/ws/2/release/?${params.toString()}`, signal)

  const list: CdReleaseCandidate[] = (data.releases ?? [])
    .filter((r) => typeof r.id === 'string' && typeof r.title === 'string')
    .map((r) => {
      const mediaTrackCounts = (r.media ?? [])
        .map((m) => (typeof m['track-count'] === 'number' ? m['track-count'] : 0))
        .filter((n) => n > 0)
      return {
        id: r.id!,
        title: r.title!,
        artist: joinArtistCredits(r['artist-credit']) || '未知艺术家',
        date: r.date ?? '',
        country: r.country ?? '',
        mediaTrackCounts,
        totalTracks:
          typeof r['track-count'] === 'number'
            ? r['track-count']
            : mediaTrackCounts.reduce((a, b) => a + b, 0),
        score: typeof r.score === 'number' ? r.score : 0,
      }
    })

  if (targetTrackCount && targetTrackCount > 0) {
    list.sort((a, b) => {
      const aMatch = a.mediaTrackCounts.includes(targetTrackCount) ? 0 : 1
      const bMatch = b.mediaTrackCounts.includes(targetTrackCount) ? 0 : 1
      if (aMatch !== bMatch) return aMatch - bMatch
      return b.score - a.score
    })
  }

  return list
}

export async function fetchCdReleaseDetail(
  releaseId: string,
  signal?: AbortSignal,
): Promise<CdReleaseDetail> {
  const cached = releaseDetailCache.get(releaseId)
  if (cached) return cached

  const params = new URLSearchParams({
    inc: 'recordings+artist-credits+release-groups',
    fmt: 'json',
  })

  const raw = await fetchMbJson<{
    id?: string
    title?: string
    date?: string
    country?: string
    'release-group'?: { id?: string }
    'artist-credit'?: MbArtistCredit[]
    media?: Array<{
      position?: number
      title?: string
      format?: string
      tracks?: Array<{
        position?: number
        number?: string
        title?: string
        length?: number | null
        'artist-credit'?: MbArtistCredit[]
        recording?: {
          title?: string
          length?: number | null
          'artist-credit'?: MbArtistCredit[]
        }
      }>
    }>
  }>(
    `https://musicbrainz.org/ws/2/release/${encodeURIComponent(releaseId)}?${params.toString()}`,
    signal,
  )

  const albumArtist = joinArtistCredits(raw['artist-credit']) || '未知艺术家'

  const media: CdReleaseMedium[] = (raw.media ?? []).map((m, idx) => {
    const tracks: CdReleaseTrack[] = (m.tracks ?? []).map((t, tIdx) => {
      const trackNum =
        typeof t.position === 'number' && t.position > 0 ? t.position : tIdx + 1
      const title =
        t.title?.trim() || t.recording?.title?.trim() || `Track ${trackNum}`
      const artist =
        joinArtistCredits(t['artist-credit']) ||
        joinArtistCredits(t.recording?.['artist-credit']) ||
        albumArtist
      const lenMs = t.length ?? t.recording?.length ?? 0
      const duration = typeof lenMs === 'number' && lenMs > 0 ? lenMs / 1000 : 0
      return { track: trackNum, title, artist, duration }
    })
    return {
      position: typeof m.position === 'number' ? m.position : idx + 1,
      title: m.title?.trim() || '',
      format: m.format?.trim() || 'CD',
      tracks,
    }
  })

  const detail: CdReleaseDetail = {
    id: raw.id ?? releaseId,
    releaseGroupId: raw['release-group']?.id,
    title: raw.title ?? '未知专辑',
    artist: albumArtist,
    date: raw.date ?? '',
    country: raw.country ?? '',
    media,
  }
  releaseDetailCache.set(releaseId, detail)
  return detail
}

function mimeToImgExt(mime: string | null): string {
  const lower = (mime ?? '').toLowerCase()
  if (lower.includes('png')) return 'png'
  if (lower.includes('webp')) return 'webp'
  return 'jpg'
}

async function tryFetchImageBlob(
  url: string,
  source: 'coverartarchive' | 'itunes',
  signal?: AbortSignal,
): Promise<FetchedOnlineCover | null> {
  const timeoutCtrl = new AbortController()
  const timer = setTimeout(() => timeoutCtrl.abort(), 10000)
  const onAbort = () => timeoutCtrl.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const res = await fetch(url, { signal: timeoutCtrl.signal })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type')
    if (contentType && !contentType.toLowerCase().startsWith('image/')) {
      return null
    }
    const blob = await res.blob()
    if (blob.size === 0) return null
    return {
      blob,
      ext: mimeToImgExt(contentType || blob.type),
      source,
      previewUrl: URL.createObjectURL(blob),
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function searchItunesCoverUrl(
  album: string,
  artist: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const term = [album.trim(), artist.trim()].filter(Boolean).join(' ')
  if (!term) return null

  const params = new URLSearchParams({
    term,
    entity: 'album',
    limit: '5',
  })
  const timeoutCtrl = new AbortController()
  const timer = setTimeout(() => timeoutCtrl.abort(), 10000)
  const onAbort = () => timeoutCtrl.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const res = await fetch(
      `https://itunes.apple.com/search?${params.toString()}`,
      { signal: timeoutCtrl.signal },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      results?: Array<{ artworkUrl100?: string }>
    }
    const first = data.results?.find((r) => typeof r.artworkUrl100 === 'string')
    if (!first?.artworkUrl100) return null
    return first.artworkUrl100.replace(/100x100bb/i, '600x600bb')
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export async function fetchOnlineCdCover(
  opts: {
    releaseId?: string
    releaseGroupId?: string
    album?: string
    artist?: string
  },
  signal?: AbortSignal,
): Promise<FetchedOnlineCover | null> {
  if (opts.releaseId) {
    const caaRelease = await tryFetchImageBlob(
      `https://coverartarchive.org/release/${encodeURIComponent(opts.releaseId)}/front-500`,
      'coverartarchive',
      signal,
    )
    if (caaRelease || signal?.aborted) return caaRelease
  }

  if (opts.releaseGroupId) {
    const caaGroup = await tryFetchImageBlob(
      `https://coverartarchive.org/release-group/${encodeURIComponent(opts.releaseGroupId)}/front-500`,
      'coverartarchive',
      signal,
    )
    if (caaGroup || signal?.aborted) return caaGroup
  }

  if (opts.album || opts.artist) {
    const itunesUrl = await searchItunesCoverUrl(
      opts.album ?? '',
      opts.artist ?? '',
      signal,
    )
    if (itunesUrl && !signal?.aborted) {
      return tryFetchImageBlob(itunesUrl, 'itunes', signal)
    }
  }

  return null
}

export async function lookupCdByDiscId(
  discId: string,
  signal?: AbortSignal,
): Promise<CdReleaseCandidate[]> {
  const trimmed = discId.trim()
  if (!trimmed) return []

  const url = `https://musicbrainz.org/ws/2/discid/${encodeURIComponent(trimmed)}?inc=recordings+artist-credits+release-groups&fmt=json`
  try {
    const data = await fetchMbJson<{
      releases?: Array<{
        id?: string
        title?: string
        date?: string
        country?: string
        'release-group'?: { id?: string }
        'artist-credit'?: MbArtistCredit[]
        media?: Array<{
          position?: number
          title?: string
          format?: string
          'track-count'?: number
          tracks?: Array<{
            position?: number
            title?: string
            length?: number | null
            'artist-credit'?: MbArtistCredit[]
            recording?: {
              title?: string
              length?: number | null
              'artist-credit'?: MbArtistCredit[]
            }
          }>
        }>
      }>
    }>(url, signal)

    return (data.releases ?? [])
      .filter((r) => typeof r.id === 'string' && typeof r.title === 'string')
      .map((r) => {
        const albumArtist = joinArtistCredits(r['artist-credit']) || '未知艺术家'
        const media: CdReleaseMedium[] = (r.media ?? []).map((m, idx) => ({
          position: typeof m.position === 'number' ? m.position : idx + 1,
          title: m.title?.trim() || '',
          format: m.format?.trim() || 'CD',
          tracks: (m.tracks ?? []).map((t, tIdx) => {
            const trackNum =
              typeof t.position === 'number' && t.position > 0
                ? t.position
                : tIdx + 1
            const title =
              t.title?.trim() || t.recording?.title?.trim() || `Track ${trackNum}`
            const artist =
              joinArtistCredits(t['artist-credit']) ||
              joinArtistCredits(t.recording?.['artist-credit']) ||
              albumArtist
            const lenMs = t.length ?? t.recording?.length ?? 0
            const duration =
              typeof lenMs === 'number' && lenMs > 0 ? lenMs / 1000 : 0
            return { track: trackNum, title, artist, duration }
          }),
        }))

        if (media.some((m) => m.tracks.length > 0)) {
          releaseDetailCache.set(r.id!, {
            id: r.id!,
            releaseGroupId: r['release-group']?.id,
            title: r.title!,
            artist: albumArtist,
            date: r.date ?? '',
            country: r.country ?? '',
            media,
          })
        }

        const mediaTrackCounts = (r.media ?? [])
          .map((m) =>
            typeof m['track-count'] === 'number'
              ? m['track-count']
              : Array.isArray(m.tracks)
                ? m.tracks.length
                : 0,
          )
          .filter((n) => n > 0)
        return {
          id: r.id!,
          title: r.title!,
          artist: albumArtist,
          date: r.date ?? '',
          country: r.country ?? '',
          mediaTrackCounts,
          totalTracks: mediaTrackCounts.reduce((a, b) => a + b, 0),
          score: 100,
        }
      })
  } catch (err) {
    if (err instanceof Error && err.message.includes('(404)')) {
      return []
    }
    throw err
  }
}
