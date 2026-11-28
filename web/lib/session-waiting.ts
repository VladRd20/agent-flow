/** Per-session "agents waiting for permission" tracker, fed by the raw event stream so sessions that are
 *  not simulated (single-session view, other tabs) still show waiting state. Pure; the bridge owns the Map. */
export type WaitingMap = Map<string, Set<string>>

const ORCHESTRATOR = 'orchestrator'
const CLEARING = new Set(['agent_idle', 'agent_complete', 'tool_call_start', 'tool_call_end', 'tool_call_result'])

/** The relay names events' agent in `agent` (tool/permission events) or `name` (idle/complete); case differs between hook paths. */
function agentKey(payload: Record<string, unknown>): string | null {
  const v = payload.agent ?? payload.name
  return typeof v === 'string' && v ? v.toLowerCase() : null
}

/** Applies one event. Returns true when the set of waiting agents of `sessionId` changed. */
export function applyWaitingEvent(map: WaitingMap, sessionId: string, type: string, payload: Record<string, unknown>): boolean {
  const agent = agentKey(payload)
  if (type === 'permission_requested') {
    const key = agent ?? ORCHESTRATOR
    let set = map.get(sessionId)
    if (!set) { set = new Set(); map.set(sessionId, set) }
    if (set.has(key)) return false
    set.add(key)
    return true
  }
  const set = map.get(sessionId)
  if (!set || set.size === 0) return false
  // The orchestrator finishing (inactivity timeout, /clear, session end) ends every wait in its session
  if (type === 'agent_complete' && (payload.sessionEnd === true || agent === ORCHESTRATOR)) { map.delete(sessionId); return true }
  if (!CLEARING.has(type) || !agent) return false
  const changed = set.delete(agent)
  if (set.size === 0) map.delete(sessionId)
  return changed
}

export function waitingCounts(map: WaitingMap): Map<string, number> {
  const out = new Map<string, number>()
  for (const [id, set] of map) if (set.size > 0) out.set(id, set.size)
  return out
}
