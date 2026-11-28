import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyWaitingEvent, waitingCounts, type WaitingMap } from './session-waiting'

test('permission request sets waiting; tool start / idle / complete clears', () => {
  const m: WaitingMap = new Map()
  assert.equal(applyWaitingEvent(m, 'B', 'permission_requested', { agent: 'orchestrator' }), true)
  assert.equal(applyWaitingEvent(m, 'B', 'permission_requested', { agent: 'orchestrator' }), false)
  assert.deepEqual([...waitingCounts(m)], [['B', 1]])
  assert.equal(applyWaitingEvent(m, 'B', 'tool_call_start', { agent: 'other' }), false)
  assert.equal(applyWaitingEvent(m, 'B', 'tool_call_end', { agent: 'orchestrator' }), true)
  assert.equal(waitingCounts(m).size, 0)
  applyWaitingEvent(m, 'B', 'permission_requested', {})
  assert.equal(applyWaitingEvent(m, 'B', 'agent_complete', { sessionEnd: true }), true)
  assert.equal(m.size, 0)
})
