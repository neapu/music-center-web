export interface LrcLine {
  time: number | null
  text: string
}

export interface ParsedLyrics {
  synced: boolean
  lines: LrcLine[]
}

const TIME_TAG_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const OFFSET_RE = /^\[offset:([+-]?\d+)\]$/i
const META_TAG_RE = /^\[(ti|ar|al|by|re|ve):.*\]$/i

export function parseLrc(raw: string): ParsedLyrics {
  const normalized = raw.replace(/\r\n?/g, '\n').trim()
  if (!normalized) {
    return { synced: false, lines: [] }
  }

  let offsetSec = 0
  const timedLines: Array<{ time: number; text: string }> = []
  const plainLines: LrcLine[] = []

  for (const rawLine of normalized.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue

    const offsetMatch = line.match(OFFSET_RE)
    if (offsetMatch) {
      offsetSec = Number(offsetMatch[1]) / 1000
      continue
    }

    if (META_TAG_RE.test(line)) {
      continue
    }

    const timestamps: number[] = []
    TIME_TAG_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = TIME_TAG_RE.exec(line)) !== null) {
      const min = Number(match[1])
      const sec = Number(match[2])
      const fracRaw = match[3] ?? '0'
      const frac =
        fracRaw.length === 1
          ? Number(fracRaw) / 10
          : fracRaw.length === 2
            ? Number(fracRaw) / 100
            : Number(fracRaw) / 1000
      timestamps.push(Math.max(0, min * 60 + sec + frac + offsetSec))
    }

    const text = line.replace(TIME_TAG_RE, '').trim()
    if (timestamps.length > 0) {
      if (!text) continue
      for (const time of timestamps) {
        timedLines.push({ time, text })
      }
    } else if (text) {
      plainLines.push({ time: null, text })
    }
  }

  if (timedLines.length > 0) {
    timedLines.sort((a, b) => a.time - b.time)
    return { synced: true, lines: timedLines }
  }

  return { synced: false, lines: plainLines }
}

export function findActiveLineIndex(lines: LrcLine[], position: number): number {
  let lo = 0
  let hi = lines.length - 1
  let ans = -1

  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const t = lines[mid]?.time
    if (t !== null && t !== undefined && t <= position + 0.15) {
      ans = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }

  return ans
}
