import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createTownServer } from './serve.ts'
import { createVisitorLimiter } from './townApi.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'

// 線上版伺服器：在暫存資料夾放一份假的 dist/，不呼叫真正的 API。
let root = ''
let close: (() => Promise<void>) | null = null
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'town-serve-'))
  mkdirSync(join(root, 'dist', 'assets'), { recursive: true })
  writeFileSync(join(root, 'dist', 'index.html'), '<!doctype html><title>小鎮</title>')
  writeFileSync(join(root, 'dist', 'assets', 'app-abc123.js'), 'console.log("town")')
  writeFileSync(join(root, 'secret.txt'), 'nope')
})
afterEach(async () => { await close?.(); close = null; rmSync(root, { recursive: true, force: true }) })

async function start(env: Record<string, string> = {}) {
  const { server } = createTownServer({ root, env: { TOWN_ADMIN_PASSWORD: 'pw', ...env } })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  close = () => new Promise((done) => server.close(() => done()))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return (path: string, init?: RequestInit) => fetch(base + path, init)
}

describe('online server', () => {
  it('serves the built town, falls back to the home page, and never leaks files outside dist', async () => {
    const get = await start()
    const home = await get('/')
    expect(home.status).toBe(200)
    expect(await home.text()).toContain('小鎮')
    const script = await get('/assets/app-abc123.js')
    expect(script.headers.get('content-type')).toContain('javascript')
    expect(script.headers.get('cache-control')).toContain('immutable')
    expect(await (await get('/some/page')).text()).toContain('小鎮')
    expect((await get('/missing.png')).status).toBe(404)
    expect((await get('/..%2fsecret.txt')).status).toBe(404)
    expect((await get('/healthz')).status).toBe(200)
  })

  it('mounts the town API in hosted mode: no key yet, settings locked for visitors', async () => {
    const get = await start()
    expect(await (await get('/api/talk/status')).json()).toMatchObject({ enabled: false })
    expect(await (await get('/api/settings')).json()).toMatchObject({ hosted: true, locked: true, configured: false, budgetUsd: 5 })
    expect((await get('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"model":"claude-opus-5-5"}' })).status).toBe(401)
    // 沒有金鑰時，居民的 AI 請求回 503，網頁改用內建台詞。
    expect((await get('/api/talk', { method: 'POST', body: '{}' })).status).toBe(400)
  })
})

describe('visitor limiter', () => {
  it('lets each visitor use AI a limited number of times per window', () => {
    let time = 0
    const limiter = createVisitorLimiter({ limit: 2, windowMs: 1000, now: () => time })
    const hit = (ip: string, url = '/api/talk') => {
      let passed = false
      const response = { statusCode: 0, setHeader() {}, end() {} }
      limiter({ method: 'POST', url, headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` }, socket: {} } as unknown as IncomingMessage, response as unknown as ServerResponse, () => { passed = true })
      return passed ? 'ok' : response.statusCode
    }
    expect([hit('1.1.1.1'), hit('1.1.1.1', '/api/mind/decide'), hit('1.1.1.1')]).toEqual(['ok', 'ok', 429])
    expect(hit('2.2.2.2')).toBe('ok')
    time = 1500
    expect(hit('1.1.1.1')).toBe('ok')
  })
})
