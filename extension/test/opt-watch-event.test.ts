import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { shouldRescanOnWatchEvent } from '../src/subagent-watcher'

describe('shouldRescanOnWatchEvent', () => {
  it('rescans on rename', () => assert.equal(shouldRescanOnWatchEvent('rename', 'a\b.jsonl'), true))
  it('skips named change (append)', () => assert.equal(shouldRescanOnWatchEvent('change', 'a\b.jsonl'), false))
  it('rescans on null-filename change (Windows overflow)', () => {
    assert.equal(shouldRescanOnWatchEvent('change', null), true)
    assert.equal(shouldRescanOnWatchEvent('change', undefined), true)
  })
  it('rescans when event type unknown', () => assert.equal(shouldRescanOnWatchEvent(undefined, 'x'), true))
})
