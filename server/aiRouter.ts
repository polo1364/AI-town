import type { z } from 'zod/v4'
import { AI_PROVIDERS, type AiProvider } from './aiPricing.ts'
import { createClaudeCaller, type CallResult, type ClaudeCallerOptions } from './claude.ts'
import { createDeepSeekCaller, type FetchLike } from './deepseek.ts'

/**
 * 每位居民由一家 AI 負責（Claude 或 DeepSeek），彼此的思考互不干涉。
 * 請求帶著「這是誰的 AI」，這裡就交給那一家；那一家沒設定金鑰時，改用另一家（只設一把就全部用那一家）。
 */

export interface AiCallRequest<T> {
  model: string
  effort: 'low' | 'medium' | 'high'
  schema: z.ZodType<T>
  system: string
  prompt: string
  accept: (value: T) => T | null
}

interface Caller {
  call<T>(request: AiCallRequest<T>): Promise<CallResult<T>>
  usable(): boolean
  model(): string | undefined
  stats(): { requests: number; inputTokens: number; outputTokens: number; failures: number }
}

export interface AiRouterOptions extends ClaudeCallerOptions {
  /** 測試用：取代 DeepSeek 的網路請求。 */
  deepseekFetch?: FetchLike
}

export function createAiRouter(options: AiRouterOptions) {
  const callers: Partial<Record<AiProvider, Caller>> = { claude: createClaudeCaller(options) }
  // DeepSeek 的金鑰只放在右上角的 AI 設定裡，沒有設定就只有 Claude。
  if (options.store) callers.deepseek = createDeepSeekCaller({ store: options.store, fetch: options.deepseekFetch, now: options.now, requestsPerMinute: options.requestsPerMinute, maxInFlight: options.maxInFlight })

  /** 這位居民的 AI 現在由哪一家回答；兩家都不能用時回 null。 */
  function pick(wanted: AiProvider = 'claude'): AiProvider | null {
    const order = wanted === 'deepseek' ? ['deepseek', 'claude'] as const : ['claude', 'deepseek'] as const
    return order.find((provider) => callers[provider]?.usable()) ?? null
  }

  async function call<T>(wanted: AiProvider | undefined, request: AiCallRequest<T>): Promise<CallResult<T> & { provider?: AiProvider }> {
    const provider = pick(wanted) ?? wanted ?? 'claude'
    const caller = callers[provider] ?? callers.claude!
    const result = await caller.call(request)
    return { ...result, provider }
  }

  const providers = () => Object.fromEntries(AI_PROVIDERS.map((provider) => [provider, Boolean(callers[provider]?.usable())])) as Record<AiProvider, boolean>
  const usable = () => AI_PROVIDERS.some((provider) => callers[provider]?.usable())
  const stats = () => {
    const total = { requests: 0, inputTokens: 0, outputTokens: 0, failures: 0 }
    for (const caller of Object.values(callers)) {
      const part = caller.stats()
      total.requests += part.requests; total.inputTokens += part.inputTokens; total.outputTokens += part.outputTokens; total.failures += part.failures
    }
    return total
  }
  return { call, pick, usable, providers, stats, model: (provider: AiProvider = 'claude') => callers[provider]?.model() }
}

export type AiRouter = ReturnType<typeof createAiRouter>
