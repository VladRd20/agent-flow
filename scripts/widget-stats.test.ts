import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WidgetStatsTracker } from './widget-stats'

const spawn = (sessionId: string, name: string, isMain = false) => ({ type: 'agent_spawn', sessionId, payload: { name, isMain } })
const done = (sessionId: string, name: string) => ({ type: 'agent_complete', sessionId, payload: { name } })

test('empty tracker', () => {
  assert.deepEqual(new WidgetStatsTracker().snapshot(1000), { activeSessions: 0, runningSubagents: 0, toolCallsPerMin: 0, lastActivityAgeSec: null })
})

test('counts sessions and subagents, completion removes them', () => {
  const t = new WidgetStatsTracker()
  t.observe(spawn('a', 'orchestrator', true), 0)
  t.observe(spawn('a', 'w1'), 0)
  t.observe(spawn('a', 'w2'), 0)
  t.observe(spawn('b', 'orchestrator', true), 0)
  assert.deepEqual(t.snapshot(0), { activeSessions: 2, runningSubagents: 2, toolCallsPerMin: 0, lastActivityAgeSec: 0 })
  t.observe(done('a', 'w1'), 1000)
  assert.equal(t.snapshot(1000).runningSubagents, 1)
  t.observe(done('a', 'orchestrator'), 2000)
  const s = t.snapshot(2000)
  assert.equal(s.activeSessions, 1)
  assert.equal(s.runningSubagents, 0)
})

test('toolCallsPerMin counts tool_call_start in last 60s only', () => {
  const t = new WidgetStatsTracker()
  t.observe({ type: 'tool_call_start', sessionId: 'a', payload: {} }, 1000)
  t.observe({ type: 'tool_call_start', sessionId: 'a', payload: {} }, 30_000)
  t.observe({ type: 'tool_call_end', sessionId: 'a', payload: {} }, 31_000)
  assert.equal(t.snapshot(40_000).toolCallsPerMin, 2)
  assert.equal(t.snapshot(61_000).toolCallsPerMin, 1) // 1000 is exactly 60s old: dropped
  assert.equal(t.snapshot(95_000).toolCallsPerMin, 0)
})

test('lastActivityAgeSec floors and tracks any event', () => {
  const t = new WidgetStatsTracker()
  t.observe({ type: 'context_update', payload: {} }, 10_000)
  assert.equal(t.snapshot(12_900).lastActivityAgeSec, 2)
})

test('stale sessions are dropped', () => {
  const t = new WidgetStatsTracker()
  t.observe(spawn('a', 'orchestrator', true), 0)
  assert.equal(t.snapshot(7 * 3600_000).activeSessions, 0)
})

test('snapshot exposes only the four numeric fields', () => {
  const t = new WidgetStatsTracker()
  t.observe({ type: 'tool_call_start', sessionId: 'secret-id', payload: { args: 'C:\secret', name: 'secret-name' } }, 0)
  assert.deepEqual(Object.keys(t.snapshot(0)).sort(), ['activeSessions', 'lastActivityAgeSec', 'runningSubagents', 'toolCallsPerMin'])
})
