import type { SessionInfo } from '@/lib/bridge-types'

/** Counts for the All tab label: sessions that are running now vs. all sessions. */
export function sessionCounts(sessions: ReadonlyArray<Pick<SessionInfo, 'status'>>): { live: number; total: number } {
  let live = 0
  for (const s of sessions) if (s.status === 'active') live++
  return { live, total: sessions.length }
}

/** Visible label of the All tab: "All · 3 live / 12", or "All · 12" when nothing is running. */
export function allTabLabel(live: number, total: number): string {
  return live > 0 ? `All · ${live} live / ${total}` : `All · ${total}`
}

/** Session ids that currently have an agent waiting for permission. In the All view agents carry their
 *  sessionId; in a single-session view every agent belongs to the selected tab. */
export function waitingSessionIdsOf(
  agents: ReadonlyMap<string, { state: string; sessionId?: string }>,
  selectedSessionId: string | null,
  allId: string,
): Set<string> {
  const out = new Set<string>()
  for (const a of agents.values()) {
    if (a.state !== 'waiting_permission') continue
    if (a.sessionId) out.add(a.sessionId)
    else if (selectedSessionId && selectedSessionId !== allId) out.add(selectedSessionId)
  }
  return out
}

/** The next session (after the selected one, wrapping) that has an agent waiting; null when none other. */
export function nextWaitingSessionId(
  sessions: ReadonlyArray<Pick<SessionInfo, 'id'>>,
  waiting: ReadonlySet<string>,
  selectedId: string | null,
): string | null {
  const n = sessions.length
  if (n === 0) return null
  const start = sessions.findIndex(s => s.id === selectedId)
  for (let step = 1; step <= n; step++) {
    const s = sessions[(start + step + n) % n]
    if (waiting.has(s.id) && s.id !== selectedId) return s.id
  }
  return null
}

/** The next running (active) session after the selected one, wrapping around; null when there is none
 *  other than the selected session. When the All view (or an unknown id) is selected, starts from the first. */
export function nextRunningSessionId(
  sessions: ReadonlyArray<Pick<SessionInfo, 'id' | 'status'>>,
  selectedId: string | null,
): string | null {
  const n = sessions.length
  if (n === 0) return null
  const start = sessions.findIndex(s => s.id === selectedId)
  for (let step = 1; step <= n; step++) {
    const s = sessions[(start + step + n) % n]
    if (s.status === 'active' && s.id !== selectedId) return s.id
  }
  return null
}
