import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import * as http from 'http'
import { AddressInfo } from 'net'
import { handleStats } from './stats-route'

const TOKEN = 'a'.repeat(32) + 'XYZ'
let env: NodeJS.ProcessEnv = { WIDGET_FEED_TOKEN: TOKEN }
let remote: string | null = null // override peer address for unit-style cases
const stats = () => ({ activeSessions: 3, runningSubagents: 4, toolCallsPerMin: 26, lastActivityAgeSec: 12 })

let server: http.Server
let port = 0
before(async () => {
  server = http.createServer((req, res) => {
    if (remote) Object.defineProperty(req.socket, 'remoteAddress', { value: remote, configurable: true })
    handleStats(req, res, stats, env)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  port = (server.address() as AddressInfo).port
})
after(() => { server.close() })

function get(headers: http.OutgoingHttpHeaders, method = 'GET'): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/stats', method, headers, agent: false }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

test('valid token from loopback: 200 counts + generatedAt, no-store', async () => {
  const r = await get({ 'x-widget-token': TOKEN })
  assert.equal(r.status, 200)
  assert.equal(r.headers['cache-control'], 'no-store')
  assert.match(String(r.headers['content-type']), /application\/json/)
  const j = JSON.parse(r.body)
  assert.deepEqual(Object.keys(j).sort(), ['activeSessions', 'generatedAt', 'lastActivityAgeSec', 'runningSubagents', 'toolCallsPerMin'])
  assert.equal(j.toolCallsPerMin, 26)
  assert.ok(!Number.isNaN(Date.parse(j.generatedAt)))
})

test('wrong token: 401', async () => {
  const r = await get({ 'x-widget-token': 'b'.repeat(35) })
  assert.equal(r.status, 401)
  assert.equal(r.body, '{"error":"unauthorized"}')
})

test('wrong length token: 401 (no throw)', async () => {
  assert.equal((await get({ 'x-widget-token': 'short' })).status, 401)
})

test('missing token: 401', async () => {
  assert.equal((await get({})).status, 401)
})

for (const h of ['cf-connecting-ip', 'cf-ray', 'cf-visitor', 'x-forwarded-for', 'x-real-ip', 'forwarded']) {
  test(`proxy header ${h}: 404 even with valid token`, async () => {
    const r = await get({ 'x-widget-token': TOKEN, [h]: '1.2.3.4' })
    assert.equal(r.status, 404)
    assert.equal(r.body, '')
  })
}

test('non-loopback peer: 404 even with valid token', async () => {
  remote = '192.168.1.5'
  try { assert.equal((await get({ 'x-widget-token': TOKEN })).status, 404) } finally { remote = null }
})

test('loopback peer forms accepted: ::1 and ::ffff:127.0.0.1', async () => {
  for (const a of ['::1', '::ffff:127.0.0.1']) {
    remote = a
    try { assert.equal((await get({ 'x-widget-token': TOKEN })).status, 200) } finally { remote = null }
  }
})

test('token env unset: 404', async () => {
  const saved = env
  env = {}
  try { assert.equal((await get({ 'x-widget-token': TOKEN })).status, 404) } finally { env = saved }
})

test('token env shorter than 32: 404', async () => {
  const saved = env
  env = { WIDGET_FEED_TOKEN: 'c'.repeat(31) }
  try { assert.equal((await get({ 'x-widget-token': 'c'.repeat(31) })).status, 404) } finally { env = saved }
})

test('HEAD: 200 empty body', async () => {
  const r = await get({ 'x-widget-token': TOKEN }, 'HEAD')
  assert.equal(r.status, 200)
  assert.equal(r.body, '')
})
