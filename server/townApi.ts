import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createAiSettings, createAiSettingsMiddleware } from './aiSettings.ts'
import { createMindMiddleware, createMindService } from './townMind.ts'
import { createTalkMiddleware, createTalkService, sendJson } from './townTalk.ts'

/**
 * 小鎮的全部 /api 端點：AI 設定、居民對話、居民思考。
 * 本機（Vite 開發伺服器）和線上版（server/serve.ts）共用同一套。
 */

export type Handler = (request: IncomingMessage, response: ServerResponse, next: () => void) => unknown
type Env = Record<string, string | undefined>

export interface TownApiOptions {
  root: string
  /** 合併 .env.local 後的設定值。 */
  env: Env
  /** 系統環境變數本身（不含 .env.local），用來分辨金鑰從哪裡來。 */
  processEnv?: Env
  /** 放到網路上給大家玩：金鑰只認環境變數、改設定要管理密碼、每位訪客有用量上限。 */
  hosted?: boolean
  now?: () => number
}

const positive = (value: string | undefined) => {
  const number = Number(value)
  return value && Number.isFinite(number) && number > 0 ? number : undefined
}

/** 線上版：每位訪客在一段時間內最多能讓居民用幾次 AI，避免一個人用光大家的額度。 */
export function createVisitorLimiter(options: { limit: number; windowMs: number; now?: () => number }): Handler {
  const now = options.now ?? Date.now
  const visits = new Map<string, number[]>()
  let lastSweep = now()
  return (request, response, next) => {
    const url = request.url?.split('?')[0] ?? ''
    if (request.method !== 'POST' || !(url === '/api/talk' || url.startsWith('/api/mind/'))) return next()
    const time = now()
    if (time - lastSweep > options.windowMs) {
      for (const [visitor, times] of visits) if (!times.length || time - times[times.length - 1] > options.windowMs) visits.delete(visitor)
      lastSweep = time
    }
    const visitor = visitorOf(request)
    const times = (visits.get(visitor) ?? []).filter((at) => time - at < options.windowMs)
    if (times.length >= options.limit) {
      visits.set(visitor, times)
      // 和 Claude 忙線一樣回 429：網頁會改用內建台詞，過一陣子再試。
      return sendJson(response, 429, { error: 'busy' })
    }
    times.push(time)
    visits.set(visitor, times)
    return next()
  }
}

export function visitorOf(request: IncomingMessage) {
  const header = (name: string) => {
    const value = request.headers[name]
    return (Array.isArray(value) ? value[0] : value)?.split(',')[0]?.trim()
  }
  return header('cf-connecting-ip') || header('true-client-ip') || header('x-forwarded-for') || request.socket?.remoteAddress || 'unknown'
}

export function createTownApi(options: TownApiOptions) {
  const env = options.env
  const processEnv = options.processEnv ?? env
  const hosted = options.hosted ?? false
  const enabled = env.TOWN_AI !== 'off'
  const hasLogin = !hosted && Boolean(env.ANTHROPIC_PROFILE || existsSync(join(homedir(), '.config', 'anthropic')))
  // 右上角「AI 設定」：本機時網頁貼上的金鑰存在 .env.local；模型、花費上限與用量存在 .town-ai.local.json。
  const settings = createAiSettings({
    root: options.root, enabled,
    envApiKey: processEnv.ANTHROPIC_API_KEY || undefined,
    authToken: hosted ? undefined : env.ANTHROPIC_AUTH_TOKEN || undefined,
    hasLogin,
    hosted: hosted ? { adminPassword: env.TOWN_ADMIN_PASSWORD || undefined, defaultBudgetUsd: positive(env.TOWN_BUDGET_USD) ?? 5 } : undefined,
  })
  const credentials = { enabled, store: settings.store }
  // 線上版的總量上限比本機低一點：所有訪客加起來每分鐘最多幾次。
  const talk = createTalkService({ ...credentials, ...(hosted ? { requestsPerMinute: positive(env.TOWN_TALK_PER_MINUTE) ?? 10 } : {}) })
  const mind = createMindService({ ...credentials, ...(hosted ? { requestsPerMinute: positive(env.TOWN_MIND_PER_MINUTE) ?? 20 } : {}) })
  const handlers: Handler[] = [
    ...(hosted ? [createVisitorLimiter({ limit: positive(env.TOWN_VISITOR_LIMIT) ?? 40, windowMs: 10 * 60_000, now: options.now })] : []),
    createAiSettingsMiddleware(settings),
    createTalkMiddleware(talk),
    createMindMiddleware(mind),
  ]
  return { settings, handlers, flush: () => settings.flush() }
}
