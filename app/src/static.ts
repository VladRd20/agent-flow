/**
 * Static file server for the pre-built webview assets.
 * Serves index.html, index.js, and index.css from app/dist/webview/.
 */
import * as http from 'http'
import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import * as zlib from 'zlib'
import { FAVICON_LINK_TAGS } from './favicon'

let WEBVIEW_DIR = path.join(__dirname, 'webview')

/** Test hook: serve assets from another directory (also drops cached copies). */
export function setWebviewDirForTest(dir: string): void {
  WEBVIEW_DIR = dir
  assetCache.clear()
}

/**
 * Asset version stamp appended to asset URLs, so a CDN/browser copy of an older build is
 * never reused after a deploy. Derived per request from the two assets' ETags, which
 * loadAsset already caches by mtime+size, so a rebuild without restart changes it at once.
 * If an asset is missing it is skipped; if neither loads the stamp is constant (no immutable
 * claim can then mismatch real content because serving that asset 404s).
 */
function getAssetVersion(): string {
  const h = crypto.createHash('sha256')
  for (const f of ['index.js', 'index.css']) {
    try { h.update(loadAsset(path.join(WEBVIEW_DIR, f)).etag) } catch { /* missing asset */ }
  }
  return h.digest('hex').slice(0, 12)
}

const htmlShell = (v: string) => `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
  <meta name="theme-color" content="#0a0a1a">
  <meta name="color-scheme" content="dark">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <title>Agent Flow</title>
  ${FAVICON_LINK_TAGS}
  <link rel="stylesheet" href="/index.css?v=${v}">
  <style>html, body { height: 100%; margin: 0; padding: 0; background: #0a0a1a; } body { position: fixed; inset: 0; overflow: hidden; }</style>
</head>
<body class="font-sans antialiased" style="background: #0a0a1a;">
  <div id="root" style="height: 100%;"></div>
  <script src="/index.js?v=${v}"></script>
</body>
</html>`

const MIME_TYPES: Record<string, string> = {
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

/** Strip query/fragment and percent-decode; returns null for malformed or NUL-containing paths. */
export function resolveRequestPath(rawUrl: string): string | null {
  const pathname = rawUrl.split(/[?#]/, 1)[0] || '/'
  try {
    const decoded = decodeURIComponent(pathname)
    return decoded.includes('\0') ? null : decoded
  } catch {
    return null
  }
}

// `private` keeps shared caches (Cloudflare's edge in front of the tunnel) from storing
// anything: a cached copy would be served stale and without the password gate.
// `no-cache` makes browsers revalidate, so a deploy shows up on a plain reload.
const COMMON_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'private, no-cache',
  // No strict CSP: the shell relies on an inline <style> and an IIFE bundle. These two
  // headers stop referrer leakage and clickjacking without risking the UI.
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
}

interface CachedAsset { content: Buffer; etag: string; mtimeMs: number; size: number; gzip?: Buffer }
const assetCache = new Map<string, CachedAsset>()

/** Read an asset once and keep it in memory; re-read only when mtime/size change. Throws if missing. */
function loadAsset(filePath: string): CachedAsset {
  const st = fs.statSync(filePath)
  const hit = assetCache.get(filePath)
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit
  const content = fs.readFileSync(filePath)
  const etag = `"${crypto.createHash('sha256').update(content).digest('hex').slice(0, 16)}"`
  const entry = { content, etag, mtimeMs: st.mtimeMs, size: st.size }
  assetCache.set(filePath, entry)
  return entry
}

/** Compressible text assets only (woff2 is already compressed). */
const GZIP_EXTS = new Set(['.js', '.css'])

function acceptsGzip(req: http.IncomingMessage): boolean {
  const h = req.headers['accept-encoding']
  const v = Array.isArray(h) ? h.join(',') : h
  if (!v) return false
  // Honour an explicit q=0 refusal; default (no match / cannot parse) is to send identity.
  for (const part of v.split(',')) {
    const [coding, ...params] = part.trim().toLowerCase().split(';')
    if (coding.trim() !== 'gzip' && coding.trim() !== '*') continue
    const q = params.map(x => x.trim()).find(x => x.startsWith('q='))
    if (q !== undefined && !(parseFloat(q.slice(2)) > 0)) continue
    return true
  }
  return false
}

/** True when ?v= in the request URL equals the current asset version (content-addressed URL). */
function hasCurrentVersion(rawUrl: string): boolean {
  const q = rawUrl.split('#', 1)[0].split('?')[1]
  if (!q) return false
  try { return new URLSearchParams(q).get('v') === getAssetVersion() } catch { return false }
}

export function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = resolveRequestPath(req.url || '/')
  if (url === null) {
    res.writeHead(400, COMMON_HEADERS)
    res.end('Bad request')
    return
  }

  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { ...COMMON_HEADERS, 'Content-Type': 'text/html; charset=utf-8' })
    res.end(htmlShell(getAssetVersion()))
    return
  }

  // Only serve known asset files from the webview directory. Backslash is a
  // separator on Windows but not for posix basename, so normalise it first.
  const basename = path.basename(url.replace(/\\/g, '/'))
  const ext = path.extname(basename)
  const mime = MIME_TYPES[ext]

  if (!mime) {
    res.writeHead(404)
    res.end('Not found')
    return
  }

  const filePath = path.join(WEBVIEW_DIR, basename)

  // Prevent path traversal (belt and braces: basename already strips directories)
  if (!filePath.startsWith(WEBVIEW_DIR + path.sep)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  try {
    const asset = loadAsset(filePath)
    // Versioned URL: content never changes under it. Stays `private` (not `public`) so the
    // Cloudflare edge still never stores it. Unversioned/stale ?v= keeps today's no-cache.
    // If the version never matches, nothing changes from before.
    const headers: Record<string, string> = { ...COMMON_HEADERS, ETag: asset.etag }
    if (hasCurrentVersion(req.url || '')) headers['Cache-Control'] = 'private, max-age=31536000, immutable'
    const canGzip = GZIP_EXTS.has(ext)
    if (canGzip) headers['Vary'] = 'Accept-Encoding'
    const useGzip = canGzip && acceptsGzip(req)
    const gzTag = asset.etag.slice(0, -1) + '-gz"'
    const etag = useGzip ? gzTag : asset.etag
    headers.ETag = etag
    const inm = req.headers['if-none-match']
    // Either form matches: same content, only the encoding differs.
    if (inm && inm.split(',').some(t => { const x = t.trim().replace(/^W\//, ''); return x === asset.etag || x === gzTag })) {
      res.writeHead(304, headers)
      res.end()
      return
    }
    headers['Content-Type'] = mime
    if (useGzip) {
      // Cached on the asset entry, so it is dropped with the entry when mtime/size change.
      if (!asset.gzip) asset.gzip = zlib.gzipSync(asset.content, { level: 9 })
      headers['Content-Encoding'] = 'gzip'
      res.writeHead(200, headers)
      res.end(asset.gzip)
      return
    }
    res.writeHead(200, headers)
    res.end(asset.content)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
}
