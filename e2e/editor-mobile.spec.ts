import { expect, test } from '@playwright/test'
import { captureUnhandledErrors } from './helpers'

test.use({ viewport: { width: 390, height: 844 } })

test('uses touch-sized drawers and keeps the canvas visible', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.goto('/')
  await expect(page.locator('.desktop-panel').first()).toBeHidden()

  const primaryControls = page.locator('.editor-toolbar button:visible, .mobile-panel-actions button:visible')
  for (let index = 0; index < await primaryControls.count(); index += 1) {
    const box = await primaryControls.nth(index).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }

  await page.locator('.mobile-panel-actions button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const assetDrawerControls = page.locator('.drawer button:visible')
  for (let index = 0; index < await assetDrawerControls.count(); index += 1) {
    const box = await assetDrawerControls.nth(index).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  await page.locator('.drawer .asset-button').filter({ hasText: 'house' }).click()
  await page.locator('.drawer').getByRole('button', { name: 'Add selected asset' }).click()
  await page.locator('.drawer-close').click()
  await expect(page.locator('.editor-canvas')).toBeVisible()
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-object-count', '1')
  await expect(page.locator('.konvajs-content canvas').last()).toBeVisible()

  await page.locator('.mobile-panel-actions button').nth(1).click()
  const propertyDrawerControls = page.locator('.drawer button:visible')
  for (let index = 0; index < await propertyDrawerControls.count(); index += 1) {
    const box = await propertyDrawerControls.nth(index).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  await page.locator('.drawer-close').click()
  expect(errors).toEqual([])
})
