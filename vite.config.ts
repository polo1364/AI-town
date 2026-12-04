import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createAiSettings, createAiSettingsMiddleware } from './server/aiSettings.ts'
import { createMindMiddleware, createMindService } from './server/townMind.ts'
import { createTalkMiddleware, createTalkService } from './server/townTalk.ts'

/** 居民對話與思考的本機轉接端點；金鑰只在伺服器這一側讀取。 */
function townTalk(mode: string): Plugin {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  // 金鑰可以放在 .env.local（不會被 commit），或用環境變數、ant auth login 的登入檔。
  const hasCredentials = Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE
    || existsSync(join(homedir(), '.config', 'anthropic')))
  // 右上角「AI 設定」：網頁貼上的金鑰存在 .env.local；模型、花費上限與用量存在 .town-ai.local.json。
  const settings = createAiSettings({
    root: process.cwd(), enabled: env.TOWN_AI !== 'off',
    envApiKey: process.env.ANTHROPIC_API_KEY || undefined, authToken: env.ANTHROPIC_AUTH_TOKEN || undefined,
    hasLogin: Boolean(env.ANTHROPIC_PROFILE || existsSync(join(homedir(), '.config', 'anthropic'))),
  })
  const credentials = {
    enabled: env.TOWN_AI !== 'off', hasCredentials, store: settings.store,
    apiKey: env.ANTHROPIC_API_KEY || undefined, authToken: env.ANTHROPIC_AUTH_TOKEN || undefined,
  }
  const talk = createTalkMiddleware(createTalkService(credentials))
  const mind = createMindMiddleware(createMindService(credentials))
  const settingsApi = createAiSettingsMiddleware(settings)
  const mount = (server: { middlewares: { use(handler: typeof talk): unknown } }) => { server.middlewares.use(settingsApi); server.middlewares.use(talk); server.middlewares.use(mind) }
  return {
    name: 'town-talk',
    configureServer(server) { mount(server); server.httpServer?.once('close', () => settings.flush()) },
    configurePreviewServer(server) { mount(server) },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), townTalk(mode)],
  // Generated source art and browser captures are evidence, not hot-reload inputs.
  server: { watch: { ignored: ['**/artifacts/**'] } },
  test: {
    exclude: ['e2e/**', 'node_modules/**'],
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
}))
