import type { RouteId } from '../types'

const VALID_ROUTES = new Set<RouteId>([
  'now-playing',
  'library',
  'playlists',
  'cd',
  'upload',
  'backgrounds',
  'system',
])

function readHashRoute(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as RouteId
  return VALID_ROUTES.has(raw) ? raw : 'library'
}

class RouterStore {
  current = $state<RouteId>('library')

  constructor() {
    if (typeof window !== 'undefined') {
      this.current = readHashRoute()
      window.addEventListener('hashchange', () => {
        this.current = readHashRoute()
      })
    }
  }

  navigate(route: RouteId): void {
    if (this.current === route) return
    this.current = route
    if (typeof window !== 'undefined') {
      window.location.hash = `#/${route}`
    }
  }
}

export const router = new RouterStore()
