import { expect, type Page } from '@playwright/test'

export function captureUnhandledErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

/** 打開小鎮：進遊戲時先暫停（時間不走），確認後按「▶ 繼續」讓居民開始過日子。 */
export async function openTown(page: Page, path = '/') {
  await page.goto(path)
  const resume = page.getByRole('button', { name: '繼續小鎮時間', exact: true })
  await expect(resume).toBeVisible()
  const clock = await page.getByTestId('town-clock').textContent()
  // 遊戲時間 1 秒走 2 分鐘：等 1 秒鐘，時鐘沒動就是真的暫停了。
  await page.waitForTimeout(1000)
  await expect(page.getByTestId('town-clock')).toHaveText(clock ?? '')
  await resume.click()
  await expect(page.getByRole('button', { name: '暫停小鎮時間', exact: true })).toBeVisible()
}
