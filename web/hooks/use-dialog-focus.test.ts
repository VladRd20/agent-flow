import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shouldRestoreDialogFocus } from './use-dialog-focus'

const el = (extra: object = {}) => ({ isConnected: true, focus: () => {}, tagName: 'BUTTON', ...extra })

test('restores when focus dropped to body', () => {
  assert.equal(shouldRestoreDialogFocus(el({ tagName: 'BODY' }), el(), false), true)
  assert.equal(shouldRestoreDialogFocus(null, el(), false), true)
})
test('restores when focus was still inside the dialog', () => {
  assert.equal(shouldRestoreDialogFocus(el(), el(), true), true)
})
test('does not steal focus the user moved elsewhere', () => {
  assert.equal(shouldRestoreDialogFocus(el(), el(), false), false)
})
test('skips missing or detached opener', () => {
  assert.equal(shouldRestoreDialogFocus(null, null, true), false)
  assert.equal(shouldRestoreDialogFocus(null, el({ isConnected: false }), true), false)
})
