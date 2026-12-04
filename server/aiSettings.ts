import Anthropic from '@anthropic-ai/sdk'
import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { readBody, sendJson } from './townTalk.ts'

/**
 * 右上角「AI 設定」的伺服器端：金鑰、模型、花費統計與上限。
 * - 金鑰只存在本機專案的 .env.local（不會被 commit），回給網頁的只有遮住的預覽。
 * - 模型、花費上限與用量存在 .town-ai.local.json。
 * - 花費是依每次回應的 token 用量與官方定價估算的，不是帳戶餘額（一般金鑰查不到餘額）。
 * - 線上版（hosted）：金鑰只從主機的環境變數來，網頁不能貼或清除；改模型、上限要先輸入管理密碼。
 */

export interface ModelChoice { id: string; name: string; note: string; input: number; output: number }

/** 每百萬 token 的美金定價（輸入／輸出）。 */
export const MODEL_CHOICES: readonly ModelChoice[] = [
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', note: '最省、最快（預設）', input: 0.1, output: 0.5 },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', note: '對話更自然、更會思考', input: 2, output: 10 },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', note: '更聰明，價格較高', input: 4, output: 20 },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', note: '最強、最貴', input: 8, output: 40 },
]
export const DEFAULT_MODEL = MODEL_CHOICES[0].id

export type KeySource = 'file' | 'env' | 'login' | 'none'
interface ModelUsage { input: number; output: number; requests: number }

/** 和 Claude 呼叫器共用的設定：呼叫器每次呼叫時讀這裡的金鑰與模型，並把用量記回來。 */
export interface AiSettingsStore {
  enabled: boolean
  apiKey?: string
  authToken?: string
  /** 金鑰從哪裡來：網頁貼上的（.env.local）、環境變數、ant 登入檔，或沒有。 */
  keySource: KeySource
  model: string
  budgetUsd: number | null
  usage: Record<string, ModelUsage>
  usageSince: string
  /** 金鑰換了就加一，呼叫器據此重建連線。 */
  version: number
  hasCredentials(): boolean
  spentUsd(): number
  overBudget(): boolean
  record(model: string, usage: { input: number; output: number }): void
}

export const priceOf = (model: string) => MODEL_CHOICES.find(({ id }) => id === model) ?? MODEL_CHOICES[0]
export const costOf = (model: string, usage: { input: number; output: number }) => {
  const price = priceOf(model)
  return (usage.input * price.input + usage.output * price.output) / 1_000_000
}

export interface AiSettingsOptions {
  root: string
  enabled: boolean
  /** 環境變數裡的金鑰（.env.local 以外，例如系統環境變數）。 */
  envApiKey?: string
  authToken?: string
  /** 有沒有 ant auth login 的登入檔或 ANTHROPIC_PROFILE。 */
  hasLogin?: boolean
  now?: () => Date
  /** 測試用：取代真正的金鑰檢查。 */
  verify?: (apiKey: string) => Promise<'ok' | 'auth' | 'network'>
  /** 放到網路上給大家玩的版本：金鑰只認環境變數，修改設定要管理密碼。 */
  hosted?: { adminPassword?: string; defaultBudgetUsd?: number }
}

const digest = (value: string) => createHash('sha256').update(value).digest()
const ADMIN_FAILURE_WINDOW_MS = 10 * 60_000
const ADMIN_FAILURE_LIMIT = 20

const ENV_FILE = '.env.local'
const SETTINGS_FILE = '.town-ai.local.json'
const KEY_LINE = /^\s*ANTHROPIC_API_KEY\s*=\s*(.*)$/m
export const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{20,}$/

const readText = (path: string) => existsSync(path) ? readFileSync(path, 'utf8') : ''
const unquote = (value: string) => value.trim().replace(/^(['"])(.*)\1$/, '$2')

export function maskKey(key: string | undefined) {
  if (!key) return ''
  return `${key.slice(0, 10)}…${key.slice(-4)}`
}

export function createAiSettings(options: AiSettingsOptions) {
  const envPath = join(options.root, ENV_FILE)
  const settingsPath = join(options.root, SETTINGS_FILE)
  const now = options.now ?? (() => new Date())
  const hosted = options.hosted
  // 線上版不讀 .env.local：金鑰只在主機的環境變數裡。
  const fileKey = hosted ? undefined : unquote(readText(envPath).match(KEY_LINE)?.[1] ?? '') || undefined
  let saved: { model?: string; budgetUsd?: number | null; usage?: Record<string, ModelUsage>; usageSince?: string } = {}
  try { saved = JSON.parse(readText(settingsPath) || '{}') } catch { saved = {} }

  const store: AiSettingsStore = {
    enabled: options.enabled,
    apiKey: fileKey ?? options.envApiKey,
    authToken: options.authToken,
    keySource: fileKey ? 'file' : options.envApiKey ? 'env' : options.authToken || options.hasLogin ? 'login' : 'none',
    model: MODEL_CHOICES.some(({ id }) => id === saved.model) ? saved.model! : DEFAULT_MODEL,
    budgetUsd: typeof saved.budgetUsd === 'number' && saved.budgetUsd > 0 ? saved.budgetUsd : hosted?.defaultBudgetUsd ?? null,
    usage: saved.usage && typeof saved.usage === 'object' ? saved.usage : {},
    usageSince: saved.usageSince ?? now().toISOString(),
    version: 0,
    hasCredentials() { return this.keySource !== 'none' },
    spentUsd() { return Object.entries(this.usage).reduce((sum, [model, usage]) => sum + costOf(model, usage), 0) },
    overBudget() { return this.budgetUsd !== null && this.spentUsd() >= this.budgetUsd },
    record(model, usage) {
      const current = this.usage[model] ?? { input: 0, output: 0, requests: 0 }
      this.usage[model] = { input: current.input + usage.input, output: current.output + usage.output, requests: current.requests + 1 }
      persist()
    },
  }

  let persistTimer: ReturnType<typeof setTimeout> | null = null
  function persist(immediately = false) {
    const write = () => {
      persistTimer = null
      try {
        writeFileSync(settingsPath, `${JSON.stringify({ model: store.model, budgetUsd: store.budgetUsd, usage: store.usage, usageSince: store.usageSince }, null, 2)}\n`, 'utf8')
      } catch (error) {
        console.warn('[town-ai] 無法儲存 AI 設定', error)
      }
    }
    if (immediately) { if (persistTimer) clearTimeout(persistTimer); write(); return }
    // 每次回應都會記用量；合併成兩秒寫一次，計時器也不拖住伺服器關閉。
    if (!persistTimer) { persistTimer = setTimeout(write, 2000); persistTimer.unref?.() }
  }

  const verify = options.verify ?? (async (apiKey: string) => {
    try {
      await new Anthropic({ apiKey }).models.list({ limit: 1 })
      return 'ok' as const
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return 'auth' as const
      return 'network' as const
    }
  })

  const adminDigest = hosted?.adminPassword ? digest(hosted.adminPassword) : null
  const adminFailures: number[] = []
  /** 線上版：這個請求帶的管理密碼對不對。'blocked' 表示短時間內錯太多次。 */
  function checkAdmin(password: unknown): boolean | 'blocked' {
    if (!hosted) return true
    if (!adminDigest || typeof password !== 'string' || !password) return false
    const time = now().getTime()
    while (adminFailures.length && time - adminFailures[0] > ADMIN_FAILURE_WINDOW_MS) adminFailures.shift()
    if (adminFailures.length >= ADMIN_FAILURE_LIMIT) return 'blocked'
    if (timingSafeEqual(digest(password), adminDigest)) return true
    adminFailures.push(time)
    return false
  }

  function snapshot(admin = !hosted) {
    return {
      enabled: store.enabled,
      hosted: Boolean(hosted),
      adminAvailable: Boolean(adminDigest),
      locked: !admin,
      configured: store.hasCredentials(),
      keySource: store.keySource,
      keyPreview: !hosted && (store.keySource === 'file' || store.keySource === 'env') ? maskKey(store.apiKey) : '',
      model: store.model,
      models: MODEL_CHOICES,
      budgetUsd: store.budgetUsd,
      spentUsd: store.spentUsd(),
      overBudget: store.overBudget(),
      usageSince: store.usageSince,
      usage: Object.entries(store.usage).map(([model, usage]) => ({ model, name: priceOf(model).name, ...usage, usd: costOf(model, usage) })),
    }
  }

  function writeKey(apiKey: string | null) {
    const text = readText(envPath)
    const without = text.split(/\r?\n/).filter((line) => !KEY_LINE.test(line))
    while (without.length && without.at(-1) === '') without.pop()
    const lines = apiKey ? [...without, `ANTHROPIC_API_KEY=${apiKey}`] : without
    writeFileSync(envPath, lines.length ? `${lines.join('\n')}\n` : '', 'utf8')
  }

  async function saveKey(raw: unknown): Promise<{ ok: true; warning?: string } | { ok: false; reason: 'format' | 'auth' | 'hosted' }> {
    if (hosted) return { ok: false, reason: 'hosted' }
    const apiKey = typeof raw === 'string' ? raw.trim() : ''
    if (!KEY_PATTERN.test(apiKey)) return { ok: false, reason: 'format' }
    const checked = await verify(apiKey)
    if (checked === 'auth') return { ok: false, reason: 'auth' }
    writeKey(apiKey)
    store.apiKey = apiKey
    store.keySource = 'file'
    store.version += 1
    return checked === 'ok' ? { ok: true } : { ok: true, warning: 'network' }
  }

  function clearKey() {
    if (hosted) return false
    if (store.keySource === 'file') writeKey(null)
    store.apiKey = options.envApiKey
    store.keySource = options.envApiKey ? 'env' : options.authToken || options.hasLogin ? 'login' : 'none'
    store.version += 1
    return true
  }

  function update(input: { model?: unknown; budgetUsd?: unknown }) {
    if (typeof input.model === 'string') {
      if (!MODEL_CHOICES.some(({ id }) => id === input.model)) return false
      store.model = input.model
    }
    if (input.budgetUsd !== undefined) {
      if (input.budgetUsd === null || input.budgetUsd === '' || input.budgetUsd === 0) store.budgetUsd = null
      else if (typeof input.budgetUsd === 'number' && Number.isFinite(input.budgetUsd) && input.budgetUsd > 0 && input.budgetUsd <= 10_000) store.budgetUsd = Math.round(input.budgetUsd * 100) / 100
      else return false
    }
    persist(true)
    return true
  }

  function resetUsage() {
    store.usage = {}
    store.usageSince = now().toISOString()
    persist(true)
  }

  return { store, hosted: Boolean(hosted), checkAdmin, snapshot, saveKey, clearKey, update, resetUsage, flush: () => persist(true) }
}

export type AiSettings = ReturnType<typeof createAiSettings>

/** 只接受同一個網址送來的修改，避免別的網站偷偷改掉本機的設定。 */
export function sameOrigin(request: IncomingMessage) {
  const origin = request.headers.origin
  const site = request.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return false
  if (!origin) return true
  try { return new URL(origin).host === request.headers.host } catch { return false }
}

export function createAiSettingsMiddleware(settings: AiSettings) {
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const url = request.url?.split('?')[0]
    if (url !== '/api/settings' && url !== '/api/settings/key' && url !== '/api/settings/usage/reset') return next()
    const password = request.headers['x-town-admin']
    if (url === '/api/settings' && request.method === 'GET') {
      // 線上版：沒帶密碼就只是看；帶錯密碼才算一次失敗。
      const admin = settings.hosted && !password ? false : settings.checkAdmin(password)
      if (admin === 'blocked') return sendJson(response, 429, { error: 'blocked' })
      if (settings.hosted && password && !admin) return sendJson(response, 401, { error: 'admin' })
      return sendJson(response, 200, settings.snapshot(admin === true))
    }
    if (!sameOrigin(request)) return sendJson(response, 403, { error: 'origin' })
    if (settings.hosted && url === '/api/settings/key') return sendJson(response, 403, { error: 'hosted' })
    const admin = settings.checkAdmin(password)
    if (admin === 'blocked') return sendJson(response, 429, { error: 'blocked' })
    if (!admin) return sendJson(response, 401, { error: 'admin' })
    if (url === '/api/settings/key' && request.method === 'DELETE') { settings.clearKey(); return sendJson(response, 200, settings.snapshot(true)) }
    if (url === '/api/settings/usage/reset' && request.method === 'POST') { settings.resetUsage(); return sendJson(response, 200, settings.snapshot(true)) }
    if (request.method !== 'POST') return sendJson(response, 405, { error: 'method' })
    let body: Record<string, unknown>
    try {
      body = JSON.parse(await readBody(request)) as Record<string, unknown>
    } catch {
      return sendJson(response, 400, { error: 'invalid' })
    }
    if (url === '/api/settings/key') {
      const result = await settings.saveKey(body.apiKey)
      if (!result.ok) return sendJson(response, 400, { error: result.reason })
      return sendJson(response, 200, { ...settings.snapshot(true), warning: result.warning })
    }
    if (!settings.update(body)) return sendJson(response, 400, { error: 'invalid' })
    return sendJson(response, 200, settings.snapshot(true))
  }
}
