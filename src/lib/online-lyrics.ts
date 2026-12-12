export interface OnlineLyricsCandidate {
  id: number
  title: string
  artist: string
  album: string
  duration: number
  instrumental: boolean
  syncedLyrics: string | null
  plainLyrics: string | null
  source: 'lrclib'
}

interface LrclibRawRecord {
  id?: unknown
  trackName?: unknown
  name?: unknown
  artistName?: unknown
  albumName?: unknown
  duration?: unknown
  instrumental?: unknown
  syncedLyrics?: unknown
  plainLyrics?: unknown
}

const LRCLIB_SEARCH_URL = 'https://lrclib.net/api/search'

function normalizeString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : ''
}

function normalizeNullableLyrics(val: unknown): string | null {
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function sortLyricsCandidates(
  candidates: OnlineLyricsCandidate[],
  targetDuration?: number,
): OnlineLyricsCandidate[] {
  const hasTarget =
    typeof targetDuration === 'number' &&
    Number.isFinite(targetDuration) &&
    targetDuration > 0

  return [...candidates].sort((a, b) => {
    const aRank = a.syncedLyrics ? 0 : a.plainLyrics ? 1 : 2
    const bRank = b.syncedLyrics ? 0 : b.plainLyrics ? 1 : 2
    if (aRank !== bRank) return aRank - bRank

    if (hasTarget) {
      const aDiff =
        a.duration > 0 ? Math.abs(a.duration - targetDuration) : Number.MAX_VALUE
      const bDiff =
        b.duration > 0 ? Math.abs(b.duration - targetDuration) : Number.MAX_VALUE
      if (Math.abs(aDiff - bDiff) > 0.5) return aDiff - bDiff
    }

    return 0
  })
}

export async function searchOnlineLyrics(
  query: string,
  targetDuration?: number,
  signal?: AbortSignal,
): Promise<OnlineLyricsCandidate[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const url = `${LRCLIB_SEARCH_URL}?q=${encodeURIComponent(trimmed)}`

  const timeoutController = new AbortController()
  const timer = setTimeout(() => timeoutController.abort(), 12000)

  const onExternalAbort = () => timeoutController.abort()
  signal?.addEventListener('abort', onExternalAbort, { once: true })

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Lrclib-Client': 'music-center-web/1.0.0',
      },
      signal: timeoutController.signal,
    })

    if (!res.ok) {
      throw new Error(`歌词服务请求失败 (${res.status})`)
    }

    const rawList = (await res.json()) as unknown
    if (!Array.isArray(rawList)) return []

    const parsed: OnlineLyricsCandidate[] = []
    for (const item of rawList as LrclibRawRecord[]) {
      const id = typeof item.id === 'number' ? item.id : parsed.length + 1
      const title =
        normalizeString(item.trackName) || normalizeString(item.name) || '未知曲目'
      const artist = normalizeString(item.artistName) || '未知艺术家'
      const album = normalizeString(item.albumName)
      const duration =
        typeof item.duration === 'number' && Number.isFinite(item.duration)
          ? item.duration
          : 0
      const instrumental = Boolean(item.instrumental)
      const syncedLyrics = normalizeNullableLyrics(item.syncedLyrics)
      const plainLyrics = normalizeNullableLyrics(item.plainLyrics)

      if (!syncedLyrics && !plainLyrics && !instrumental) continue

      parsed.push({
        id,
        title,
        artist,
        album,
        duration,
        instrumental,
        syncedLyrics,
        plainLyrics,
        source: 'lrclib',
      })
    }

    return sortLyricsCandidates(parsed, targetDuration)
  } catch (err) {
    if (signal?.aborted) {
      throw err
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('在线搜索歌词超时，请检查网络连接后重试')
    }
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}
