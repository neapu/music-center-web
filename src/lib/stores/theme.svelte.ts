export type ThemeId =
  | 'light-indigo'
  | 'light-rose'
  | 'light-emerald'
  | 'dark-indigo'
  | 'dark-amber'
  | 'dark-teal'

export interface ThemeOption {
  id: ThemeId
  name: string
  mode: 'light' | 'dark'
  accent: string
  previewBg: string
  previewCard: string
}

export const THEMES: ThemeOption[] = [
  {
    id: 'light-indigo',
    name: '晴空靛蓝',
    mode: 'light',
    accent: '#4f46e5',
    previewBg: 'linear-gradient(135deg, #eef2ff, #e0f2fe)',
    previewCard: 'rgba(255, 255, 255, 0.86)',
  },
  {
    id: 'light-rose',
    name: '樱花粉黛',
    mode: 'light',
    accent: '#e11d48',
    previewBg: 'linear-gradient(135deg, #fff1f2, #fef3c7)',
    previewCard: 'rgba(255, 255, 255, 0.86)',
  },
  {
    id: 'light-emerald',
    name: '森系薄荷',
    mode: 'light',
    accent: '#059669',
    previewBg: 'linear-gradient(135deg, #ecfdf5, #e0f2fe)',
    previewCard: 'rgba(255, 255, 255, 0.86)',
  },
  {
    id: 'dark-indigo',
    name: '午夜星云',
    mode: 'dark',
    accent: '#818cf8',
    previewBg: 'linear-gradient(135deg, #0b1020, #1e1b4b)',
    previewCard: 'rgba(24, 30, 48, 0.86)',
  },
  {
    id: 'dark-amber',
    name: '琥珀黑胶',
    mode: 'dark',
    accent: '#f59e0b',
    previewBg: 'linear-gradient(135deg, #171310, #2c1f14)',
    previewCard: 'rgba(34, 28, 22, 0.88)',
  },
  {
    id: 'dark-teal',
    name: '极光深海',
    mode: 'dark',
    accent: '#2dd4bf',
    previewBg: 'linear-gradient(135deg, #09151c, #0f2933)',
    previewCard: 'rgba(18, 34, 43, 0.88)',
  },
]

const STORAGE_KEY = 'music-center.theme.v1'
const VALID_THEMES = new Set<ThemeId>(THEMES.map((t) => t.id))

function loadSavedTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) as ThemeId | null
    if (raw && VALID_THEMES.has(raw)) return raw
  } catch {
    // ignore storage errors
  }
  return 'light-indigo'
}

class ThemeStore {
  current = $state<ThemeId>('light-indigo')
  private lastLight: ThemeId = 'light-indigo'
  private lastDark: ThemeId = 'dark-indigo'

  isDark = $derived(
    THEMES.find((t) => t.id === this.current)?.mode === 'dark',
  )

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = loadSavedTheme()
      this.apply(saved, false)
    }
  }

  private apply(id: ThemeId, persist = true): void {
    this.current = id
    const opt = THEMES.find((t) => t.id === id)
    if (opt?.mode === 'dark') {
      this.lastDark = id
    } else {
      this.lastLight = id
    }

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = id
      document.documentElement.style.colorScheme = opt?.mode ?? 'light'
    }
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, id)
      } catch {
        // ignore
      }
    }
  }

  setTheme(id: ThemeId): void {
    if (!VALID_THEMES.has(id)) return
    this.apply(id, true)
  }

  toggleDarkMode(): void {
    this.setTheme(this.isDark ? this.lastLight : this.lastDark)
  }
}

export const theme = new ThemeStore()
