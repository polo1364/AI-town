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
