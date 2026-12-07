import { expect, type Page } from '@playwright/test'

export function captureUnhandledErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

/**
 * 假裝 AI 接好了：其餘沒有特別指定的 AI 請求（聊天、內心話、睡前回想、影集旁白）都給一個平淡的回覆，
 * 不會打到測試伺服器（測試時 AI 是關的，會回 503，頁面就多一則錯誤）。
 * 要先叫這個再設定測試自己的回覆：後設定的路由優先。
 */
export async function mockQuietAi(page: Page) {
  await page.route('**/api/talk/status', (route) => route.fulfill({ json: { enabled: true } }))
  await page.route('**/api/mind/status', (route) => route.fulfill({ json: { enabled: true } }))
  await page.route('**/api/talk', async (route) => {
    const { speakers } = route.request().postDataJSON() as { speakers: { id: string }[] }
    await route.fulfill({ json: { lines: [{ speakerId: speakers[0].id, text: '嗨！' }, { speakerId: speakers[1].id, text: '你好呀。' }] } })
  })
  await page.route('**/api/mind/think', (route) => route.fulfill({ json: { thought: '今天也好好過吧。', aboutId: null, say: '' } }))
  await page.route('**/api/mind/reflect', (route) => route.fulfill({ json: { reflections: ['平靜的一天。'], goals: [], mood: '平靜', share: '' } }))
  await page.route('**/api/mind/episode', (route) => route.fulfill({ json: { recap: ['平靜的一天。'], teaser: '明天又會怎樣呢？', nextTitle: '平凡的一天' } }))
  await page.route('**/api/mind/decide', (route) => route.fulfill({ json: { change: false, thought: '照原本的安排。', stop: null } }))
}

/** 打開小鎮：進遊戲時先暫停（時間不走），確認後按「▶ 繼續」讓居民開始過日子。
 * 影集模式（片頭片尾會停住時間、導播會自己切鏡頭）預設關掉，只有測影集的測試打開。 */
export async function openTown(page: Page, path = '/', { series = false } = {}) {
  await page.addInitScript((on) => localStorage.setItem('town-series:v1', on ? 'on' : 'off'), series)
  await page.goto(path)
  if (series) return
  const resume = page.getByRole('button', { name: '繼續小鎮時間', exact: true })
  await expect(resume).toBeVisible()
  const clock = await page.getByTestId('town-clock').textContent()
  // 遊戲時間 1 秒走 2 分鐘：等 1 秒鐘，時鐘沒動就是真的暫停了。
  await page.waitForTimeout(1000)
  await expect(page.getByTestId('town-clock')).toHaveText(clock ?? '')
  await resume.click()
  await expect(page.getByRole('button', { name: '暫停小鎮時間', exact: true })).toBeVisible()
}
