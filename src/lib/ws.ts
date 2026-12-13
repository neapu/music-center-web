import type {
  BackgroundInfo,
  CdStatus,
  MusicInfo,
  PlayerState,
  PlaylistDetail,
  ServerWsMessage,
  StateChangeReason,
  WsConnectionStatus,
} from './types'

export interface PlayerWsHandlers {
  onStatusChange?: (status: WsConnectionStatus) => void
  onState?: (state: PlayerState, reason: StateChangeReason) => void
  onSyncMeta?: (revision: number) => void
  onProgress?: (position: number, duration: number) => void
  onCdStatus?: (status: CdStatus) => void
  onMusicCreated?: (music: MusicInfo, revision: number) => void
  onMusicUpdated?: (music: MusicInfo, revision: number) => void
  onMusicDeleted?: (hash: string, revision: number) => void
  onPlaylistCreated?: (playlist: PlaylistDetail, revision: number) => void
  onPlaylistUpdated?: (playlist: PlaylistDetail, revision: number) => void
  onPlaylistDeleted?: (id: string, revision: number) => void
  onBackgroundCreated?: (info: BackgroundInfo, revision: number) => void
  onError?: (message: string) => void
}

interface PendingRequest {
  resolve: () => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class PlayerWsClient {
  private ws: WebSocket | null = null
  private closedManually = false
  private reconnectDelay = 1000
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reqSeq = 0
  private pending = new Map<string, PendingRequest>()
  private readonly handlers: PlayerWsHandlers

  constructor(handlers: PlayerWsHandlers) {
    this.handlers = handlers
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}/ws`
  }

  connect(): void {
    this.closedManually = false
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return
    }

    this.handlers.onStatusChange?.('connecting')
    const ws = new WebSocket(this.getWsUrl())
    this.ws = ws

    ws.onopen = () => {
      this.reconnectDelay = 1000
      this.handlers.onStatusChange?.('connected')
      // Fetch initial CD status alongside the auto-pushed player state
      void this.sendCommand('getCdStatus').catch(() => {})
    }

    ws.onmessage = (event) => {
      let msg: ServerWsMessage
      try {
        msg = JSON.parse(String(event.data)) as ServerWsMessage
      } catch {
        return
      }

      switch (msg.type) {
        case 'state':
          this.handlers.onState?.(msg.data, msg.reason)
          break
        case 'sync_meta':
          this.handlers.onSyncMeta?.(msg.data.revision)
          break
        case 'progress':
          this.handlers.onProgress?.(msg.data.position, msg.data.duration)
          break
        case 'cd_status':
          this.handlers.onCdStatus?.(msg.data)
          break
        case 'music_created':
          this.handlers.onMusicCreated?.(msg.data, msg.revision)
          break
        case 'music_updated':
          this.handlers.onMusicUpdated?.(msg.data, msg.revision)
          break
        case 'music_deleted':
          this.handlers.onMusicDeleted?.(msg.data.hash, msg.revision)
          break
        case 'playlist_created':
          this.handlers.onPlaylistCreated?.(msg.data, msg.revision)
          break
        case 'playlist_updated':
          this.handlers.onPlaylistUpdated?.(msg.data, msg.revision)
          break
        case 'playlist_deleted':
          this.handlers.onPlaylistDeleted?.(msg.data.id, msg.revision)
          break
        case 'background_created':
          this.handlers.onBackgroundCreated?.(msg.data, msg.revision)
          break
        case 'ack': {
          const entry = this.pending.get(msg.requestId)
          if (entry) {
            clearTimeout(entry.timer)
            this.pending.delete(msg.requestId)
            entry.resolve()
          }
          break
        }
        case 'error': {
          if (msg.requestId) {
            const entry = this.pending.get(msg.requestId)
            if (entry) {
              clearTimeout(entry.timer)
              this.pending.delete(msg.requestId)
              entry.reject(new Error(msg.message))
              break
            }
          }
          this.handlers.onError?.(msg.message)
          break
        }
      }
    }

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null
      }
      this.rejectAllPending(new Error('WebSocket 连接已断开'))
      this.handlers.onStatusChange?.('disconnected')
      if (!this.closedManually) {
        this.scheduleReconnect()
      }
    }

    ws.onerror = () => {
      // onclose handles cleanup and reconnect
    }
  }

  reconnectNow(): void {
    this.disconnect()
    this.reconnectDelay = 1000
    this.connect()
  }

  disconnect(): void {
    this.closedManually = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    this.rejectAllPending(new Error('WebSocket 连接已关闭'))
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    this.handlers.onStatusChange?.('disconnected')
  }

  sendCommand(
    action: string,
    payload: Record<string, unknown> = {},
  ): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('尚未连接到播放服务'))
    }

    const requestId = `req-${++this.reqSeq}-${Date.now()}`
    const message = JSON.stringify({ action, requestId, ...payload })

    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId)
        reject(new Error(`指令 ${action} 响应超时`))
      }, 8000)

      this.pending.set(requestId, { resolve, reject, timer })
      this.ws?.send(message)
    })
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return
    const delay = this.reconnectDelay
    this.reconnectDelay = Math.min(this.reconnectDelay * 1.8, 10000)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (!this.closedManually) {
        this.connect()
      }
    }, delay)
  }

  private rejectAllPending(err: Error): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer)
      entry.reject(err)
    }
    this.pending.clear()
  }
}
