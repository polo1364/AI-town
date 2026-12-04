import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { costOf, createAiSettings, createAiSettingsMiddleware, DEFAULT_MODEL, maskKey } from './aiSettings.ts'
import { createTalkService, type TalkRequest } from './townTalk.ts'

// 全部在暫存資料夾裡做，金鑰檢查也是假的：不會呼叫真正的 API，也不會動到專案的 .env.local。
const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789'
const OTHER = 'sk-ant-api03-ZYXWVUTSRQPONMLKJIHGFEDCBA9876543210'
let root = ''
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'town-ai-')) })
afterEach(() => { vi.useRealTimers(); rmSync(root, { recursive: true, force: true }) })

const settingsFor = (extra: Partial<Parameters<typeof createAiSettings>[0]> = {}) =>
  createAiSettings({ root, enabled: true, verify: async () => 'ok', ...extra })

describe('AI settings (top-right panel)', () => {
  it('starts with Haiku, no key and no spend, and reads a key already in .env.local', () => {
    const empty = settingsFor()
    expect(empty.snapshot()).toMatchObject({ configured: false, keySource: 'none', keyPreview: '', model: DEFAULT_MODEL, spentUsd: 0, budgetUsd: null })
    expect(settingsFor({ hasLogin: true }).snapshot().keySource).toBe('login')
    writeFileSync(join(root, '.env.local'), `OTHER=1\nANTHROPIC_API_KEY="${KEY}"\n`)
    const filled = settingsFor({ envApiKey: OTHER })
    expect(filled.store.apiKey).toBe(KEY)
    expect(filled.snapshot()).toMatchObject({ configured: true, keySource: 'file', keyPreview: maskKey(KEY) })
    expect(filled.snapshot().keyPreview).not.toContain(KEY.slice(12, 40))
  })

  it('saves a pasted key into .env.local, keeps the other lines, and can clear it again', async () => {
    writeFileSync(join(root, '.env.local'), 'TOWN_AI=on\nANTHROPIC_API_KEY=old\n')
    const settings = settingsFor()
    const version = settings.store.version
    expect(await settings.saveKey(`  ${KEY}  `)).toEqual({ ok: true })
    expect(readFileSync(join(root, '.env.local'), 'utf8')).toBe(`TOWN_AI=on\nANTHROPIC_API_KEY=${KEY}\n`)
    expect(settings.store.version).toBe(version + 1)
    settings.clearKey()
    expect(readFileSync(join(root, '.env.local'), 'utf8')).toBe('TOWN_AI=on\n')
    expect(settings.snapshot().keySource).toBe('none')
  })

  it('refuses keys that look wrong or that Anthropic rejects, and warns when it cannot check', async () => {
    const rejected = settingsFor({ verify: async () => 'auth' })
    expect(await rejected.saveKey('hello')).toEqual({ ok: false, reason: 'format' })
    expect(await rejected.saveKey(KEY)).toEqual({ ok: false, reason: 'auth' })
    expect(existsSync(join(root, '.env.local'))).toBe(false)
    const offline = settingsFor({ verify: async () => 'network' })
    expect(await offline.saveKey(KEY)).toEqual({ ok: true, warning: 'network' })
  })

  it('switches models, records spend per model, and stops at the budget', () => {
    const settings = settingsFor()
    expect(settings.update({ model: 'gpt-5' })).toBe(false)
    expect(settings.update({ model: 'claude-sonnet-5-5', budgetUsd: 0.05 })).toBe(true)
    settings.store.record('claude-haiku-5-5', { input: 1_000_000, output: 0 })
    settings.store.record('claude-sonnet-5-5', { input: 1000, output: 2000 })
    expect(costOf('claude-sonnet-5-5', { input: 1000, output: 2000 })).toBeCloseTo(0.022)
    const snapshot = settings.snapshot()
    expect(snapshot.spentUsd).toBeCloseTo(0.122)
    expect(snapshot.overBudget).toBe(true)
    expect(snapshot.usage).toEqual(expect.arrayContaining([expect.objectContaining({ model: 'claude-sonnet-5-5', requests: 1, input: 1000, output: 2000 })]))
    expect(settings.update({ budgetUsd: -1 })).toBe(false)
    expect(settings.update({ budgetUsd: null })).toBe(true)
    expect(settings.store.overBudget()).toBe(false)
    settings.resetUsage()
    expect(settings.snapshot().spentUsd).toBe(0)
    // 重新開啟伺服器後，模型與上限都還在。
    settings.update({ budgetUsd: 3 })
    expect(settingsFor().snapshot()).toMatchObject({ model: 'claude-sonnet-5-5', budgetUsd: 3 })
  })

  it('makes the Claude caller use the chosen model, count its spend and stop when over budget', async () => {
    const settings = settingsFor()
    await settings.saveKey(KEY)
    settings.update({ model: 'claude-opus-5-5', budgetUsd: 0.01 })
    const parse = vi.fn(async () => ({ stop_reason: 'end_turn', parsed_output: { lines: [{ speaker: 'A', text: '今天天氣真好呢！' }, { speaker: 'B', text: '對呀，一起去散步吧！' }] }, usage: { input_tokens: 1000, output_tokens: 400 } }))
    const service = createTalkService({ enabled: true, parse, store: settings.store })
    const talk: TalkRequest = {
      speakers: [{ id: 'lin', name: '小琳', persona: '咖啡館店長' }, { id: 'chen', name: '阿辰', persona: '雜貨鋪老闆' }],
      place: '廣場', time: '10:00', topic: '天氣', friendship: { value: 40, label: '認識' }, recent: [], example: ['早安', '早安呀'],
    }
    expect((await service.talk(talk)).ok).toBe(true)
    expect((parse.mock.calls[0] as unknown as [{ model: string }])[0].model).toBe('claude-opus-5-5')
    expect(service.status()).toMatchObject({ enabled: false, model: 'claude-opus-5-5' })
    expect(settings.store.spentUsd()).toBeCloseTo(0.012)
    expect(await service.talk(talk)).toMatchObject({ ok: false, reason: 'budget' })
    expect(parse).toHaveBeenCalledTimes(1)
  })

  it('serves the snapshot, never the key, and only accepts changes from the same page', async () => {
    const middleware = createAiSettingsMiddleware(settingsFor())
    const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = { host: 'localhost:4173', origin: 'http://localhost:4173' }) => {
      const text = body === undefined ? '' : JSON.stringify(body)
      const incoming = Object.assign(new EventEmitter(), { method, url, headers, async *[Symbol.asyncIterator]() { if (text) yield text } }) as unknown as IncomingMessage
      const output = { statusCode: 0, body: '', setHeader() {}, end(chunk: string) { this.body = chunk } }
      let passed = false
      await middleware(incoming, output as unknown as ServerResponse, () => { passed = true })
      return { status: output.statusCode, passed, raw: output.body, json: output.body ? JSON.parse(output.body) : null }
    }
    expect((await call('GET', '/api/settings')).json).toMatchObject({ keySource: 'none', model: DEFAULT_MODEL })
    expect((await call('POST', '/api/settings/key', { apiKey: KEY }, { host: 'localhost:4173', origin: 'https://evil.example' })).status).toBe(403)
    expect((await call('POST', '/api/settings/key', { apiKey: KEY }, { host: 'localhost:4173', 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await call('POST', '/api/settings/key', { apiKey: 'nope' })).json).toEqual({ error: 'format' })
    const saved = await call('POST', '/api/settings/key', { apiKey: KEY })
    expect(saved.json).toMatchObject({ configured: true, keySource: 'file' })
    expect(saved.raw).not.toContain(KEY)
    expect((await call('POST', '/api/settings', { model: 'claude-fable-5-2' })).json.model).toBe('claude-fable-5-2')
    expect((await call('POST', '/api/settings', { budgetUsd: 'lots' })).status).toBe(400)
    expect((await call('DELETE', '/api/settings/key')).json.keySource).toBe('none')
    expect((await call('GET', '/api/talk/status')).passed).toBe(true)
  })

  it('online (hosted): only uses the host key, hides it, and needs the admin password to change anything', async () => {
    writeFileSync(join(root, '.env.local'), `ANTHROPIC_API_KEY=${KEY}\n`)
    const settings = settingsFor({ envApiKey: OTHER, hosted: { adminPassword: 'mayor-secret', defaultBudgetUsd: 5 } })
    expect(settings.store.apiKey).toBe(OTHER)
    expect(settings.snapshot(false)).toMatchObject({ hosted: true, locked: true, adminAvailable: true, keySource: 'env', keyPreview: '', budgetUsd: 5 })
    const middleware = createAiSettingsMiddleware(settings)
    const call = async (method: string, url: string, body?: unknown, extra: Record<string, string> = {}) => {
      const text = body === undefined ? '' : JSON.stringify(body)
      const headers = { host: 'town.example', origin: 'https://town.example', ...extra }
      const incoming = Object.assign(new EventEmitter(), { method, url, headers, async *[Symbol.asyncIterator]() { if (text) yield text } }) as unknown as IncomingMessage
      const output = { statusCode: 0, body: '', setHeader() {}, end(chunk: string) { this.body = chunk } }
      await middleware(incoming, output as unknown as ServerResponse, () => {})
      return { status: output.statusCode, raw: output.body, json: output.body ? JSON.parse(output.body) : null }
    }
    const visitor = await call('GET', '/api/settings')
    expect(visitor.json).toMatchObject({ locked: true, configured: true })
    expect(visitor.raw).not.toContain(OTHER.slice(0, 12))
    expect((await call('POST', '/api/settings', { model: 'claude-fable-5-2' })).status).toBe(401)
    expect((await call('POST', '/api/settings', { model: 'claude-fable-5-2' }, { 'x-town-admin': 'wrong' })).status).toBe(401)
    expect((await call('GET', '/api/settings', undefined, { 'x-town-admin': 'wrong' })).status).toBe(401)
    expect((await call('POST', '/api/settings/usage/reset')).status).toBe(401)
    expect((await call('POST', '/api/settings/key', { apiKey: KEY }, { 'x-town-admin': 'mayor-secret' })).json).toEqual({ error: 'hosted' })
    expect((await call('DELETE', '/api/settings/key', undefined, { 'x-town-admin': 'mayor-secret' })).status).toBe(403)
    expect((await call('GET', '/api/settings', undefined, { 'x-town-admin': 'mayor-secret' })).json.locked).toBe(false)
    const changed = await call('POST', '/api/settings', { model: 'claude-sonnet-5-5', budgetUsd: 2 }, { 'x-town-admin': 'mayor-secret' })
    expect(changed.json).toMatchObject({ model: 'claude-sonnet-5-5', budgetUsd: 2, locked: false })
    // 猜密碼猜太多次就先擋下來。
    for (let index = 0; index < 20; index += 1) await call('POST', '/api/settings', { budgetUsd: 1 }, { 'x-town-admin': `guess-${index}` })
    expect((await call('POST', '/api/settings', { budgetUsd: 1 }, { 'x-town-admin': 'mayor-secret' })).status).toBe(429)
    expect(settings.store.budgetUsd).toBe(2)
  })

  it('online without an admin password: settings can be read but never changed', async () => {
    const settings = settingsFor({ hosted: {} })
    expect(settings.snapshot(false)).toMatchObject({ adminAvailable: false, keySource: 'none', budgetUsd: null })
    expect(settings.checkAdmin('')).toBe(false)
    expect(settings.checkAdmin('anything')).toBe(false)
  })
})
