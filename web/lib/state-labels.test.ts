import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STATE_LABEL, stateLabel } from './state-labels'
import { COLORS } from './colors'

test('every state has a human label, never a raw snake_case string', () => {
  for (const label of Object.values(STATE_LABEL)) assert.ok(!label.includes('_') && /^[A-Z]/.test(label))
  assert.equal(stateLabel('waiting_permission'), 'Needs permission')
  assert.equal(stateLabel('some_new_state'), 'Some new state')
  assert.equal(stateLabel(undefined), '')
})

function lab(hex: string): [number, number, number] {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number]
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

test('agent-state colours are pairwise distinguishable (CIE76 deltaE >= 15)', () => {
  const states = ['idle', 'thinking', 'tool_calling', 'complete', 'error', 'paused', 'waiting_permission'] as const
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      const a = lab(COLORS[states[i]!]), b = lab(COLORS[states[j]!])
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      assert.ok(d >= 15, `${states[i]} vs ${states[j]} deltaE ${d.toFixed(1)}`)
    }
  }
})
