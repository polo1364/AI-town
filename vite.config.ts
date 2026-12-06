import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createTownApi } from './server/townApi.ts'

/** 居民對話與思考的本機轉接端點；金鑰只在伺服器這一側讀取。GitHub Pages 網頁版改在瀏覽器裡處理（src/town/browserAi.ts）。 */
function townTalk(mode: string): Plugin {
  // 金鑰可以放在 .env.local（不會被 commit），或用環境變數、ant auth login 的登入檔。
  // 等伺服器真的啟動才建立：建立時會讀寫本機金鑰檔，跑測試或打包時不該有這個副作用。
  type TownApi = ReturnType<typeof createTownApi>
  let api: TownApi | null = null
  const mount = (server: { middlewares: { use(handler: TownApi['handlers'][number]): unknown }; httpServer?: { once(event: 'close', listener: () => void): unknown } | null }) => {
    api ??= createTownApi({ root: process.cwd(), env: { ...loadEnv(mode, process.cwd(), ''), ...process.env }, processEnv: process.env })
    const current = api
    for (const handler of current.handlers) server.middlewares.use(handler)
    server.httpServer?.once('close', () => current.flush())
  }
  return {
    name: 'town-talk',
    configureServer(server) { mount(server) },
    configurePreviewServer(server) { mount(server) },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // GitHub Pages 的網址在 /AI-town/ 底下；本機與 Render 都是根目錄。
  base: process.env.TOWN_BASE || '/',
  plugins: [react(), townTalk(mode)],
  // Generated source art and browser captures are evidence, not hot-reload inputs.
  // 在「AI 設定」存金鑰會寫 .env.local：伺服器已經直接換用新金鑰，不需要 Vite 為此重啟（重啟會讓頁面重新載入）。
  server: { watch: { ignored: ['**/artifacts/**', '**/.env.local', '**/.env.*.local', '**/.town-ai.local.json', '**/.town-ai.local.json.tmp'] } },
  test: {
    exclude: ['e2e/**', 'node_modules/**'],
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
}))
