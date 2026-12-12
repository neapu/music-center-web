import { fetchHealth, fetchSystemInfo } from '../api'
import type { HealthInfo, SystemInfo } from '../types'
import { toast } from './toast.svelte'

class SystemStore {
  health = $state<HealthInfo | null>(null)
  info = $state<SystemInfo | null>(null)
  loading = $state(false)
  lastUpdated = $state<number | null>(null)

  async load(silent = false): Promise<void> {
    if (!silent) this.loading = true
    try {
      const [health, info] = await Promise.all([
        fetchHealth(),
        fetchSystemInfo(),
      ])
      this.health = health
      this.info = info
      this.lastUpdated = Date.now()
    } catch (err) {
      if (!silent) {
        toast.error(err instanceof Error ? err.message : '获取系统信息失败')
      }
    } finally {
      this.loading = false
    }
  }
}

export const system = new SystemStore()
