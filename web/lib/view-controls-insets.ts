import type { KeepOutRect } from './layout-insets'

/** Bounding box of several client rects (zero-size ones ignored); null when nothing is visible. */
export function unionRect(rects: Iterable<{ left: number; top: number; right: number; bottom: number; width: number; height: number }>): KeepOutRect | null {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity
  for (const q of rects) {
    if (!(q.width > 0 && q.height > 0)) continue
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom)
  }
  return l === Infinity ? null : { x: l, y: t, w: r - l, h: b - t }
}

/**
 * Fit-to-view insets for the floating view-control group, from its measured rect. Desktop: none
 * (cards route around it via the keep-out rect only, so desktop fitting is unchanged). Phones: a
 * column reserves its side (whichever half it sits in); a row (wider than tall) reserves the
 * strip above it.
 */
export function controlsFitInsets(r: KeepOutRect, vw: number, vh: number, isMobile: boolean): { left: number; right: number; bottom: number } {
  if (!isMobile || !(r.w > 0 && r.h > 0)) return { left: 0, right: 0, bottom: 0 }
  if (r.w > r.h) return { left: 0, right: 0, bottom: Math.max(0, vh - r.y + 24) }
  const onRight = r.x + r.w / 2 > vw / 2
  return onRight
    ? { left: 0, right: Math.max(0, vw - r.x + 8), bottom: 0 }
    : { left: r.x + r.w + 8, right: 0, bottom: 0 }
}
