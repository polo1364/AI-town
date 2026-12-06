import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createAiSettings, createAiSettingsMiddleware } from './aiSettings.ts'
import { createMindMiddleware, createMindService } from './townMind.ts'
import { createTalkMiddleware, createTalkService } from './townTalk.ts'

/** 本機小鎮伺服器（npm run dev）的全部 /api 端點：AI 設定、居民對話、居民思考。 */

export type Handler = (request: IncomingMessage, response: ServerResponse, next: () => void) => unknown
type Env = Record<string, string | undefined>

export interface TownApiOptions {
  root: string
  /** 合併 .env.local 後的設定值。 */
  env: Env
  /** 系統環境變數本身（不含 .env.local），用來分辨金鑰從哪裡來。 */
  processEnv?: Env
}

export function createTownApi(options: TownApiOptions) {
  const env = options.env
  const processEnv = options.processEnv ?? env
  const enabled = env.TOWN_AI !== 'off'
  // 右上角「AI 設定」：網頁貼上的金鑰存在 .env.local；模型、花費上限與用量存在 .town-ai.local.json。
  const settings = createAiSettings({
    root: options.root, enabled,
    envApiKey: processEnv.ANTHROPIC_API_KEY || undefined,
    authToken: env.ANTHROPIC_AUTH_TOKEN || undefined,
    hasLogin: Boolean(env.ANTHROPIC_PROFILE || existsSync(join(homedir(), '.config', 'anthropic'))),
  })
  const credentials = { enabled, store: settings.store }
  const handlers: Handler[] = [
    createAiSettingsMiddleware(settings),
    createTalkMiddleware(createTalkService(credentials)),
    createMindMiddleware(createMindService(credentials)),
  ]
  return { settings, handlers, flush: () => settings.flush() }
}
