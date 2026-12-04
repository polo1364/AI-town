import { expect, test } from '@playwright/test'
import baseline from '../src/assets/__fixtures__/pre-workshop.json' with { type: 'json' }
import { captureUnhandledErrors, exportProjectJson, selectObjectViaLayers } from './helpers'

const captureDirectory = process.env.WORKSHOP_CAPTURE_DIR ?? 'artifacts/workshop/after'

for (const [name, width, height] of [
  ['desktop', 1440, 900], ['tablet', 768, 1024], ['mobile', 390, 844],
] as const) {
  test(`${name}: keeps the map in the viewport and preserves an old project`, async ({ page }, testInfo) => {
    const errors = captureUnhandledErrors(page)
    await page.setViewportSize({ width, height })
    await page.goto('/?example=cafe')
    const canvas = page.locator('.editor-canvas')
    await expect(canvas).toHaveAttribute('data-object-count', '24')
    await expect.poll(() => page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }))).toEqual({ width, height })
    const box = await canvas.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.width).toBeGreaterThan(300)
    expect(box!.height).toBeGreaterThan(380)
    expect(box!.y + box!.height).toBeLessThanOrEqual(height)
    await expect(page.getByRole('status').filter({ hasText: '等待編輯' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `${captureDirectory}/${name}.png` })
    await testInfo.attach(`${name}-workshop`, { path: `${captureDirectory}/${name}.png`, contentType: 'image/png' })

    page.once('dialog', (dialog) => dialog.accept())
    await page.getByLabel('匯入專案').setInputFiles({
      name: 'old-cafe.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(baseline.project)),
    })
    await expect(page.getByText(baseline.project.name, { exact: true })).toBeVisible()
    expect(await exportProjectJson(page)).toEqual(baseline.project)
    await page.getByRole('button', { name: '咖啡館室內', exact: true }).click()
    if (width <= 900) await page.getByRole('button', { name: '開啟圖層與屬性' }).click()
    await selectObjectViaLayers(page, '綠絨雙人沙發')
    const nameInput = page.getByRole('textbox', { name: '名稱', exact: true })
    await nameInput.fill('工坊沙發')
    await nameInput.press('Enter')
    await page.getByRole('button', { name: '右 90°', exact: true }).click()
    if (width <= 900) await page.getByRole('button', { name: '關閉圖層與屬性' }).click()
    await page.getByRole('button', { name: '復原', exact: true }).click()
    let saved = await exportProjectJson(page)
    let sofa = saved.scenes[1].objects.find((object: { id: string }) => object.id === 'green-sofa')
    expect(sofa.name).toBe('工坊沙發')
    expect(sofa.rotation).toBe(0)
    await page.getByRole('button', { name: '重做', exact: true }).click()
    saved = await exportProjectJson(page)
    sofa = saved.scenes[1].objects.find((object: { id: string }) => object.id === 'green-sofa')
    expect(sofa.rotation).toBe(90)
    await expect(page.getByRole('status').filter({ hasText: '已自動儲存' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('mobile tools trap focus and release the editor after crossing the desktop breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?example=cafe')
  const opener = page.getByRole('button', { name: '開啟工具', exact: true })
  await opener.click()
  const close = page.getByRole('button', { name: '關閉工具', exact: true })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByLabel('Preview interaction')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await opener.click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.editor-background')).not.toHaveAttribute('inert', '')
  await expect(page.getByRole('button', { name: 'brush', exact: true })).toBeVisible()
})

test('dragging a proportional sprite still commits one snapped move and undo restores its old data', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?example=cafe')
  const before = await exportProjectJson(page)
  const canvas = page.locator('.editor-canvas')
  const surface = await page.locator('.konvajs-content').boundingBox()
  expect(surface).not.toBeNull()
  const [offsetX, offsetY, scale] = (await canvas.getAttribute('data-view-transform'))!.split(',').map(Number)
  const sofa = before.scenes[1].objects.find((object: { id: string }) => object.id === 'green-sofa')
  const x = surface!.x + offsetX + (sofa.position.x * 12 + 72) * scale
  const y = surface!.y + offsetY + (sofa.position.y * 12 + 52) * scale
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 24 * scale, y, { steps: 8 })
  await page.mouse.up()
  const after = await exportProjectJson(page)
  const moved = after.scenes[1].objects.find((object: { id: string }) => object.id === 'green-sofa')
  expect(moved.position).toEqual({ x: sofa.position.x + 2, y: sofa.position.y })
  expect(moved.collision).toEqual(sofa.collision)
  await page.getByRole('button', { name: '復原', exact: true }).click()
  expect(await exportProjectJson(page)).toEqual(before)
  await expect(page.getByRole('button', { name: '復原', exact: true })).toBeDisabled()
})

test('all 32 furniture directions preserve image aspect ratio and upright height', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/?example=cafe')
  const canvas = page.locator('.editor-canvas')
  for (const [id, name, height] of [
    ['cafe-counter', 'L 型咖啡櫃台', 96], ['cafe-display-case', '今日甜點櫃', 96],
    ['cafe-machine', '咖啡機工作站', 96], ['cafe-square-table', '花瓶方桌', 96],
    ['cafe-chair', '綠絨椅 A', 84], ['cafe-sofa', '綠絨雙人沙發', 96],
    ['cafe-bookshelf', '閱讀書櫃', 156], ['cafe-cabinet', '備品收納櫃', 84],
  ] as const) {
    await selectObjectViaLayers(page, name)
    for (const [label, rotation] of [['上 0°', 0], ['右 90°', 90], ['下 180°', 180], ['左 270°', 270]] as const) {
      await page.getByRole('button', { name: label, exact: true }).click()
      await expect(canvas).toHaveAttribute('data-selected-asset-source', new RegExp(`workshop/directions/${id}-${rotation}\\.png`))
      const source = (await canvas.getAttribute('data-selected-asset-source'))!
      const natural = await page.evaluate(async (src) => {
        const image = new Image()
        image.src = src
        await image.decode()
        return { width: image.naturalWidth, height: image.naturalHeight }
      }, source)
      const [visualWidth, visualHeight] = (await canvas.getAttribute('data-selected-visual-bounds'))!.split('x').map(Number)
      expect(visualHeight).toBe(height)
      expect(visualWidth / visualHeight).toBeCloseTo(natural.width / natural.height, 5)
    }
  }
  expect(errors).toEqual([])
})
