/**
 * 轉換工具用的 AI：跟小鎮伺服器用同一套設定（.env.local 的金鑰、.town-ai.local.json 的模型、用量與花費上限），
 * 所以轉換花的錢也會算進右上角「AI 設定」的用量。
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AiProvider } from '../../server/aiPricing.ts'
import { createAiRouter } from '../../server/aiRouter.ts'
import { createAiSettings } from '../../server/aiSettings.ts'
import { MIND_MODEL } from '../../server/townMind.ts'
import type { AskAi } from './extract'

const RETRIES = 3

export function createAsk(root: string, provider: AiProvider, log: (line: string) => void): { ask: AskAi | null; flush: () => void } {
  const env = process.env
  const settings = createAiSettings({
    root, enabled: true,
    keyBackupDir: join(homedir(), '.ai-town'),
    envApiKey: env.ANTHROPIC_API_KEY || undefined,
    envDeepSeekKey: env.DEEPSEEK_API_KEY || undefined,
    authToken: env.ANTHROPIC_AUTH_TOKEN || undefined,
    hasLogin: Boolean(env.ANTHROPIC_PROFILE || existsSync(join(homedir(), '.config', 'anthropic'))),
  })
  const router = createAiRouter({ enabled: true, store: settings.store, requestsPerMinute: 20, maxInFlight: 1 })
  if (!router.usable()) return { ask: null, flush: () => settings.flush() }
  const ask: AskAi = async ({ schema, system, prompt }) => {
    for (let attempt = 1; ; attempt += 1) {
      const result = await router.call(provider, { model: MIND_MODEL, effort: 'medium', schema, system, prompt, accept: (value) => value })
      if (result.ok) return result.value
      const retry = (result.reason === 'busy' || result.reason === 'invalid' || result.reason === 'error') && attempt < RETRIES
      if (!retry) throw new Error(`AI 回應失敗（${result.reason}）`)
      log(`  AI 回應失敗（${result.reason}），${attempt * 5} 秒後重試…`)
      await new Promise((resolve) => setTimeout(resolve, attempt * 5000))
    }
  }
  return { ask, flush: () => settings.flush() }
}
