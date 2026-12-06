import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod/v4'
import type { AiSettingsStore } from './aiPricing.ts'

/** 共用的 Claude 呼叫器：金鑰、速率上限、拒答與錯誤處理、用量統計都在這裡。 */

export type ParseCall = (params: Parameters<Anthropic['messages']['parse']>[0]) => Promise<{
  stop_reason: string | null
  parsed_output?: unknown
  usage: { input_tokens: number; output_tokens: number }
}>

export interface ClaudeCallerOptions {
  /** 關掉時一律回報 unavailable，網頁改用內建行為。 */
  enabled: boolean
  /** 伺服器啟動時有沒有找到任何金鑰或登入檔；沒有就直接回報未設定，不送出請求。 */
  hasCredentials?: boolean
  apiKey?: string
  authToken?: string
  /** 測試用：取代真正的 API 呼叫。 */
  parse?: ParseCall
  /** 右上角 AI 設定：有的話，金鑰、模型、用量與花費上限都以這裡為準。 */
  store?: AiSettingsStore
  now?: () => number
  requestsPerMinute: number
  maxInFlight: number
}

export type CallFailure = { ok: false; status: number; reason: 'unavailable' | 'auth' | 'busy' | 'refused' | 'invalid' | 'error' | 'budget' }
export type CallResult<T> = { ok: true; value: T; usage: { input: number; output: number } } | CallFailure

export function createClaudeCaller(options: ClaudeCallerOptions) {
  const now = options.now ?? Date.now
  const recent: number[] = []
  const stats = { requests: 0, inputTokens: 0, outputTokens: 0, failures: 0 }
  let inFlight = 0
  let authFailed = false
  let parse = options.parse
  const store = options.store
  // 在設定面板換了金鑰：重建連線，之前的金鑰錯誤也不再算數。
  let storeVersion = store?.version ?? 0
  const syncStore = () => {
    if (!store || store.version === storeVersion) return
    storeVersion = store.version
    authFailed = false
    if (!options.parse) parse = undefined
  }
  const usable = () => {
    syncStore()
    if (store) return store.enabled && store.hasCredentials() && !authFailed && !store.overBudget()
    return options.enabled && options.hasCredentials !== false && !authFailed
  }
  const getParse = (): ParseCall => {
    if (!parse) {
      // 沒有指定金鑰時，SDK 會自己找 ANTHROPIC_API_KEY 或 ant auth login 的登入檔。
      const apiKey = store ? store.apiKey : options.apiKey
      const authToken = store ? store.authToken : options.authToken
      const client = new Anthropic({
        // SDK 預設等 10 分鐘、重試 2 次；連線卡住時名額會被佔滿，其他居民全部排不進來。
        timeout: 60_000,
        maxRetries: 1,
        // 網頁版（GitHub Pages）由玩家的瀏覽器直接連 Anthropic，用的是玩家自己的金鑰。
        ...('window' in globalThis ? { dangerouslyAllowBrowser: true } : {}),
        ...(apiKey ? { apiKey } : {}),
        ...(authToken ? { authToken } : {}),
      })
      parse = (params) => client.messages.parse(params)
    }
    return parse
  }

  async function call<T>(request: {
    model: string
    effort: 'low' | 'medium' | 'high'
    schema: z.ZodType<T>
    system: string
    prompt: string
    /** 解析後再檢查一次；回傳 null 表示內容不能用。 */
    accept: (value: T) => T | null
  }): Promise<CallResult<T>> {
    if (!usable()) return { ok: false, status: 503, reason: authFailed ? 'auth' : store?.overBudget() ? 'budget' : 'unavailable' }
    const model = store?.model ?? request.model
    const time = now()
    while (recent.length && time - recent[0] > 60_000) recent.shift()
    if (inFlight >= options.maxInFlight || recent.length >= options.requestsPerMinute) return { ok: false, status: 429, reason: 'busy' }
    recent.push(time)
    inFlight += 1
    stats.requests += 1
    try {
      const response = await getParse()({
        model,
        max_tokens: 4000,
        output_config: { effort: request.effort, format: zodOutputFormat(request.schema) },
        system: request.system,
        messages: [{ role: 'user', content: request.prompt }],
      })
      stats.inputTokens += response.usage.input_tokens
      stats.outputTokens += response.usage.output_tokens
      const usage = { input: response.usage.input_tokens, output: response.usage.output_tokens }
      store?.record(model, usage)
      if (response.stop_reason === 'refusal') { stats.failures += 1; return { ok: false, status: 502, reason: 'refused' } }
      const parsed = request.schema.safeParse(response.parsed_output)
      const value = parsed.success ? request.accept(parsed.data) : null
      if (!value) { stats.failures += 1; return { ok: false, status: 502, reason: 'invalid' } }
      return { ok: true, value, usage }
    } catch (error) {
      stats.failures += 1
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
        authFailed = true
        return { ok: false, status: 503, reason: 'auth' }
      }
      if (error instanceof Anthropic.RateLimitError) return { ok: false, status: 429, reason: 'busy' }
      if (error instanceof Anthropic.APIError) return { ok: false, status: 502, reason: 'error' }
      // 回應被截斷或不是合法 JSON：SDK 解析失敗。這跟金鑰無關，只是這一次的內容不能用。
      if (error instanceof Anthropic.AnthropicError && error.message.startsWith('Failed to parse structured output')) {
        return { ok: false, status: 502, reason: 'invalid' }
      }
      // 找不到任何金鑰時 SDK 會在送出前就丟錯；視同未設定。
      if (error instanceof Anthropic.AnthropicError) {
        authFailed = true
        return { ok: false, status: 503, reason: 'auth' }
      }
      return { ok: false, status: 502, reason: 'error' }
    } finally {
      inFlight -= 1
    }
  }

  return { call, usable, model: () => store?.model, stats: () => ({ ...stats }) }
}

export type ClaudeCaller = ReturnType<typeof createClaudeCaller>
