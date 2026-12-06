import Anthropic from '@anthropic-ai/sdk'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { readBody, sendJson } from './townTalk.ts'

/**
 * 右上角「AI 設定」的伺服器端：金鑰、模型、花費統計與上限。
 * - 金鑰只存在本機專案的 .env.local（不會被 commit），回給網頁的只有遮住的預覽。
 * - 模型、花費上限與用量存在 .town-ai.local.json。
 * - 花費是依每次回應的 token 用量與官方定價估算的，不是帳戶餘額（一般金鑰查不到餘額）。
 */

import { costOf, DEFAULT_MODEL, KEY_PATTERN, maskKey, MODEL_CHOICES, parseSettingsUpdate, priceOf, spentOf, type AiSettingsStore, type ModelUsage } from './aiPricing.ts'

export { costOf, DEFAULT_MODEL, KEY_PATTERN, maskKey, MODEL_CHOICES, priceOf, type AiSettingsStore, type KeySource, type ModelChoice } from './aiPricing.ts'

export interface AiSettingsOptions {
  root: string
  enabled: boolean
  /** 環境變數裡的金鑰（.env.local 以外，例如系統環境變數）。 */
  envApiKey?: string
  authToken?: string
  /** 有沒有 ant auth login 的登入檔或 ANTHROPIC_PROFILE。 */
  hasLogin?: boolean
  now?: () => Date
  /**
   * 金鑰另外再存一份的資料夾（使用者自己的資料夾，例如 ~/.ai-town）。
   * 專案資料夾重新建立、.env.local 不見時，從這裡找回來，不用再貼一次。
   */
  keyBackupDir?: string
  /** 測試用：取代真正的金鑰檢查。 */
  verify?: (apiKey: string) => Promise<'ok' | 'auth' | 'network'>
}

const ENV_FILE = '.env.local'
const SETTINGS_FILE = '.town-ai.local.json'
const KEY_LINE = /^\s*ANTHROPIC_API_KEY\s*=\s*(.*)$/m

const readText = (path: string) => existsSync(path) ? readFileSync(path, 'utf8') : ''
const unquote = (value: string) => value.trim().replace(/^(['"])(.*)\1$/, '$2')

function writeKeyTo(path: string, apiKey: string | null) {
  const text = readText(path)
  const without = text.split(/\r?\n/).filter((line) => !KEY_LINE.test(line))
  while (without.length && without.at(-1) === '') without.pop()
  const lines = apiKey ? [...without, `ANTHROPIC_API_KEY=${apiKey}`] : without
  writeFileSync(path, lines.length ? `${lines.join('\n')}\n` : '', 'utf8')
}

export function createAiSettings(options: AiSettingsOptions) {
  const envPath = join(options.root, ENV_FILE)
  const settingsPath = join(options.root, SETTINGS_FILE)
  const now = options.now ?? (() => new Date())
  const backupPath = options.keyBackupDir ? join(options.keyBackupDir, ENV_FILE) : null
  const keyIn = (path: string | null) => path ? unquote(readText(path).match(KEY_LINE)?.[1] ?? '') || undefined : undefined
  const backupKey = keyIn(backupPath)
  const fileKey = keyIn(envPath) ?? backupKey
  // 專案裡的 .env.local 不見了、但備份還在：補回專案裡。
  if (backupKey && !keyIn(envPath)) { try { writeKeyTo(envPath, backupKey) } catch { /* 寫不進去就只用備份 */ } }
  let saved: { model?: string; budgetUsd?: number | null; usage?: Record<string, ModelUsage>; usageSince?: string } = {}
  try { saved = JSON.parse(readText(settingsPath) || '{}') } catch { saved = {} }

  const store: AiSettingsStore = {
    enabled: options.enabled,
    apiKey: fileKey ?? options.envApiKey,
    authToken: options.authToken,
    keySource: fileKey ? 'file' : options.envApiKey ? 'env' : options.authToken || options.hasLogin ? 'login' : 'none',
    model: MODEL_CHOICES.some(({ id }) => id === saved.model) ? saved.model! : DEFAULT_MODEL,
    budgetUsd: typeof saved.budgetUsd === 'number' && saved.budgetUsd > 0 ? saved.budgetUsd : null,
    usage: saved.usage && typeof saved.usage === 'object' ? saved.usage : {},
    usageSince: saved.usageSince ?? now().toISOString(),
    version: 0,
    hasCredentials() { return this.keySource !== 'none' },
    spentUsd() { return spentOf(this.usage) },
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

  function snapshot() {
    return {
      enabled: store.enabled,
      configured: store.hasCredentials(),
      keySource: store.keySource,
      keyPreview: store.keySource === 'file' || store.keySource === 'env' ? maskKey(store.apiKey) : '',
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
    writeKeyTo(envPath, apiKey)
    if (backupPath) {
      try {
        mkdirSync(options.keyBackupDir!, { recursive: true })
        writeKeyTo(backupPath, apiKey)
      } catch { /* 備份寫不進去不影響專案裡的那份 */ }
    }
  }

  async function saveKey(raw: unknown): Promise<{ ok: true; warning?: string } | { ok: false; reason: 'format' | 'auth' }> {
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
    if (store.keySource === 'file') writeKey(null)
    store.apiKey = options.envApiKey
    store.keySource = options.envApiKey ? 'env' : options.authToken || options.hasLogin ? 'login' : 'none'
    store.version += 1
  }

  function update(input: { model?: unknown; budgetUsd?: unknown }) {
    const next = parseSettingsUpdate(input)
    if (!next) return false
    if (next.model) store.model = next.model
    if (next.budgetUsd !== undefined) store.budgetUsd = next.budgetUsd
    persist(true)
    return true
  }

  function resetUsage() {
    store.usage = {}
    store.usageSince = now().toISOString()
    persist(true)
  }

  return { store, snapshot, saveKey, clearKey, update, resetUsage, flush: () => persist(true) }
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
    if (url === '/api/settings' && request.method === 'GET') return sendJson(response, 200, settings.snapshot())
    if (!sameOrigin(request)) return sendJson(response, 403, { error: 'origin' })
    if (url === '/api/settings/key' && request.method === 'DELETE') { settings.clearKey(); return sendJson(response, 200, settings.snapshot()) }
    if (url === '/api/settings/usage/reset' && request.method === 'POST') { settings.resetUsage(); return sendJson(response, 200, settings.snapshot()) }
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
      return sendJson(response, 200, { ...settings.snapshot(), warning: result.warning })
    }
    if (!settings.update(body)) return sendJson(response, 400, { error: 'invalid' })
    return sendJson(response, 200, settings.snapshot())
  }
}
