import { expect, test } from '@playwright/test'
import { captureUnhandledErrors, selectObjectViaLayers } from './helpers'

test.use({ viewport: { width: 390, height: 844 } })

test('uses touch-sized drawers and keeps the canvas visible', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.goto('/?example=cafe')
  await expect(page.locator('.desktop-panel').first()).toBeHidden()

  const requiredPrimaryControls = ['小鎮廣場', '咖啡館室內', '開啟工具', '開啟素材庫', '開啟圖層與屬性']
  const primaryControls = page.locator('.editor-toolbar button:visible, .scene-switcher button:visible, .mobile-panel-actions button:visible')
  for (const name of requiredPrimaryControls) await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  for (let index = 0; index < await primaryControls.count(); index += 1) {
    const control = primaryControls.nth(index)
    const label = await control.getAttribute('aria-label') ?? (await control.textContent())?.trim() ?? `primary control ${index}`
    const box = await control.boundingBox()
    expect(box?.width, `${label} width`).toBeGreaterThanOrEqual(44)
    expect(box?.height, `${label} height`).toBeGreaterThanOrEqual(44)
  }

  await page.getByRole('button', { name: '開啟工具', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '繪圖工具與路徑' })).toBeVisible()
  for (const name of ['pan', 'brush', 'rectangle', 'fill', 'erase']) {
    const button = page.getByRole('button', { name, exact: true })
    await expect(button).toBeVisible()
    const box = await button.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  }
  await page.getByRole('button', { name: 'brush', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '開啟工具', exact: true })).toBeFocused()

  await page.getByRole('button', { name: '開啟素材庫', exact: true }).click()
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

  await page.getByRole('button', { name: '開啟圖層與屬性', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await selectObjectViaLayers(page, '綠絨雙人沙發')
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
