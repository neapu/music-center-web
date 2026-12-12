import type { PlayMode } from './types'

export function formatTime(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00'
  }
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx++
  }
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`
}

export function formatUptime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const parts: string[] = []
  if (days > 0) parts.push(`${days} 天`)
  if (hours > 0) parts.push(`${hours} 小时`)
  if (mins > 0) parts.push(`${mins} 分`)
  if (parts.length === 0 || (days === 0 && hours === 0)) {
    parts.push(`${secs} 秒`)
  }
  return parts.join(' ')
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const PLAY_MODES: Array<{ value: PlayMode; label: string; desc: string }> = [
  { value: 'sequence', label: '顺序播放', desc: '播完列表末尾后停止' },
  { value: 'list_loop', label: '列表循环', desc: '循环播放整个列表' },
  { value: 'single_loop', label: '单曲循环', desc: '重复播放当前曲目' },
  { value: 'shuffle', label: '随机播放', desc: '洗牌顺序播放列表' },
  { value: 'single_once', label: '单曲停止', desc: '播完当前曲目后停止' },
]

export function playModeLabel(mode: PlayMode): string {
  return PLAY_MODES.find((m) => m.value === mode)?.label ?? mode
}
