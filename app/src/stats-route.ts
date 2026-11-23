/** Loopback-only, token-gated GET /stats (counts only). See widget feed contract. */
import * as crypto from 'crypto'
import type * as http from 'http'
import type { WidgetStats } from '../../scripts/widget-stats'

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const PROXY_HEADERS = ['cf-connecting-ip', 'cf-ray', 'cf-visitor', 'x-forwarded-for', 'x-real-ip', 'forwarded']
const MIN_TOKEN_LEN = 32

function tokensEqual(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export function handleStats(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  getStats: () => WidgetStats,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const notFound = () => { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end() }
  const expected = env.WIDGET_FEED_TOKEN || ''
  if (expected.length < MIN_TOKEN_LEN) return notFound()
  if (!LOOPBACK.has(req.socket.remoteAddress || '')) return notFound()
  if (PROXY_HEADERS.some((h) => req.headers[h] !== undefined)) return notFound()
  const given = req.headers['x-widget-token']
  if (typeof given !== 'string' || !tokensEqual(given, expected)) {
    res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end('{"error":"unauthorized"}')
    return
  }
  const body = JSON.stringify({ generatedAt: new Date().toISOString(), ...getStats() })
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(req.method === 'HEAD' ? undefined : body)
}
