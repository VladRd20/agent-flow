import { test } from 'node:test'
import assert from 'node:assert/strict'
import { menuKeyAction, shouldFlipUp } from './menu-keys'

test('arrow keys wrap', () => {
  assert.deepEqual(menuKeyAction('ArrowDown', 2, 3), { type: 'focus', index: 0 })
  assert.deepEqual(menuKeyAction('ArrowUp', 0, 3), { type: 'focus', index: 2 })
  assert.deepEqual(menuKeyAction('ArrowDown', 0, 3), { type: 'focus', index: 1 })
})

test('Home/End', () => {
  assert.deepEqual(menuKeyAction('Home', 2, 4), { type: 'focus', index: 0 })
  assert.deepEqual(menuKeyAction('End', 0, 4), { type: 'focus', index: 3 })
})

test('Tab and Escape close, others ignored', () => {
  assert.deepEqual(menuKeyAction('Tab', 0, 3), { type: 'close' })
  assert.deepEqual(menuKeyAction('Escape', 0, 3), { type: 'close' })
  assert.deepEqual(menuKeyAction('a', 0, 3), { type: 'none' })
  assert.deepEqual(menuKeyAction('ArrowDown', 0, 0), { type: 'none' })
})

test('invalid current index falls back to first', () => {
  assert.deepEqual(menuKeyAction('ArrowDown', -1, 3), { type: 'focus', index: 1 })
})

test('shouldFlipUp', () => {
  assert.equal(shouldFlipUp(100, 80, 400), false)
  assert.equal(shouldFlipUp(350, 80, 400), true)
  assert.equal(shouldFlipUp(50, 80, 100), false) // no room above either
})
