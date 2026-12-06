import { z } from 'zod/v4'
import type { AiSettingsStore } from './aiPricing.ts'
import type { CallFailure, CallResult } from './claude.ts'

/**
 * DeepSeek 呼叫器：和 Claude 呼叫器同一個介面（call / usable / model / stats），
 * 只是改用 DeepSeek 的 OpenAI 格式 API（https://api.deepseek.com/chat/completions）與 JSON Output。
 * 伺服器版和網頁版（瀏覽器直接連 DeepSeek）都用這個檔案，所以不能引用 Node 專用的模組。
 */

export const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ status: number; ok: boolean; json(): Promise<unknown> }>

export interface DeepSeekCallerOptions {
  store: AiSettingsStore
  /** 測試用：取代真正的網路請求。 */
  fetch?: FetchLike
  now?: () => number
  requestsPerMinute: number
  maxInFlight: number
}

interface ChatResponse {
  choices?: Array<{ finish_reason?: string | null; message?: { content?: string | null } }>
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

/** DeepSeek 的 JSON Output 要在提示裡寫出「json」和格式範例；這裡直接附上 JSON Schema。 */
export function jsonInstructions(schema: z.ZodType) {
  const { $schema: _ignored, ...shape } = z.toJSONSchema(schema) as Record<string, unknown>
  return `\n\n輸出格式：只輸出一個 json 物件，不要有其他文字，欄位要完全符合這個 JSON Schema：\n${JSON.stringify(shape)}`
}

/** 檢查 DeepSeek 金鑰能不能用（列出模型）。 */
export async function verifyDeepSeekKey(apiKey: string, fetcher: FetchLike = defaultFetch): Promise<'ok' | 'auth' | 'network'> {
  try {
    const response = await fetcher(`${DEEPSEEK_BASE_URL}/models`, { method: 'GET', headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(15_000) })
    if (response.ok) return 'ok'
    return response.status === 401 || response.status === 403 ? 'auth' : 'network'
  } catch {
    return 'network'
  }
}

/** 一次請求最多等這麼久。 */
const REQUEST_TIMEOUT_MS = 60_000

const defaultFetch: FetchLike = (url, init) => globalThis.fetch(url, init)

export function createDeepSeekCaller(options: DeepSeekCallerOptions) {
  const now = options.now ?? Date.now
  const fetcher = options.fetch ?? defaultFetch
  const store = options.store
  const recent: number[] = []
  const stats = { requests: 0, inputTokens: 0, outputTokens: 0, failures: 0 }
  let inFlight = 0
  let authFailed = false
  // 在設定面板換了金鑰：之前的金鑰錯誤不再算數。
  let version = store.deepseek.version
  const settings = () => {
    if (store.deepseek.version !== version) { version = store.deepseek.version; authFailed = false }
    return store.deepseek
  }
  const usable = () => {
    const current = settings()
    return store.enabled && current.keySource !== 'none' && !!current.apiKey && !authFailed && !store.overBudget()
  }

  async function call<T>(request: {
    model?: string
    effort: 'low' | 'medium' | 'high'
    schema: z.ZodType<T>
    system: string
    prompt: string
    accept: (value: T) => T | null
  }): Promise<CallResult<T>> {
    if (!usable()) return { ok: false, status: 503, reason: authFailed ? 'auth' : store.overBudget() ? 'budget' : 'unavailable' }
    const { apiKey, model } = settings()
    const time = now()
    while (recent.length && time - recent[0] > 60_000) recent.shift()
    if (inFlight >= options.maxInFlight || recent.length >= options.requestsPerMinute) return { ok: false, status: 429, reason: 'busy' }
    recent.push(time)
    inFlight += 1
    stats.requests += 1
    const fail = (reason: CallFailure['reason'], status = 502): CallFailure => { stats.failures += 1; return { ok: false, status, reason } }
    try {
      const response = await fetcher(`${DEEPSEEK_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: request.system + jsonInstructions(request.schema) },
            { role: 'user', content: request.prompt },
          ],
          response_format: { type: 'json_object' },
          max_tokens: 4000,
          // 小鎮閒聊不需要深思：low 關掉思考模式，泡泡比較快出現。
          ...(request.effort === 'low'
            ? { thinking: { type: 'disabled' } }
            : { thinking: { type: 'enabled' }, reasoning_effort: request.effort === 'high' ? 'high' : 'low' }),
          stream: false,
        }),
        // 連線卡住時不要一直佔著名額。
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (response.status === 401 || response.status === 403) { authFailed = true; return fail('auth', 503) }
      // 402：帳戶餘額不足。先停用 DeepSeek，換一把金鑰（或儲值後重新儲存）才再試。
      if (response.status === 402) { authFailed = true; return fail('auth', 503) }
      if (response.status === 429) return fail('busy', 429)
      if (!response.ok) return fail('error')
      const body = await response.json() as ChatResponse
      const usage = { input: body.usage?.prompt_tokens ?? 0, output: body.usage?.completion_tokens ?? 0 }
      stats.inputTokens += usage.input
      stats.outputTokens += usage.output
      store.record(model, usage)
      const choice = body.choices?.[0]
      if (choice?.finish_reason === 'content_filter') return fail('refused')
      let json: unknown
      try { json = JSON.parse(choice?.message?.content ?? '') } catch { return fail('invalid') }
      const parsed = request.schema.safeParse(json)
      const value = parsed.success ? request.accept(parsed.data) : null
      if (!value) return fail('invalid')
      return { ok: true, value, usage }
    } catch {
      return fail('error')
    } finally {
      inFlight -= 1
    }
  }

  return { call, usable, model: () => store.deepseek.model, stats: () => ({ ...stats }) }
}

export type DeepSeekCaller = ReturnType<typeof createDeepSeekCaller>
