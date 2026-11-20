import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statusSentence } from './status-sentence'

test('statusSentence omits zero counts and pluralises errors', () => {
  assert.equal(statusSentence(3, 1, 2), '3 active, 1 waiting for permission, 2 errors')
  assert.equal(statusSentence(0, 0, 1), '1 error')
  assert.equal(statusSentence(0, 0, 0), '')
})
