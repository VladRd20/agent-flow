import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as http from 'http'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as zlib from 'zlib'
import { AddressInfo } from 'net'

import { serveStatic, setWebviewDirForTest } from './static'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-static-'))
const JS = 'console.log("hello");\n'.repeat(200)
fs.writeFileSync(path.join(dir, 'index.js'), JS)
fs.writeFileSync(path.join(dir, 'index.css'), 'body{color:red}\n'.repeat(50))
setWebviewDirForTest(dir)

function get(p: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const server = http.createServer(serveStatic)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo
      // agent:false + no auto-decompress: raw bytes
      const req = http.request({ host: '127.0.0.1', port, path: p, headers, agent: false }, (res) => {
        const chunks: Buffer[] = []
        res.on('data', c => chunks.push(c))
        res.on('end', () => { server.close(); resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }) })
      })
      req.on('error', e => { server.close(); reject(e) })
      req.end()
    })
  })
}

test('versioned asset URL gets immutable caching; others keep no-cache', async () => {
  const shell = (await get('/')).body.toString()
  const v = /index\.js\?v=([0-9a-f]+)/.exec(shell)![1]
  const ok = await get(`/index.js?v=${v}`)
  assert.equal(ok.headers['cache-control'], 'private, max-age=31536000, immutable')
  assert.equal((await get('/index.js?v=stale')).headers['cache-control'], 'private, no-cache')
  assert.equal((await get('/index.js')).headers['cache-control'], 'private, no-cache')
  assert.equal((await get(`/index.css?v=${v}`)).headers['cache-control'], 'private, max-age=31536000, immutable')
  assert.equal((await get('/')).headers['cache-control'], 'private, no-cache')
})

test('gzip served only when accepted; body round-trips; identity otherwise', async () => {
  const plain = await get('/index.js')
  assert.equal(plain.headers['content-encoding'], undefined)
  assert.equal(plain.body.toString(), JS)
  for (const ae of ['gzip', 'br, gzip;q=0.8', 'gzip, deflate', '*']) {
    const r = await get('/index.js', { 'accept-encoding': ae })
    assert.equal(r.headers['content-encoding'], 'gzip', ae)
    assert.equal(r.headers['vary'], 'Accept-Encoding')
    assert.equal(zlib.gunzipSync(r.body).toString(), JS)
    assert.ok(r.body.length < plain.body.length)
  }
  for (const ae of ['identity', 'gzip;q=0', 'br']) {
    const r = await get('/index.js', { 'accept-encoding': ae })
    assert.equal(r.headers['content-encoding'], undefined, ae)
    assert.equal(r.body.toString(), JS)
  }
  assert.equal((await get('/', { 'accept-encoding': 'gzip' })).headers['content-encoding'], undefined)
})

test('gzip cache is refreshed when the file changes; ETag/304 still work', async () => {
  const a = await get('/index.js', { 'accept-encoding': 'gzip' })
  const etag = a.headers.etag as string
  assert.equal((await get('/index.js', { 'if-none-match': etag, 'accept-encoding': 'gzip' })).status, 304)
  const JS2 = 'var changed = 1;\n'.repeat(300)
  fs.writeFileSync(path.join(dir, 'index.js'), JS2)
  const b = await get('/index.js', { 'accept-encoding': 'gzip' })
  assert.equal(zlib.gunzipSync(b.body).toString(), JS2)
  assert.notEqual(b.headers.etag, etag)
})

test.after(() => { fs.rmSync(dir, { recursive: true, force: true }) })

test('version follows a rebuild without restart; gzip has its own ETag, either form revalidates', async () => {
  const v1 = /index\.js\?v=([0-9a-f]+)/.exec((await get('/')).body.toString())![1]
  fs.writeFileSync(path.join(dir, 'index.js'), 'var rebuilt = 2;\n'.repeat(100))
  const v2 = /index\.js\?v=([0-9a-f]+)/.exec((await get('/')).body.toString())![1]
  assert.notEqual(v1, v2)
  assert.equal((await get(`/index.js?v=${v1}`)).headers['cache-control'], 'private, no-cache')
  assert.equal((await get(`/index.js?v=${v2}`)).headers['cache-control'], 'private, max-age=31536000, immutable')
  const id = await get('/index.js')
  const gz = await get('/index.js', { 'accept-encoding': 'gzip' })
  assert.match(gz.headers.etag as string, /-gz"$/)
  assert.notEqual(id.headers.etag, gz.headers.etag)
  for (const tag of [id.headers.etag as string, gz.headers.etag as string]) {
    assert.equal((await get('/index.js', { 'if-none-match': tag, 'accept-encoding': 'gzip' })).status, 304)
    assert.equal((await get('/index.js', { 'if-none-match': tag })).status, 304)
  }
})
