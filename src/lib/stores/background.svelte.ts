import { fetchBackgrounds, uploadBackground } from '../api'
import { getFileExt } from '../audio-meta'
import type { BackgroundInfo } from '../types'
import { toast } from './toast.svelte'

export type BackgroundMode = 'cover' | 'server' | 'none'

const STORAGE_KEY = 'music-center.bg-pref.v1'

interface SavedBgPref {
  mode: BackgroundMode
  selectedFileName: string | null
  veilOpacity: number
  blurPx: number
}

function loadPref(): SavedBgPref {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedBgPref>
      return {
        mode:
          parsed.mode === 'cover' ||
          parsed.mode === 'server' ||
          parsed.mode === 'none'
            ? parsed.mode
            : 'cover',
        selectedFileName:
          typeof parsed.selectedFileName === 'string'
            ? parsed.selectedFileName
            : null,
        veilOpacity:
          typeof parsed.veilOpacity === 'number'
            ? Math.min(0.95, Math.max(0, parsed.veilOpacity))
            : 0.72,
        blurPx:
          typeof parsed.blurPx === 'number'
            ? Math.min(80, Math.max(0, parsed.blurPx))
            : 28,
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'cover',
    selectedFileName: null,
    veilOpacity: 0.72,
    blurPx: 28,
  }
}

class BackgroundStore {
  list = $state<BackgroundInfo[]>([])
  loading = $state(false)
  uploading = $state(false)
  mode = $state<BackgroundMode>('cover')
  selectedFileName = $state<string | null>(null)
  veilOpacity = $state(0.72)
  blurPx = $state(28)

  constructor() {
    if (typeof window !== 'undefined') {
      const pref = loadPref()
      this.mode = pref.mode
      this.selectedFileName = pref.selectedFileName
      this.veilOpacity = pref.veilOpacity
      this.blurPx = pref.blurPx
    }
  }

  private persist(): void {
    try {
      const pref: SavedBgPref = {
        mode: this.mode,
        selectedFileName: this.selectedFileName,
        veilOpacity: this.veilOpacity,
        blurPx: this.blurPx,
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pref))
    } catch {
      // ignore
    }
  }

  async load(silent = false): Promise<void> {
    if (!silent) this.loading = true
    try {
      this.list = await fetchBackgrounds()
      if (
        this.mode === 'server' &&
        this.selectedFileName &&
        !this.list.some((b) => b.fileName === this.selectedFileName)
      ) {
        this.selectedFileName = this.list[0]?.fileName ?? null
        this.persist()
      }
    } catch (err) {
      if (!silent) {
        toast.error(err instanceof Error ? err.message : '加载背景图失败')
      }
    } finally {
      this.loading = false
    }
  }

  setMode(mode: BackgroundMode): void {
    this.mode = mode
    if (mode === 'server' && !this.selectedFileName && this.list.length > 0) {
      this.selectedFileName = this.list[0].fileName
    }
    this.persist()
  }

  selectBackground(fileName: string): void {
    this.selectedFileName = fileName
    this.mode = 'server'
    this.persist()
  }

  setVeilOpacity(opacity: number): void {
    this.veilOpacity = Math.min(0.95, Math.max(0, opacity))
    this.persist()
  }

  setBlurPx(px: number): void {
    this.blurPx = Math.min(80, Math.max(0, px))
    this.persist()
  }

  applyBackgroundCreated(info: BackgroundInfo): void {
    const idx = this.list.findIndex((b) => b.fileName === info.fileName)
    if (idx >= 0) {
      const next = [...this.list]
      next[idx] = info
      this.list = next
    } else {
      this.list = [info, ...this.list]
    }
  }

  async upload(file: File): Promise<BackgroundInfo | null> {
    this.uploading = true
    try {
      const ext = getFileExt(file.name, 'jpg')
      const { info, created } = await uploadBackground(file, ext)
      const exists = this.list.some((b) => b.fileName === info.fileName)
      if (!exists) {
        this.list = [info, ...this.list]
      }
      toast.success(created ? '背景图上传成功' : '相同背景图已存在，已直接复用')
      return info
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '上传背景图失败')
      return null
    } finally {
      this.uploading = false
    }
  }
}

export const background = new BackgroundStore()
