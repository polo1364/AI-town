import Anthropic from '@anthropic-ai/sdk'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { readBody, sendJson } from './townTalk.ts'

/**
 * 右上角「AI 設定」的伺服器端：金鑰、模型、花費統計與上限。
 * - 金鑰只存在本機專案的 .env.local（不會被 commit），回給網頁的只有遮住的預覽。
 * - 模型、花費上限與用量存在 .town-ai.local.json。
 * - 花費是依每次回應的 token 用量與官方定價估算的，不是帳戶餘額（一般金鑰查不到餘額）。
 */

import {
  DEEPSEEK_KEY_PATTERN, DEEPSEEK_MODELS, deepseekSnapshot, DEFAULT_DEEPSEEK_MODEL, DEFAULT_MODEL, KEY_PATTERN, maskKey, MODEL_CHOICES,
  parseSettingsUpdate, spentOf, usageRows, type AiProvider, type AiSettingsStore, type KeySource, type ModelUsage,
} from './aiPricing.ts'
import { verifyDeepSeekKey } from './deepseek.ts'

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
  /** 環境變數裡的 DeepSeek 金鑰（DEEPSEEK_API_KEY）。 */
  envDeepSeekKey?: string
  /** 測試用：取代真正的金鑰檢查。 */
  verify?: (apiKey: string) => Promise<'ok' | 'auth' | 'network'>
  verifyDeepSeek?: (apiKey: string) => Promise<'ok' | 'auth' | 'network'>
}

const ENV_FILE = '.env.local'
const SETTINGS_FILE = '.town-ai.local.json'
/** .env.local 裡兩家的金鑰各自一行。 */
const KEY_NAMES: Record<AiProvider, string> = { claude: 'ANTHROPIC_API_KEY', deepseek: 'DEEPSEEK_API_KEY' }
const keyLine = (provider: AiProvider) => new RegExp(`^\\s*${KEY_NAMES[provider]}\\s*=\\s*(.*)$`, 'm')

const readText = (path: string) => existsSync(path) ? readFileSync(path, 'utf8') : ''
const unquote = (value: string) => value.trim().replace(/^(['"])(.*)\1$/, '$2')

function writeKeyTo(path: string, apiKey: string | null, provider: AiProvider = 'claude') {
  const text = readText(path)
  const line = keyLine(provider)
  const without = text.split(/\r?\n/).filter((entry) => !line.test(entry))
  while (without.length && without.at(-1) === '') without.pop()
  const lines = apiKey ? [...without, `${KEY_NAMES[provider]}=${apiKey}`] : without
  writeFileSync(path, lines.length ? `${lines.join('\n')}\n` : '', 'utf8')
}

export function createAiSettings(options: AiSettingsOptions) {
  const envPath = join(options.root, ENV_FILE)
  const settingsPath = join(options.root, SETTINGS_FILE)
  const now = options.now ?? (() => new Date())
  const backupPath = options.keyBackupDir ? join(options.keyBackupDir, ENV_FILE) : null
  const keyIn = (path: string | null, provider: AiProvider = 'claude') => path ? unquote(readText(path).match(keyLine(provider))?.[1] ?? '') || undefined : undefined
  const restore = (provider: AiProvider) => {
    const backupKey = keyIn(backupPath, provider)
    // 專案裡的 .env.local 不見了、但備份還在：補回專案裡。
    if (backupKey && !keyIn(envPath, provider)) { try { writeKeyTo(envPath, backupKey, provider) } catch { /* 寫不進去就只用備份 */ } }
    return keyIn(envPath, provider) ?? backupKey
  }
  const fileKey = restore('claude')
  const deepseekFileKey = restore('deepseek')
  let saved: { model?: string; deepseekModel?: string; budgetUsd?: number | null; usage?: Record<string, ModelUsage>; usageSince?: string } = {}
  try { saved = JSON.parse(readText(settingsPath) || '{}') } catch { saved = {}; console.warn(`[town-ai] ${SETTINGS_FILE} 讀不出來，模型、花費上限與用量先用預設值`) }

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
    deepseek: {
      apiKey: deepseekFileKey ?? options.envDeepSeekKey,
      keySource: (deepseekFileKey ? 'file' : options.envDeepSeekKey ? 'env' : 'none') as KeySource,
      model: DEEPSEEK_MODELS.some(({ id }) => id === saved.deepseekModel) ? saved.deepseekModel! : DEFAULT_DEEPSEEK_MODEL,
      version: 0,
    },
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
        // 先寫暫存檔再換名：寫到一半被關掉也不會留下半個檔案（那樣用量和花費上限會一起歸零）。
        const temporaryPath = `${settingsPath}.tmp`
        writeFileSync(temporaryPath, `${JSON.stringify({ model: store.model, deepseekModel: store.deepseek.model, budgetUsd: store.budgetUsd, usage: store.usage, usageSince: store.usageSince }, null, 2)}\n`, 'utf8')
        renameSync(temporaryPath, settingsPath)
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

  const verifyDeepSeek = options.verifyDeepSeek ?? ((apiKey: string) => verifyDeepSeekKey(apiKey))

  function snapshot() {
    return {
      enabled: store.enabled,
      deepseek: deepseekSnapshot(store.deepseek),
      configured: store.hasCredentials(),
      keySource: store.keySource,
      keyPreview: store.keySource === 'file' || store.keySource === 'env' ? maskKey(store.apiKey) : '',
      model: store.model,
      models: MODEL_CHOICES,
      budgetUsd: store.budgetUsd,
      spentUsd: store.spentUsd(),
      overBudget: store.overBudget(),
      usageSince: store.usageSince,
      usage: usageRows(store.usage),
    }
  }

  function writeKey(apiKey: string | null, provider: AiProvider = 'claude') {
    writeKeyTo(envPath, apiKey, provider)
    if (backupPath) {
      try {
        mkdirSync(options.keyBackupDir!, { recursive: true })
        writeKeyTo(backupPath, apiKey, provider)
      } catch { /* 備份寫不進去不影響專案裡的那份 */ }
    }
  }

  async function saveKey(raw: unknown, provider: AiProvider = 'claude'): Promise<{ ok: true; warning?: string } | { ok: false; reason: 'format' | 'auth' }> {
    const apiKey = typeof raw === 'string' ? raw.trim() : ''
    if (provider === 'deepseek') {
      if (!DEEPSEEK_KEY_PATTERN.test(apiKey)) return { ok: false, reason: 'format' }
      const checked = await verifyDeepSeek(apiKey)
      if (checked === 'auth') return { ok: false, reason: 'auth' }
      writeKey(apiKey, 'deepseek')
      store.deepseek = { ...store.deepseek, apiKey, keySource: 'file', version: store.deepseek.version + 1 }
      return checked === 'ok' ? { ok: true } : { ok: true, warning: 'network' }
    }
    if (!KEY_PATTERN.test(apiKey)) return { ok: false, reason: 'format' }
    const checked = await verify(apiKey)
    if (checked === 'auth') return { ok: false, reason: 'auth' }
    writeKey(apiKey)
    store.apiKey = apiKey
    store.keySource = 'file'
    store.version += 1
    return checked === 'ok' ? { ok: true } : { ok: true, warning: 'network' }
  }

  function clearKey(provider: AiProvider = 'claude') {
    if (provider === 'deepseek') {
      if (store.deepseek.keySource === 'file') writeKey(null, 'deepseek')
      const envKey = options.envDeepSeekKey
      store.deepseek = { ...store.deepseek, apiKey: envKey, keySource: envKey ? 'env' : 'none', version: store.deepseek.version + 1 }
      return
    }
    if (store.keySource === 'file') writeKey(null)
    store.apiKey = options.envApiKey
    store.keySource = options.envApiKey ? 'env' : options.authToken || options.hasLogin ? 'login' : 'none'
    store.version += 1
  }

  function update(input: { model?: unknown; deepseekModel?: unknown; budgetUsd?: unknown }) {
    const next = parseSettingsUpdate(input)
    if (!next) return false
    if (next.model) store.model = next.model
    if (next.deepseekModel) store.deepseek = { ...store.deepseek, model: next.deepseekModel }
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
    if (url !== '/api/settings' && url !== '/api/settings/key' && url !== '/api/settings/deepseek-key' && url !== '/api/settings/usage/reset') return next()
    if (url === '/api/settings' && request.method === 'GET') return sendJson(response, 200, settings.snapshot())
    if (!sameOrigin(request)) return sendJson(response, 403, { error: 'origin' })
    // DeepSeek 的金鑰走自己的網址：/api/settings/deepseek-key。
    const provider = url === '/api/settings/deepseek-key' ? 'deepseek' as const : 'claude' as const
    if ((url === '/api/settings/key' || url === '/api/settings/deepseek-key') && request.method === 'DELETE') { settings.clearKey(provider); return sendJson(response, 200, settings.snapshot()) }
    if (url === '/api/settings/usage/reset' && request.method === 'POST') { settings.resetUsage(); return sendJson(response, 200, settings.snapshot()) }
    if (request.method !== 'POST') return sendJson(response, 405, { error: 'method' })
    let body: Record<string, unknown>
    try {
      body = JSON.parse(await readBody(request)) as Record<string, unknown>
    } catch {
      return sendJson(response, 400, { error: 'invalid' })
    }
    if (url === '/api/settings/key' || url === '/api/settings/deepseek-key') {
      const result = await settings.saveKey(body.apiKey, provider)
      if (!result.ok) return sendJson(response, 400, { error: result.reason })
      return sendJson(response, 200, { ...settings.snapshot(), warning: result.warning })
    }
    if (!settings.update(body)) return sendJson(response, 400, { error: 'invalid' })
    return sendJson(response, 200, settings.snapshot())
  }
}
