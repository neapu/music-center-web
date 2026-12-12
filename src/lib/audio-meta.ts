import { parseBlob } from 'music-metadata'
import type { IAudioMetadata, ILyricsTag } from 'music-metadata'

export interface ExtractedAudioMeta {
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
  lyricsText?: string
}

export function getFileExt(fileName: string, fallback = 'bin'): string {
  const idx = fileName.lastIndexOf('.')
  if (idx <= 0 || idx === fileName.length - 1) return fallback
  return fileName
    .slice(idx + 1)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '') || fallback
}

function stripExt(fileName: string): string {
  const idx = fileName.lastIndexOf('.')
  return idx > 0 ? fileName.slice(0, idx) : fileName
}

function mimeToExt(mime?: string): string {
  if (!mime) return 'jpg'
  const lower = mime.toLowerCase()
  if (lower.includes('png')) return 'png'
  if (lower.includes('webp')) return 'webp'
  if (lower.includes('gif')) return 'gif'
  if (lower.includes('bmp')) return 'bmp'
  return 'jpg'
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n))
}

function sha256Fallback(data: Uint8Array): string {
  const len = data.length
  const totalBlocks = Math.floor((len + 9 + 63) / 64)
  const padded = new Uint8Array(totalBlocks * 64)
  padded.set(data)
  padded[len] = 0x80

  const view = new DataView(padded.buffer)
  const bitLenHi = Math.floor((len * 8) / 0x100000000)
  const bitLenLo = (len * 8) >>> 0
  view.setUint32(padded.length - 8, bitLenHi, false)
  view.setUint32(padded.length - 4, bitLenLo, false)

  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  const w = new Uint32Array(64)

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('')
}

export async function computeSha256Hex(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer()
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', buffer)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return sha256Fallback(new Uint8Array(buffer))
}

function probeDurationWithAudioElement(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    audio.preload = 'metadata'
    const cleanup = (val: number) => {
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(val) && val >= 0 ? val : 0)
    }
    audio.onloadedmetadata = () => cleanup(audio.duration)
    audio.onerror = () => cleanup(0)
    audio.src = url
  })
}

function formatLrcTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms))
  const mins = Math.floor(safe / 60000)
  const secs = Math.floor((safe % 60000) / 1000)
  const centis = Math.floor((safe % 1000) / 10)
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`
}

function lyricsTagToText(tag: ILyricsTag | string): string {
  if (typeof tag === 'string') return tag.trim()
  if (Array.isArray(tag.syncText) && tag.syncText.length > 0) {
    const lines = tag.syncText
      .map((entry) => {
        const text = entry.text?.trim() ?? ''
        if (typeof entry.timestamp === 'number' && Number.isFinite(entry.timestamp)) {
          return `${formatLrcTimestamp(entry.timestamp)}${text}`
        }
        return text
      })
      .filter((line) => line.length > 0)
    if (lines.length > 0) return lines.join('\n')
  }
  return typeof tag.text === 'string' ? tag.text.trim() : ''
}

function extractEmbeddedLyrics(parsed: IAudioMetadata | null): string | undefined {
  if (!parsed) return undefined

  const candidates: string[] = []
  if (Array.isArray(parsed.common.lyrics)) {
    for (const tag of parsed.common.lyrics) {
      const text = lyricsTagToText(tag)
      if (text) candidates.push(text)
    }
  }

  // Fallback: inspect native tags for non-standard lyrics keys
  if (candidates.length === 0 && parsed.native) {
    const lyricsKeyRe = /^(©lyr|uslt|sylt|lyrics|unsyncedlyrics|unsynced lyrics|----:.*:lyrics)$/i
    for (const tagList of Object.values(parsed.native)) {
      for (const item of tagList) {
        if (!lyricsKeyRe.test(item.id)) continue
        const val = item.value as unknown
        if (typeof val === 'string' && val.trim()) {
          candidates.push(val.trim())
        } else if (val && typeof val === 'object') {
          const text = lyricsTagToText(val as ILyricsTag)
          if (text) candidates.push(text)
        }
      }
    }
  }

  if (candidates.length === 0) return undefined
  // Prefer candidates containing LRC time tags
  const synced = candidates.find((c) => /\[\d{1,3}:\d{2}/.test(c))
  return synced ?? candidates[0]
}

export async function extractAudioMetadata(
  file: File,
): Promise<ExtractedAudioMeta> {
  const ext = getFileExt(file.name, 'mp3')
  const [hash, parsed] = await Promise.all([
    computeSha256Hex(file),
    parseBlob(file).catch(() => null),
  ])

  const fallbackName = stripExt(file.name)
  let title = parsed?.common.title?.trim() || fallbackName
  let artist = parsed?.common.artist?.trim() || ''
  const album = parsed?.common.album?.trim() || ''

  // Parse "Artist - Title" from filename if tags are missing
  if (!parsed?.common.title && !artist && fallbackName.includes(' - ')) {
    const [left, ...rest] = fallbackName.split(' - ')
    const right = rest.join(' - ').trim()
    if (left.trim() && right) {
      artist = left.trim()
      title = right
    }
  }

  let duration = parsed?.format.duration ?? 0
  if (!Number.isFinite(duration) || duration <= 0) {
    duration = await probeDurationWithAudioElement(file)
  }
  duration = Math.round(duration * 100) / 100

  let bitrate = parsed?.format.bitrate
    ? Math.round(parsed.format.bitrate / 1000)
    : 0
  if ((!Number.isFinite(bitrate) || bitrate <= 0) && duration > 0) {
    bitrate = Math.round((file.size * 8) / duration / 1000)
  }

  let coverBlob: Blob | undefined
  let coverExt: string | undefined
  let coverPreviewUrl: string | undefined

  const pic = parsed?.common.picture?.[0]
  if (pic && pic.data.length > 0) {
    const mime = pic.format || 'image/jpeg'
    const bytes = new Uint8Array(pic.data.byteLength)
    bytes.set(pic.data)
    coverBlob = new Blob([bytes], { type: mime })
    coverExt = mimeToExt(mime)
    coverPreviewUrl = URL.createObjectURL(coverBlob)
  }

  const lyricsText = extractEmbeddedLyrics(parsed)

  return {
    hash,
    ext,
    title,
    artist,
    album,
    duration,
    bitrate,
    coverBlob,
    coverExt,
    coverPreviewUrl,
    lyricsText,
  }
}
