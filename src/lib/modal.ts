export function createOverlayDismiss(onClose: () => void) {
  let pointerDownOnOverlay = false

  return {
    onpointerdown(e: PointerEvent): void {
      pointerDownOnOverlay = e.target === e.currentTarget
    },
    onclick(e: MouseEvent): void {
      if (pointerDownOnOverlay && e.target === e.currentTarget) {
        onClose()
      }
      pointerDownOnOverlay = false
    },
  }
}
