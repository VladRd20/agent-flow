/** Pure key logic for role="menu" popovers (roving focus). */
export type MenuKeyResult =
  | { type: 'focus'; index: number }
  | { type: 'close' }
  | { type: 'none' }

/** Decide what a key press does in a menu with `count` items whose active index is `current`. */
export function menuKeyAction(key: string, current: number, count: number): MenuKeyResult {
  if (key === 'Escape' || key === 'Tab') return { type: 'close' }
  if (count <= 0) return { type: 'none' }
  const cur = current < 0 || current >= count ? 0 : current
  switch (key) {
    case 'ArrowDown': return { type: 'focus', index: (cur + 1) % count }
    case 'ArrowUp': return { type: 'focus', index: (cur - 1 + count) % count }
    case 'Home': return { type: 'focus', index: 0 }
    case 'End': return { type: 'focus', index: count - 1 }
    default: return { type: 'none' }
  }
}

/** Open the menu upward when it would run past `limitBottom` (viewport bottom or control-bar top). */
export function shouldFlipUp(y: number, menuHeight: number, limitBottom: number, limitTop = 0): boolean {
  if (y + menuHeight <= limitBottom) return false
  return y - menuHeight >= limitTop
}

/**
 * Top edge for a fixed menu opened at `y`: null keeps `y`; otherwise flip above `y`, or, when it fits
 * neither side, pin it so its bottom sits at `limitBottom` (never above `limitTop`).
 */
export function placeMenuTop(y: number, menuHeight: number, limitBottom: number, limitTop = 0): number | null {
  if (y + menuHeight <= limitBottom) return null
  if (y - menuHeight >= limitTop) return y - menuHeight
  return Math.max(limitTop, limitBottom - menuHeight)
}
