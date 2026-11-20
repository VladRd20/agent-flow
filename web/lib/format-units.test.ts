import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatTokens, formatDuration } from './utils'

test('formatTokens matches the compact chip format', () => {
  assert.equal(formatTokens(0), '0')
  assert.equal(formatTokens(842), '842')
  assert.equal(formatTokens(12_900), '12.9k')
  assert.equal(formatTokens(128_500), '129k')
  assert.equal(formatTokens(1_800_000), '1.8M')
})

test('formatDuration scales units with size', () => {
  assert.equal(formatDuration(4.32), '4.3s')
  assert.equal(formatDuration(42.9), '42s')
  assert.equal(formatDuration(252), '4m 12s')
  assert.equal(formatDuration(4521.3), '1h 15m')
  assert.equal(formatDuration(-1), '0s')
  assert.equal(formatDuration(Number.NaN), '0s')
})
