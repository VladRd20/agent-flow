/**
 * Counts-only stats for the desktop widget feed (GET /stats).
 * Keeps only session-id/agent-name keys and timestamps in memory; nothing is
 * persisted and nothing derived from here ever carries names, prompts, paths
 * or tool arguments.
 */
export interface WidgetStats {
  activeSessions: number
  runningSubagents: number
  toolCallsPerMin: number
  /** Seconds since the last event of any kind; null if none seen yet. */
  lastActivityAgeSec: number | null
}

interface StatEvent {
  type: string
  payload?: Record<string, unknown>
  sessionId?: string
}

const WINDOW_MS = 60_000
const MAX_TOOL_STAMPS = 20_000
const MAX_SESSIONS = 1000
const STALE_SESSION_MS = 6 * 60 * 60_000
const MAIN = 'orchestrator'

interface SessionState {
  mainActive: boolean
  subagents: Set<string>
  lastSeen: number
}

export class WidgetStatsTracker {
  private toolStamps: number[] = []
  private sessions = new Map<string, SessionState>()
  private lastEventAt: number | null = null

  observe(event: StatEvent, now: number = Date.now()): void {
    this.lastEventAt = now
    if (event.type === 'tool_call_start') {
      this.toolStamps.push(now)
      if (this.toolStamps.length > MAX_TOOL_STAMPS) this.toolStamps.splice(0, this.toolStamps.length - MAX_TOOL_STAMPS)
    }
    const sid = event.sessionId
    if (!sid) return
    if (event.type !== 'agent_spawn' && event.type !== 'agent_complete') {
      const s = this.sessions.get(sid)
      if (s) s.lastSeen = now
      return
    }
    let s = this.sessions.get(sid)
    if (!s) {
      if (this.sessions.size >= MAX_SESSIONS) {
        const oldest = this.sessions.keys().next().value
        if (oldest !== undefined) this.sessions.delete(oldest)
      }
      s = { mainActive: false, subagents: new Set(), lastSeen: now }
      this.sessions.set(sid, s)
    }
    s.lastSeen = now
    const p = event.payload ?? {}
    const name = typeof p.name === 'string' ? p.name : ''
    const isMain = p.isMain === true || name === MAIN
    if (event.type === 'agent_spawn') {
      if (isMain) s.mainActive = true
      else if (name) s.subagents.add(name)
    } else if (isMain) {
      s.mainActive = false
      s.subagents.clear() // a finished session has no running children
    } else if (name) {
      s.subagents.delete(name)
    }
  }

  snapshot(now: number = Date.now()): WidgetStats {
    const cutoff = now - WINDOW_MS
    let i = 0
    while (i < this.toolStamps.length && this.toolStamps[i] <= cutoff) i++
    if (i > 0) this.toolStamps.splice(0, i)
    let active = 0
    let running = 0
    for (const [sid, s] of this.sessions) {
      if (now - s.lastSeen > STALE_SESSION_MS) { this.sessions.delete(sid); continue }
      if (s.mainActive) { active++; running += s.subagents.size }
    }
    return {
      activeSessions: active,
      runningSubagents: running,
      toolCallsPerMin: this.toolStamps.length,
      lastActivityAgeSec: this.lastEventAt === null ? null : Math.max(0, Math.floor((now - this.lastEventAt) / 1000)),
    }
  }
}
