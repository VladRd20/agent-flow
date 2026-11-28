import type { AgentState } from './agent-types'

/** The one human-readable label per agent state, used by every surface (canvas, cards, panels, legend). */
export const STATE_LABEL: Record<AgentState, string> = {
  waiting_permission: 'Needs permission',
  tool_calling: 'Running tool',
  thinking: 'Thinking',
  idle: 'Idle',
  complete: 'Done',
  error: 'Error',
  paused: 'Paused',
}

/** Label for a state string that may be unknown (falls back to a de-snaked, capitalised form, never raw). */
export function stateLabel(state: string | undefined | null): string {
  if (!state) return ''
  const known = (STATE_LABEL as Record<string, string | undefined>)[state]
  if (known) return known
  const t = state.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
