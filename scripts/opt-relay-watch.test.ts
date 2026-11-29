import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

// The relay's scan skips and debounces live in relay.ts (process-global state), so this
// asserts the structural pieces by source inspection plus the fs.watch event contract
// the skip relies on (create/delete emit 'rename'; append emits 'change').
const src = fs.readFileSync(path.join(__dirname, 'relay.ts'), 'utf-8')

test('relay: project-dir watcher skips tracked sessions and debounces', () => {
  assert.match(src, /sessions\.has\(path\.basename\(name, '\.jsonl'\)\)\) return/)
  assert.match(src, /PROJECT_WATCH_DEBOUNCE_MS = 300/)
  assert.match(src, /setInterval\(\(\) => scanForActiveSessions\(workspace\), RELAY_SCAN_INTERVAL_MS\)/)
})

test('relay: old-file memo expires after 60 s and is cleared by watch events', () => {
  assert.match(src, /OLD_FILE_SKIP_MS = 60_000/)
  assert.match(src, /oldFileMemo\.delete\(path\.join\(projectDir, name\)\)/)
})

test('relay: log() builds messages lazily', () => {
  assert.match(src, /if \(!verbose\) return/)
  assert.doesNotMatch(src, /(^|[^.\w])log\(`/m)
})

test('fs.watch: create emits rename, append emits change', async () => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'af-watch-')))
  const ev: string[] = []
  const w = fs.watch(dir, (t) => ev.push(t))
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
  try {
    await wait(100)
    const f = path.join(dir, 'a.jsonl')
    fs.writeFileSync(f, '1\n')
    await wait(300)
    assert.ok(ev.includes('rename'), `create -> ${ev}`)
    ev.length = 0
    fs.appendFileSync(f, '2\n')
    await wait(300)
    assert.ok(ev.length > 0 && ev.every(t => t === 'change'), `append -> ${ev}`)
  } finally { w.close(); fs.rmSync(dir, { recursive: true, force: true }) }
})
