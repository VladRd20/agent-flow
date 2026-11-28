import { waitingSessionIdsOf, nextWaitingSessionId } from './session-nav'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allTabLabel, nextRunningSessionId, sessionCounts } from './session-nav'

const S = (id: string, status: 'active' | 'completed') => ({ id, status }) as { id: string; status: 'active' | 'completed' }

test('allTabLabel shows live/total only when something is running', () => {
  assert.equal(allTabLabel(3, 12), 'All · 3 live / 12')
  assert.equal(allTabLabel(0, 12), 'All · 12')
})

test('sessionCounts', () => {
  assert.deepEqual(sessionCounts([S('a', 'active'), S('b', 'completed'), S('c', 'active')]), { live: 2, total: 3 })
})

test('nextRunningSessionId cycles active sessions', () => {
  const ss = [S('a', 'completed'), S('b', 'active'), S('c', 'completed'), S('d', 'active')]
  assert.equal(nextRunningSessionId(ss, '__all__'), 'b')
  assert.equal(nextRunningSessionId(ss, 'b'), 'd')
  assert.equal(nextRunningSessionId(ss, 'd'), 'b')
  assert.equal(nextRunningSessionId(ss, 'c'), 'd')
})

test('nextRunningSessionId returns null with no other running session', () => {
  assert.equal(nextRunningSessionId([S('a', 'completed')], null), null)
  assert.equal(nextRunningSessionId([S('a', 'active')], 'a'), null)
  assert.equal(nextRunningSessionId([], null), null)
})

test('waitingSessionIdsOf groups waiting agents by session (All view) or the selected tab (single view)', () => {
  const agents = new Map<string, { state: string; sessionId?: string }>([
    ['a', { state: 'waiting_permission', sessionId: 's1' }],
    ['b', { state: 'thinking', sessionId: 's2' }],
    ['c', { state: 'waiting_permission' }],
  ])
  assert.deepEqual([...waitingSessionIdsOf(agents, '__all__', '__all__')], ['s1'])
  assert.deepEqual([...waitingSessionIdsOf(agents, 's9', '__all__')].sort(), ['s1', 's9'])
})

test('nextWaitingSessionId wraps and skips the selected session', () => {
  const sessions = [{ id: 's1' }, { id: 's2' }, { id: 's3' }]
  assert.equal(nextWaitingSessionId(sessions, new Set(['s1', 's3']), 's1'), 's3')
  assert.equal(nextWaitingSessionId(sessions, new Set(['s1']), 's1'), null)
  assert.equal(nextWaitingSessionId(sessions, new Set(['s1']), '__all__'), 's1')
})
