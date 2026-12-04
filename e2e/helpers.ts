import type { Page } from '@playwright/test'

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
