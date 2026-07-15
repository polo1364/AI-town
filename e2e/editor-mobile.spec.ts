import { expect, test } from '@playwright/test'
import { captureUnhandledErrors } from './helpers'

test.use({ viewport: { width: 390, height: 844 } })

test('uses touch-sized drawers and keeps the canvas visible', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.goto('/')
  await expect(page.locator('.desktop-panel').first()).toBeHidden()

  const requiredPrimaryControls = ['小鎮廣場', '咖啡館室內', 'brush', 'rectangle', 'fill', 'erase']
  const primaryControls = page.locator('.editor-toolbar button:visible, .canvas-tools button:visible')
  for (const name of requiredPrimaryControls) await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  for (let index = 0; index < await primaryControls.count(); index += 1) {
    const control = primaryControls.nth(index)
    const label = await control.getAttribute('aria-label') ?? (await control.textContent())?.trim() ?? `primary control ${index}`
    const box = await control.boundingBox()
    expect(box?.width, `${label} width`).toBeGreaterThanOrEqual(44)
    expect(box?.height, `${label} height`).toBeGreaterThanOrEqual(44)
  }

  await page.locator('.mobile-panel-actions button').first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const assetDrawerControls = page.locator('.drawer button:visible')
  for (let index = 0; index < await assetDrawerControls.count(); index += 1) {
    const box = await assetDrawerControls.nth(index).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  await page.locator('.drawer-close').click()
  await expect(page.locator('.editor-canvas')).toBeVisible()
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-object-count', /[1-9]\d*/)
  await expect(page.locator('.konvajs-content canvas').last()).toBeVisible()

  await page.locator('.mobile-panel-actions button').nth(1).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: '選取物件 綠絨雙人沙發', exact: true }).click()
  const directionButtons = page.getByRole('group', { name: '方向' }).getByRole('button')
  await expect(directionButtons).toHaveCount(4)
  for (let index = 0; index < await directionButtons.count(); index += 1) {
    await expect(directionButtons.nth(index)).toBeVisible()
    const box = await directionButtons.nth(index).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  const propertyDrawerControls = page.locator('.drawer button:visible')
  expect(await propertyDrawerControls.count()).toBeGreaterThan(0)
  for (let index = 0; index < await propertyDrawerControls.count(); index += 1) {
    const box = await propertyDrawerControls.nth(index).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  await page.locator('.drawer-close').click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  expect(errors).toEqual([])
})
