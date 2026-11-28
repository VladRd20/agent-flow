import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attentionTitle } from './attention-badge'

test('attentionTitle prefixes the waiting count and restores when cleared', () => {
  assert.equal(attentionTitle('Agent Flow', 2), '(2) Needs permission \u00b7 Agent Flow')
  assert.equal(attentionTitle('Agent Flow', 0), 'Agent Flow')
})
