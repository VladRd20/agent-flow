/**
 * Pure helpers for keyboard and long-press access to the agent graph canvas.
 * Kept DOM-free so the ordering and gesture rules are unit-testable.
 */

export interface NavAgent {
  opacity: number
}

/** Agents reachable by arrow keys: map insertion order, skipping nodes that have not faded in yet. */
export function navigableAgentIds(agents: ReadonlyMap<string, NavAgent>): string[] {
  const ids: string[] = []
  for (const [id, a] of agents) if (a.opacity > 0.1) ids.push(id)
  return ids
}

/**
 * Next (`dir` 1) or previous (`dir` -1) id after `currentId`, wrapping. With no current id
 * (or one no longer in the list) forward starts at the first agent and backward at the last.
 */
export function stepAgentId(ids: readonly string[], currentId: string | null, dir: 1 | -1): string | null {
  if (ids.length === 0) return null
  const i = currentId ? ids.indexOf(currentId) : -1
  if (i < 0) return dir === 1 ? ids[0] : ids[ids.length - 1]
  return ids[(i + dir + ids.length) % ids.length]
}

export type CanvasKeyAction = 'next' | 'prev' | 'open' | 'menu' | null

/** Maps a keydown on the focused canvas to an action. Modified arrows/Enter are left to the browser. */
export function canvasKeyAction(e: { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): CanvasKeyAction {
  if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) return 'menu'
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return 'next'
    case 'ArrowLeft':
    case 'ArrowUp':
      return 'prev'
    case 'Enter':
      return 'open'
    default:
      return null
  }
}

/** Human-readable agent state for the live region ("tool_calling" -> "tool calling"). */
export function describeState(state: string): string {
  return state.replace(/_/g, ' ')
}

/** Screen (client) position of a world point under a camera transform, offset by the canvas rect. */
export function worldToClient(
  p: { x: number; y: number },
  t: { x: number; y: number; scale: number },
  rect: { left: number; top: number },
): { x: number; y: number } {
  return { x: rect.left + t.x + p.x * t.scale, y: rect.top + t.y + p.y * t.scale }
}

// ─── Touch long-press ────────────────────────────────────────────────────────

export const LONG_PRESS_MS = 500

export interface LongPressState {
  /** A press is armed and its timer has not fired or been cancelled */
  pending: boolean
  /** The press fired: the following touchend must not tap-select or commit a drag */
  fired: boolean
  startX: number
  startY: number
}

export function createLongPress(): LongPressState {
  return { pending: false, fired: false, startX: 0, startY: 0 }
}

/** Arm a press at a touch point (only call when the touch landed on a node). */
export function longPressStart(s: LongPressState, x: number, y: number): void {
  s.pending = true
  s.fired = false
  s.startX = x
  s.startY = y
}

/** Finger moved: cancel once it travels beyond `thresholdPx` (Manhattan, matching the drag threshold). Returns true if cancelled now. */
export function longPressMove(s: LongPressState, x: number, y: number, thresholdPx: number): boolean {
  if (!s.pending) return false
  if (Math.abs(x - s.startX) + Math.abs(y - s.startY) > thresholdPx) {
    s.pending = false
    return true
  }
  return false
}

/** Second finger, touchend or touchcancel before the timer: drop the press. */
export function longPressCancel(s: LongPressState): void {
  s.pending = false
}

/** Timer elapsed. Returns true when the context menu should open (press still pending). */
export function longPressFire(s: LongPressState): boolean {
  if (!s.pending) return false
  s.pending = false
  s.fired = true
  return true
}

/** Touch sequence ended. Returns true if the press fired (so the caller suppresses tap/drag); resets the state. */
export function longPressEnd(s: LongPressState): boolean {
  const fired = s.fired
  s.pending = false
  s.fired = false
  return fired
}
