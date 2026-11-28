import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyWaitingEvent, waitingCounts, type WaitingMap } from './session-waiting'

test('real relay payload shapes: idle / complete use name, orchestrator is lowercase, case-insensitive', () => {
  const m: WaitingMap = new Map()
  applyWaitingEvent(m, 'B', 'permission_requested', { agent: 'Orchestrator' })
  assert.equal(applyWaitingEvent(m, 'B', 'agent_idle', { name: 'orchestrator' }), true)
  assert.equal(m.size, 0)
  applyWaitingEvent(m, 'B', 'permission_requested', { agent: 'sub-1' })
  assert.equal(applyWaitingEvent(m, 'B', 'agent_complete', { name: 'Sub-1' }), true)
  applyWaitingEvent(m, 'B', 'permission_requested', { agent: 'sub-1' })
  applyWaitingEvent(m, 'B', 'permission_requested', {})
  assert.equal(applyWaitingEvent(m, 'B', 'agent_complete', { name: 'orchestrator' }), true) // 30-min inactivity complete
  assert.equal(m.size, 0)
})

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
