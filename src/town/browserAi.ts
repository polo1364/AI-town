import Anthropic from '@anthropic-ai/sdk'
import {
  DEEPSEEK_KEY_PATTERN, DEEPSEEK_MODELS, deepseekSnapshot, DEFAULT_DEEPSEEK_MODEL, DEFAULT_MODEL, KEY_PATTERN, maskKey, MODEL_CHOICES,
  parseSettingsUpdate, spentOf, usageRows, type AiSettingsStore, type ModelUsage,
} from '../../server/aiPricing.ts'
import { verifyDeepSeekKey, type FetchLike } from '../../server/deepseek.ts'
import { createMindService, decideRequestSchema, episodeRequestSchema, planRequestSchema, reflectRequestSchema, thinkRequestSchema } from '../../server/townMind.ts'
import { createTalkService, talkRequestSchema } from '../../server/townTalk.ts'

/**
 * 網頁版（GitHub Pages）沒有伺服器：/api/* 改在玩家自己的瀏覽器裡處理。
 * 金鑰是玩家自己貼的，只存在這個瀏覽器的 localStorage，由瀏覽器直接連 Anthropic。
 * 別人打開同一個網址看不到，也不會花到別人的額度。
 */

const STORAGE_KEY = 'town-ai-browser'

interface Saved { apiKey?: string; model?: string; deepseekKey?: string; deepseekModel?: string; budgetUsd?: number | null; usage?: Record<string, ModelUsage>; usageSince?: string }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>
export type Verify = (apiKey: string) => Promise<'ok' | 'auth' | 'network'>
export interface ApiReply { status: number; body: unknown }

const defaultStorage = (): Storage | null => { try { return globalThis.localStorage ?? null } catch { return null } }

const defaultVerify: Verify = async (apiKey) => {
  try {
    await new Anthropic({ apiKey, dangerouslyAllowBrowser: true }).models.list({ limit: 1 })
    return 'ok'
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return 'auth'
    return 'network'
  }
}

export function createBrowserTownApi(options: { storage?: Storage | null; verify?: Verify; verifyDeepSeek?: Verify; now?: () => Date; parse?: Parameters<typeof createTalkService>[0]['parse']; deepseekFetch?: FetchLike } = {}) {
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  const verify = options.verify ?? defaultVerify
  // DeepSeek 允許瀏覽器直接連線，網頁版也能用玩家自己的 DeepSeek 金鑰。
  const verifyDeepSeek = options.verifyDeepSeek ?? ((apiKey: string) => verifyDeepSeekKey(apiKey))
  const now = options.now ?? (() => new Date())
  let saved: Saved = {}
  try { saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}') as Saved } catch { saved = {} }
  const savedKey = typeof saved.apiKey === 'string' && KEY_PATTERN.test(saved.apiKey) ? saved.apiKey : undefined
  const savedDeepSeekKey = typeof saved.deepseekKey === 'string' && DEEPSEEK_KEY_PATTERN.test(saved.deepseekKey) ? saved.deepseekKey : undefined

  const persist = () => {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify({
        apiKey: store.apiKey, model: store.model, deepseekKey: store.deepseek.apiKey, deepseekModel: store.deepseek.model,
        budgetUsd: store.budgetUsd, usage: store.usage, usageSince: store.usageSince,
      }))
    } catch { /* 存不了就只在這次開著時有效 */ }
  }

  const store: AiSettingsStore = {
    enabled: true,
    apiKey: savedKey,
    keySource: savedKey ? 'browser' : 'none',
    model: MODEL_CHOICES.some(({ id }) => id === saved.model) ? saved.model! : DEFAULT_MODEL,
    budgetUsd: typeof saved.budgetUsd === 'number' && saved.budgetUsd > 0 ? saved.budgetUsd : null,
    usage: saved.usage && typeof saved.usage === 'object' ? saved.usage : {},
    usageSince: saved.usageSince ?? now().toISOString(),
    version: 0,
    deepseek: {
      apiKey: savedDeepSeekKey,
      keySource: savedDeepSeekKey ? 'browser' : 'none',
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

  const talk = createTalkService({ enabled: true, store, parse: options.parse, deepseekFetch: options.deepseekFetch })
  const mind = createMindService({ enabled: true, store, parse: options.parse, deepseekFetch: options.deepseekFetch })

  const snapshot = () => ({
    enabled: true,
    browser: true,
    deepseek: deepseekSnapshot(store.deepseek),
    configured: store.hasCredentials(),
    keySource: store.keySource,
    keyPreview: maskKey(store.apiKey),
    model: store.model,
    models: MODEL_CHOICES,
    budgetUsd: store.budgetUsd,
    spentUsd: store.spentUsd(),
    overBudget: store.overBudget(),
    usageSince: store.usageSince,
    usage: usageRows(store.usage),
  })

  const reply = (status: number, body: unknown): ApiReply => ({ status, body })
  const fail = (result: { status: number; reason: string }) => reply(result.status, { error: result.reason })

  /** 對應伺服器版的 /api/settings、/api/talk、/api/mind/*。 */
  async function handle(method: string, path: string, body: unknown): Promise<ApiReply> {
    const input = (body ?? {}) as Record<string, unknown>
    if (path === '/api/settings' && method === 'GET') return reply(200, snapshot())
    if (path === '/api/settings' && method === 'POST') {
      const next = parseSettingsUpdate(input)
      if (!next) return reply(400, { error: 'invalid' })
      if (next.model) store.model = next.model
      if (next.deepseekModel) store.deepseek = { ...store.deepseek, model: next.deepseekModel }
      if (next.budgetUsd !== undefined) store.budgetUsd = next.budgetUsd
      persist()
      return reply(200, snapshot())
    }
    if (path === '/api/settings/deepseek-key' && method === 'POST') {
      const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
      if (!DEEPSEEK_KEY_PATTERN.test(apiKey)) return reply(400, { error: 'format' })
      const checked = await verifyDeepSeek(apiKey)
      if (checked === 'auth') return reply(400, { error: 'auth' })
      store.deepseek = { ...store.deepseek, apiKey, keySource: 'browser', version: store.deepseek.version + 1 }
      persist()
      try { void globalThis.navigator?.storage?.persist?.().catch(() => false) } catch { /* 不支援就算了 */ }
      return reply(200, { ...snapshot(), warning: checked === 'ok' ? undefined : 'network' })
    }
    if (path === '/api/settings/deepseek-key' && method === 'DELETE') {
      store.deepseek = { ...store.deepseek, apiKey: undefined, keySource: 'none', version: store.deepseek.version + 1 }
      persist()
      return reply(200, snapshot())
    }
    if (path === '/api/settings/key' && method === 'POST') {
      const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
      if (!KEY_PATTERN.test(apiKey)) return reply(400, { error: 'format' })
      const checked = await verify(apiKey)
      if (checked === 'auth') return reply(400, { error: 'auth' })
      store.apiKey = apiKey
      store.keySource = 'browser'
      store.version += 1
      persist()
      // 請瀏覽器把這個網站的資料當成要長期保存的，空間不夠時不要先清掉金鑰。
      try { void globalThis.navigator?.storage?.persist?.().catch(() => false) } catch { /* 不支援就算了 */ }
      return reply(200, { ...snapshot(), warning: checked === 'ok' ? undefined : 'network' })
    }
    if (path === '/api/settings/key' && method === 'DELETE') {
      store.apiKey = undefined
      store.keySource = 'none'
      store.version += 1
      persist()
      return reply(200, snapshot())
    }
    if (path === '/api/settings/usage/reset' && method === 'POST') {
      store.usage = {}
      store.usageSince = now().toISOString()
      persist()
      return reply(200, snapshot())
    }
    if (path === '/api/talk/status') return reply(200, talk.status())
    if (path === '/api/mind/status') return reply(200, mind.status())
    if (method !== 'POST') return reply(404, { error: 'missing' })
    if (path === '/api/talk') {
      const parsed = talkRequestSchema.safeParse(body)
      if (!parsed.success) return reply(400, { error: 'invalid' })
      const result = await talk.talk(parsed.data)
      return result.ok ? reply(200, { lines: result.lines }) : fail(result)
    }
    if (path === '/api/mind/plan') {
      const parsed = planRequestSchema.safeParse(body)
      if (!parsed.success) return reply(400, { error: 'invalid' })
      const result = await mind.plan(parsed.data)
      return result.ok ? reply(200, result.value) : fail(result)
    }
    if (path === '/api/mind/decide') {
      const parsed = decideRequestSchema.safeParse(body)
      if (!parsed.success) return reply(400, { error: 'invalid' })
      const result = await mind.decide(parsed.data)
      return result.ok ? reply(200, result.value) : fail(result)
    }
    if (path === '/api/mind/think') {
      const parsed = thinkRequestSchema.safeParse(body)
      if (!parsed.success) return reply(400, { error: 'invalid' })
      const result = await mind.think(parsed.data)
      return result.ok ? reply(200, result.value) : fail(result)
    }
    if (path === '/api/mind/episode') {
      const parsed = episodeRequestSchema.safeParse(body)
      if (!parsed.success) return reply(400, { error: 'invalid' })
      const result = await mind.episode(parsed.data)
      return result.ok ? reply(200, result.value) : fail(result)
    }
    if (path === '/api/mind/reflect') {
      const parsed = reflectRequestSchema.safeParse(body)
      if (!parsed.success) return reply(400, { error: 'invalid' })
      const result = await mind.reflect(parsed.data)
      return result.ok ? reply(200, result.value) : fail(result)
    }
    return reply(404, { error: 'missing' })
  }

  return { handle, store, snapshot }
}

let shared: ReturnType<typeof createBrowserTownApi> | null = null

/** 給 townFetch 用：把 /api/* 請求轉成瀏覽器內的處理，回傳一般的 Response。 */
export async function browserFetch(path: string, init?: RequestInit): Promise<Response> {
  shared ??= createBrowserTownApi()
  let body: unknown
  if (typeof init?.body === 'string' && init.body) {
    try { body = JSON.parse(init.body) } catch { return json({ status: 400, body: { error: 'invalid' } }) }
  }
  return json(await shared.handle((init?.method ?? 'GET').toUpperCase(), path, body))
}

const json = ({ status, body }: ApiReply) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })
