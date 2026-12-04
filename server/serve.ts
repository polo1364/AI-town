import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream'
import { createGzip } from 'node:zlib'
import { createTownApi, type Handler } from './townApi.ts'

/**
 * 線上版伺服器：送出 npm run build 打包好的 dist/，並掛上小鎮的 /api（居民 AI）。
 * 用法：npm run build 之後 node server/serve.ts（Render 等主機會自動執行）。
 * 金鑰放在主機的環境變數 ANTHROPIC_API_KEY，管理密碼放 TOWN_ADMIN_PASSWORD。
 */

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt'])

export function createStaticHandler(distDir: string): Handler {
  const root = resolve(distDir)
  const fileFor = (url: string) => {
    let path: string
    try { path = decodeURIComponent(url.split('?')[0]) } catch { return null }
    const target = normalize(join(root, path))
    if (target !== root && !target.startsWith(root + sep)) return null
    return existsSync(target) && statSync(target).isFile() ? target : null
  }
  return (request, response, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next()
    const url = request.url ?? '/'
    if (url.startsWith('/api/')) return next()
    // 找不到的網址一律回首頁（單頁應用）；帶副檔名的才算真的找不到。
    const file = fileFor(url) ?? (extname(url.split('?')[0]) ? null : join(root, 'index.html'))
    if (!file || !existsSync(file)) return next()
    send(request, response, file)
  }
}

function send(request: IncomingMessage, response: ServerResponse, file: string) {
  const extension = extname(file).toLowerCase()
  response.setHeader('Content-Type', TYPES[extension] ?? 'application/octet-stream')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  // Vite 打包出來的檔名帶雜湊，可以放心長期快取；首頁每次都重新拿。
  const hashed = file.includes(`${sep}assets${sep}`)
  response.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache')
  const gzip = COMPRESSIBLE.has(extension) && /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? ''))
  if (gzip) { response.setHeader('Content-Encoding', 'gzip'); response.setHeader('Vary', 'Accept-Encoding') }
  else response.setHeader('Content-Length', statSync(file).size)
  response.statusCode = 200
  if (request.method === 'HEAD') { response.end(); return }
  const stream = createReadStream(file)
  if (gzip) pipeline(stream, createGzip(), response, () => {})
  else pipeline(stream, response, () => {})
}

export function createTownServer(options: { root: string; env: Record<string, string | undefined> }) {
  const api = createTownApi({ root: options.root, env: options.env, hosted: options.env.TOWN_HOSTED !== '0' })
  const handlers: Handler[] = [
    (request, response, next) => {
      if (request.url === '/healthz') { response.statusCode = 200; response.end('ok'); return }
      next()
    },
    ...api.handlers,
    createStaticHandler(join(options.root, 'dist')),
  ]
  const server = createServer((request, response) => {
    let index = 0
    const next = () => {
      const handler = handlers[index++]
      if (!handler) {
        response.statusCode = 404
        response.setHeader('Content-Type', 'text/plain; charset=utf-8')
        response.end('找不到這個頁面')
        return
      }
      Promise.resolve(handler(request, response, next)).catch((error: unknown) => {
        console.error('[town] 請求處理失敗', error)
        if (!response.headersSent) { response.statusCode = 500; response.end('error') }
      })
    }
    next()
  })
  return { server, api }
}

// 直接執行這個檔案時才啟動（測試時只 import 函式）。
if (import.meta.main) {
  const root = process.cwd()
  if (!existsSync(join(root, 'dist', 'index.html'))) {
    console.error('[town] 找不到 dist/index.html，請先執行 npm run build。')
    process.exit(1)
  }
  const { server, api } = createTownServer({ root, env: process.env })
  const port = Number(process.env.PORT) || 8080
  server.listen(port, () => {
    const status = api.settings.snapshot(true)
    console.log(`[town] 小鎮已開在 http://localhost:${port}（AI：${status.configured && status.enabled ? `開啟，模型 ${status.model}` : '沒有金鑰，居民用內建台詞'}）`)
  })
  const stop = () => { api.flush(); server.close(() => process.exit(0)) }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
}
