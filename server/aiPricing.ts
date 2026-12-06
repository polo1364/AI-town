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

/** 兩家 AI：每位居民由其中一家負責思考和說話。 */
export type AiProvider = 'claude' | 'deepseek'
export const AI_PROVIDERS: readonly AiProvider[] = ['claude', 'deepseek']
export const AI_NAMES: Record<AiProvider, string> = { claude: 'Claude', deepseek: 'DeepSeek' }
export const isAiProvider = (value: unknown): value is AiProvider => value === 'claude' || value === 'deepseek'

/**
 * DeepSeek 的模型與定價（官方 api-docs.deepseek.com/quick_start/pricing，2026-12）。
 * 尖峰時段的價格是離峰的兩倍；這裡一律用尖峰價估算，寧可估高一點。
 */
export const DEEPSEEK_MODELS: readonly ModelChoice[] = [
  { id: 'deepseek-flash', name: 'DeepSeek Flash', note: '便宜又快（預設）', input: 0.3, output: 1.2 },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', note: '更聰明，價格較高', input: 1.32, output: 3.96 },
]
export const DEFAULT_DEEPSEEK_MODEL = DEEPSEEK_MODELS[0].id
export const DEEPSEEK_KEY_PATTERN = /^sk-[A-Za-z0-9]{20,}$/

/** DeepSeek 這一家的金鑰與模型（花費和上限跟 Claude 合在一起算）。 */
export interface DeepSeekSettings {
  apiKey?: string
  keySource: KeySource
  model: string
  /** 金鑰換了就加一，呼叫器據此重新檢查。 */
  version: number
}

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
  /** DeepSeek 的金鑰與模型（沒設定時 keySource 是 none）。 */
  deepseek: DeepSeekSettings
  hasCredentials(): boolean
  spentUsd(): number
  overBudget(): boolean
  record(model: string, usage: { input: number; output: number }): void
}

export const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{20,}$/

export const priceOf = (model: string) => MODEL_CHOICES.find(({ id }) => id === model) ?? DEEPSEEK_MODELS.find(({ id }) => id === model) ?? MODEL_CHOICES[0]
export const costOf = (model: string, usage: { input: number; output: number }) => {
  const price = priceOf(model)
  return (usage.input * price.input + usage.output * price.output) / 1_000_000
}

export function maskKey(key: string | undefined) {
  if (!key) return ''
  return `${key.slice(0, 10)}…${key.slice(-4)}`
}

export const spentOf = (usage: Record<string, ModelUsage>) => Object.entries(usage).reduce((sum, [model, value]) => sum + costOf(model, value), 0)

/** 這個模型是哪一家的。 */
export const providerOfModel = (model: string): AiProvider => DEEPSEEK_MODELS.some(({ id }) => id === model) ? 'deepseek' : 'claude'

/** 設定面板的花費明細：每個模型一列，標出是哪一家。 */
export const usageRows = (usage: Record<string, ModelUsage>) => Object.entries(usage)
  .map(([model, value]) => ({ model, name: priceOf(model).name, provider: providerOfModel(model), ...value, usd: costOf(model, value) }))

/** 驗證網頁送來的模型與花費上限；不合法回 null。 */
export function parseSettingsUpdate(input: { model?: unknown; deepseekModel?: unknown; budgetUsd?: unknown }): { model?: string; deepseekModel?: string; budgetUsd?: number | null } | null {
  const next: { model?: string; deepseekModel?: string; budgetUsd?: number | null } = {}
  if (typeof input.model === 'string') {
    if (!MODEL_CHOICES.some(({ id }) => id === input.model)) return null
    next.model = input.model
  }
  if (typeof input.deepseekModel === 'string') {
    if (!DEEPSEEK_MODELS.some(({ id }) => id === input.deepseekModel)) return null
    next.deepseekModel = input.deepseekModel
  }
  if (input.budgetUsd !== undefined) {
    if (input.budgetUsd === null || input.budgetUsd === '' || input.budgetUsd === 0) next.budgetUsd = null
    else if (typeof input.budgetUsd === 'number' && Number.isFinite(input.budgetUsd) && input.budgetUsd > 0 && input.budgetUsd <= 10_000) next.budgetUsd = Math.round(input.budgetUsd * 100) / 100
    else return null
  }
  return next
}

/** 設定面板上 DeepSeek 那一塊。 */
export function deepseekSnapshot(settings: DeepSeekSettings) {
  return {
    configured: settings.keySource !== 'none',
    keySource: settings.keySource,
    keyPreview: settings.keySource === 'none' ? '' : maskKey(settings.apiKey),
    model: settings.model,
    models: DEEPSEEK_MODELS,
  }
}
