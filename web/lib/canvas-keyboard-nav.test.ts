import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  navigableAgentIds, stepAgentId, canvasKeyAction, describeState, worldToClient,
  createLongPress, longPressStart, longPressMove, longPressCancel, longPressFire, longPressEnd,
} from './canvas-keyboard-nav'

test('navigable ids keep insertion order and skip nodes not faded in', () => {
  const m = new Map([['b', { opacity: 1 }], ['a', { opacity: 0.05 }], ['c', { opacity: 0.6 }]])
  assert.deepEqual(navigableAgentIds(m), ['b', 'c'])
})

test('stepAgentId wraps both ways and starts at the ends without a selection', () => {
  const ids = ['a', 'b', 'c']
  assert.equal(stepAgentId(ids, null, 1), 'a')
  assert.equal(stepAgentId(ids, null, -1), 'c')
  assert.equal(stepAgentId(ids, 'a', 1), 'b')
  assert.equal(stepAgentId(ids, 'c', 1), 'a')
  assert.equal(stepAgentId(ids, 'a', -1), 'c')
  assert.equal(stepAgentId(ids, 'gone', 1), 'a')
  assert.equal(stepAgentId([], 'a', 1), null)
})

test('canvasKeyAction maps arrows, Enter and both context-menu keys', () => {
  assert.equal(canvasKeyAction({ key: 'ArrowRight' }), 'next')
  assert.equal(canvasKeyAction({ key: 'ArrowDown' }), 'next')
  assert.equal(canvasKeyAction({ key: 'ArrowLeft' }), 'prev')
  assert.equal(canvasKeyAction({ key: 'ArrowUp' }), 'prev')
  assert.equal(canvasKeyAction({ key: 'Enter' }), 'open')
  assert.equal(canvasKeyAction({ key: 'ContextMenu' }), 'menu')
  assert.equal(canvasKeyAction({ key: 'F10', shiftKey: true }), 'menu')
  assert.equal(canvasKeyAction({ key: 'F10' }), null)
  assert.equal(canvasKeyAction({ key: 'ArrowRight', ctrlKey: true }), null)
  assert.equal(canvasKeyAction({ key: 'f' }), null, 'no new single-letter keys')
  assert.equal(canvasKeyAction({ key: 'Escape' }), null, 'Escape stays with the global shortcut handler')
})

test('describeState humanises snake case', () => {
  assert.equal(describeState('tool_calling'), 'tool calling')
  assert.equal(describeState('idle'), 'idle')
})

test('worldToClient applies camera then canvas offset', () => {
  assert.deepEqual(worldToClient({ x: 10, y: -20 }, { x: 100, y: 50, scale: 2 }, { left: 5, top: 7 }), { x: 125, y: 17 })
})

test('long-press fires once when held still, and suppresses the following tap', () => {
  const s = createLongPress()
  longPressStart(s, 100, 100)
  assert.equal(longPressMove(s, 103, 102, 8), false, 'small jitter keeps the press')
  assert.equal(longPressFire(s), true)
  assert.equal(longPressFire(s), false, 'never twice')
  assert.equal(longPressEnd(s), true, 'touchend after firing is suppressed')
  assert.equal(longPressEnd(s), false, 'state reset')
})

test('long-press is cancelled by movement, a second touch, or lifting early', () => {
  const moved = createLongPress()
  longPressStart(moved, 0, 0)
  assert.equal(longPressMove(moved, 6, 5, 8), true)
  assert.equal(longPressFire(moved), false)
  assert.equal(longPressEnd(moved), false)

  const pinch = createLongPress()
  longPressStart(pinch, 0, 0)
  longPressCancel(pinch)
  assert.equal(longPressFire(pinch), false)

  const lifted = createLongPress()
  longPressStart(lifted, 0, 0)
  assert.equal(longPressEnd(lifted), false, 'a quick tap is not suppressed')
  assert.equal(longPressFire(lifted), false, 'a late timer after touchend does nothing')
})
