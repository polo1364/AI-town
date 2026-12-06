/**
 * 小鎮網頁呼叫 /api/* 的唯一入口。
 * - 本機（npm run dev）與 Render 線上版：照常送到伺服器。
 * - 網頁版（GitHub Pages，打包時設 VITE_TOWN_STATIC=1）：沒有伺服器，改在瀏覽器裡用玩家自己的金鑰處理。
 */
export const STATIC_SITE = import.meta.env.VITE_TOWN_STATIC === '1'

export async function townFetch(input: string, init?: RequestInit): Promise<Response> {
  if (STATIC_SITE && input.startsWith('/api/')) {
    // 只有網頁版才載入 Anthropic SDK，本機版的程式不會變大。
    const { browserFetch } = await import('./browserAi')
    return browserFetch(input.split('?')[0], init)
  }
  return fetch(input, init)
}
