export type ToastType = 'info' | 'success' | 'error'

export interface ToastItem {
  id: number
  type: ToastType
  message: string
}

class ToastStore {
  items = $state<ToastItem[]>([])
  private seq = 0

  push(message: string, type: ToastType = 'info', durationMs = 3600): void {
    const id = ++this.seq
    this.items = [...this.items, { id, type, message }]
    if (durationMs > 0) {
      setTimeout(() => {
        this.dismiss(id)
      }, durationMs)
    }
  }

  success(message: string): void {
    this.push(message, 'success', 3000)
  }

  error(message: string): void {
    this.push(message, 'error', 4800)
  }

  info(message: string): void {
    this.push(message, 'info', 3000)
  }

  dismiss(id: number): void {
    this.items = this.items.filter((item) => item.id !== id)
  }
}

export const toast = new ToastStore()
