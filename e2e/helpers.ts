import { expect, type Page } from '@playwright/test'

export function captureUnhandledErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  return errors
}

export async function selectAndAdd(page: Page, assetId: string) {
  await page.getByRole('button', { name: `選取素材 ${assetId}`, exact: true }).click()
  await page.getByRole('button', { name: '放置選取素材', exact: true }).click()
}

export async function selectObjectViaLayers(page: Page, name: string) {
  await page.getByRole('tab', { name: '圖層', exact: true }).click()
  await page.getByRole('button', { name: `選取物件 ${name}`, exact: true }).click()
  await page.getByRole('tab', { name: '物件', exact: true }).click()
}

export async function exportProjectJson(page: Page) {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '匯出 JSON', exact: true }).click()
  const path = await (await downloadPromise).path()
  if (!path) throw new Error('Export download did not produce a file')
  return JSON.parse(await (await import('node:fs/promises')).readFile(path, 'utf8'))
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
