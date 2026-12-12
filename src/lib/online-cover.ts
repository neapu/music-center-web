export interface OnlineCoverCandidate {
  id: string
  album: string
  artist: string
  previewUrl: string
  fullUrl: string
  source: 'itunes'
}

interface ItunesResult {
  collectionId?: number
  trackId?: number
  collectionName?: string
  trackName?: string
  artistName?: string
  artworkUrl100?: string
}

export async function searchOnlineCovers(
  query: string,
  signal?: AbortSignal,
): Promise<OnlineCoverCandidate[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const timeoutCtrl = new AbortController()
  const timer = setTimeout(() => timeoutCtrl.abort(), 12000)
  const onAbort = () => timeoutCtrl.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const params = new URLSearchParams({
      term: trimmed,
      media: 'music',
      entity: 'album',
      limit: '16',
    })
    const songParams = new URLSearchParams({
      term: trimmed,
      media: 'music',
      entity: 'song',
      limit: '12',
    })

    const [albumRes, songRes] = await Promise.all([
      fetch(`https://itunes.apple.com/search?${params.toString()}`, {
        signal: timeoutCtrl.signal,
      }).catch(() => null),
      fetch(`https://itunes.apple.com/search?${songParams.toString()}`, {
        signal: timeoutCtrl.signal,
      }).catch(() => null),
    ])

    const rawItems: ItunesResult[] = []
    if (albumRes?.ok) {
      const data = (await albumRes.json()) as { results?: ItunesResult[] }
      if (Array.isArray(data.results)) rawItems.push(...data.results)
    }
    if (songRes?.ok) {
      const data = (await songRes.json()) as { results?: ItunesResult[] }
      if (Array.isArray(data.results)) rawItems.push(...data.results)
    }

    const seen = new Set<string>()
    const candidates: OnlineCoverCandidate[] = []

    for (const item of rawItems) {
      if (!item.artworkUrl100) continue
      const fullUrl = item.artworkUrl100.replace(/100x100bb/i, '600x600bb')
      if (seen.has(fullUrl)) continue
      seen.add(fullUrl)

      const previewUrl = item.artworkUrl100.replace(/100x100bb/i, '300x300bb')
      candidates.push({
        id: `${item.collectionId ?? item.trackId ?? candidates.length}-${fullUrl.slice(-16)}`,
        album: item.collectionName?.trim() || item.trackName?.trim() || '未知专辑',
        artist: item.artistName?.trim() || '未知艺术家',
        previewUrl,
        fullUrl,
        source: 'itunes',
      })
    }

    return candidates
  } catch (err) {
    if (signal?.aborted) throw err
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('在线搜索封面超时，请检查网络后重试')
    }
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export async function downloadCoverBlob(
  url: string,
): Promise<{ blob: Blob; ext: string }> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`下载封面图片失败 (${res.status})`)
  }
  const blob = await res.blob()
  if (blob.size === 0) {
    throw new Error('封面图片为空')
  }
  const mime = (res.headers.get('content-type') || blob.type || '').toLowerCase()
  const ext = mime.includes('png')
    ? 'png'
    : mime.includes('webp')
      ? 'webp'
      : 'jpg'
  return { blob, ext }
}
