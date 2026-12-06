/**
 * 模型、定價與共用的設定介面。伺服器和網頁版（GitHub Pages，用玩家自己的金鑰）都會用到，
 * 所以這裡不能引用任何 Node 專用的模組。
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

/** 金鑰從哪裡來：本機 .env.local、環境變數、ant 登入檔、玩家瀏覽器，或沒有。 */
export type KeySource = 'file' | 'env' | 'login' | 'browser' | 'none'
export interface ModelUsage { input: number; output: number; requests: number }

/** 和 Claude 呼叫器共用的設定：呼叫器每次呼叫時讀這裡的金鑰與模型，並把用量記回來。 */
export interface AiSettingsStore {
  enabled: boolean
  apiKey?: string
  authToken?: string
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

export const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{20,}$/

export const priceOf = (model: string) => MODEL_CHOICES.find(({ id }) => id === model) ?? MODEL_CHOICES[0]
export const costOf = (model: string, usage: { input: number; output: number }) => {
  const price = priceOf(model)
  return (usage.input * price.input + usage.output * price.output) / 1_000_000
}

export function maskKey(key: string | undefined) {
  if (!key) return ''
  return `${key.slice(0, 10)}…${key.slice(-4)}`
}

export const spentOf = (usage: Record<string, ModelUsage>) => Object.entries(usage).reduce((sum, [model, value]) => sum + costOf(model, value), 0)

/** 驗證網頁送來的模型與花費上限；不合法回 null。 */
export function parseSettingsUpdate(input: { model?: unknown; budgetUsd?: unknown }): { model?: string; budgetUsd?: number | null } | null {
  const next: { model?: string; budgetUsd?: number | null } = {}
  if (typeof input.model === 'string') {
    if (!MODEL_CHOICES.some(({ id }) => id === input.model)) return null
    next.model = input.model
  }
  if (input.budgetUsd !== undefined) {
    if (input.budgetUsd === null || input.budgetUsd === '' || input.budgetUsd === 0) next.budgetUsd = null
    else if (typeof input.budgetUsd === 'number' && Number.isFinite(input.budgetUsd) && input.budgetUsd > 0 && input.budgetUsd <= 10_000) next.budgetUsd = Math.round(input.budgetUsd * 100) / 100
    else return null
  }
  return next
}
