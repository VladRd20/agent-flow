import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contrastOnPanel, dimToward } from './dim-color'
import { COLORS } from './colors'

test('dimmed output is solid #rrggbb and meets 4.5:1', () => {
  for (const c of ['#66ccff', '#ffbb44', '#ff5566', '#888899', '#c0a0e0', '#66ffaa']) {
    const out = dimToward(c, 0.6)
    assert.match(out, /^#[0-9a-f]{6}$/)
    assert.ok(contrastOnPanel(out) >= 4.5, `${c} -> ${out}`)
  }
})
test('keeps already-bright colours when strength is 1', () => {
  assert.equal(dimToward('#66ccff', 1), '#66ccff')
})
test('panel text tokens meet 4.5:1', () => {
  for (const k of ['panelReadsText', 'panelEditsText', 'toolResultOk', 'toolArgsText', 'thinkingPreviewDim'] as const) {
    assert.ok(contrastOnPanel(COLORS[k]) >= 4.5, k)
  }
})
