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
  await page.locator('.asset-button').filter({ hasText: assetId }).first().click()
  await page.getByRole('button', { name: 'Add selected asset' }).first().click()
}

export async function exportProjectJson(page: Page) {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export' }).click()
  const path = await (await downloadPromise).path()
  if (!path) throw new Error('Export download did not produce a file')
  return JSON.parse(await (await import('node:fs/promises')).readFile(path, 'utf8'))
}
