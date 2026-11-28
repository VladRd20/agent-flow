/** Per-session "agents waiting for permission" tracker, fed by the raw event stream so sessions that are
 *  not simulated (single-session view, other tabs) still show waiting state. Pure; the bridge owns the Map. */
export type WaitingMap = Map<string, Set<string>>

const CLEARING = new Set(['agent_idle', 'agent_complete', 'tool_call_start', 'tool_call_end', 'tool_call_result'])

/** Applies one event. Returns true when the set of waiting agents of `sessionId` changed. */
export function applyWaitingEvent(map: WaitingMap, sessionId: string, type: string, payload: Record<string, unknown>): boolean {
  const agent = typeof payload.agent === 'string' && payload.agent ? payload.agent : 'Orchestrator'
  if (type === 'permission_requested') {
    let set = map.get(sessionId)
    if (!set) { set = new Set(); map.set(sessionId, set) }
    if (set.has(agent)) return false
    set.add(agent)
    return true
  }
  const set = map.get(sessionId)
  if (!set || set.size === 0) return false
  if (type === 'agent_complete' && payload.sessionEnd === true) { map.delete(sessionId); return true }
  if (!CLEARING.has(type)) return false
  const changed = set.delete(agent)
  if (set.size === 0) map.delete(sessionId)
  return changed
}

export function waitingCounts(map: WaitingMap): Map<string, number> {
  const out = new Map<string, number>()
  for (const [id, set] of map) if (set.size > 0) out.set(id, set.size)
  return out
}
