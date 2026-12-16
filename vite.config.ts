import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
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
  plugins: [react(), townTalk(mode), VitePWA({
    // 有新版本先問玩家（小鎮正在跑，不要自己重新整理把畫面切掉）。
    registerType: 'prompt',
    includeAssets: ['pwa/icon.svg', 'pwa/apple-touch-icon.png'],
    manifest: {
      name: '晨光小鎮',
      short_name: '晨光小鎮',
      description: '一座會自己過日子的像素小鎮：居民聊天、吵架、和好，你可以看著他們，也可以插手。',
      lang: 'zh-Hant',
      display: 'standalone',
      orientation: 'any',
      background_color: '#fbf5df',
      theme_color: '#fbf5df',
      icons: [
        { src: 'pwa/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      // 程式和全部圖片都先存起來：離線也能開、能玩（AI 要連網，沒網路時居民用內建的台詞）。
      globPatterns: ['**/*.{js,css,html,png,webp,svg,webmanifest}'],
      // /api 是即時的 AI 與存檔，不快取，也不要被當成頁面導回 index.html。
      navigateFallbackDenylist: [/\/api\//],
      cleanupOutdatedCaches: true,
    },
  })],
  // Generated source art and browser captures are evidence, not hot-reload inputs.
  // 在「AI 設定」存金鑰會寫 .env.local：伺服器已經直接換用新金鑰，不需要 Vite 為此重啟（重啟會讓頁面重新載入）。
  server: { watch: { ignored: ['**/artifacts/**', '**/.env.local', '**/.env.*.local', '**/.town-ai.local.json', '**/.town-ai.local.json.tmp'] } },
  test: {
    exclude: ['e2e/**', 'node_modules/**', '.worktrees/**'],
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
  },
}))
