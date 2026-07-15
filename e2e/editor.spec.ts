import { expect, test } from '@playwright/test'
import { captureUnhandledErrors, exportProjectJson, selectAndAdd } from './helpers'

test('opens, edits, and exports the furnished pixel cafe', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.goto('/')

  await expect(page.getByText('AI 小鎮・暖陽咖啡館', { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: '綠絨雙人沙發', exact: true })).toBeVisible()
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-object-count', '24')
  await page.getByRole('button', { name: '選取物件 綠絨雙人沙發', exact: true }).click()
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-asset-source', /cafe-sofa-0/)
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-bounds', '12x8')
  await page.getByRole('button', { name: '右 90°', exact: true }).click()
  await expect(page.getByRole('button', { name: '右 90°', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-asset-source', /cafe-sofa-90/)
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-bounds', '8x12')
  await expect(page.getByRole('textbox', { name: 'X 座標', exact: true })).toBeVisible()
  await selectAndAdd(page, 'cafe-small-plant')

  const spawn = page.getByLabel('Preview spawn')
  const interaction = page.getByLabel('Preview interaction')
  await spawn.selectOption({ index: 1 })
  await interaction.selectOption({ index: 1 })
  await expect(spawn).not.toHaveValue('')
  await expect(interaction).not.toHaveValue('')
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-path-status', 'found')
  await expect.poll(async () => Number(await page.locator('.editor-canvas').getAttribute('data-path-length'))).toBeGreaterThan(0)

  const json = await exportProjectJson(page)
  expect(json.schemaVersion).toBe(1)
  expect(json.scenes).toHaveLength(2)
  const outdoor = json.scenes.find((scene: { id: string }) => scene.id === 'town-square')
  const indoor = json.scenes.find((scene: { id: string }) => scene.id === 'cafe-interior')
  const sofa = indoor.objects.find((object: { id: string }) => object.id === 'green-sofa')
  expect(sofa.rotation).toBe(90)
  expect(indoor.objects.some((object: { assetId: string }) => object.assetId === 'cafe-room-shell')).toBe(true)
  expect(indoor.objects.filter((object: { assetId: string }) => object.assetId === 'cafe-small-plant')).toHaveLength(2)
  expect(outdoor.portals.some((portal: { targetSceneId: string; targetSpawnId: string }) => portal.targetSceneId === 'cafe-interior' && indoor.spawnPoints.some((point: { id: string }) => point.id === portal.targetSpawnId))).toBe(true)
  expect(indoor.portals.some((portal: { targetSceneId: string; targetSpawnId: string }) => portal.targetSceneId === 'town-square' && outdoor.spawnPoints.some((point: { id: string }) => point.id === portal.targetSpawnId))).toBe(true)
  expect(outdoor.spawnPoints.length).toBeGreaterThan(0)
  expect(indoor.spawnPoints.length).toBeGreaterThan(0)
  expect(indoor.objects.some((object: { interaction: unknown }) => object.interaction !== null)).toBe(true)

  await page.getByRole('button', { name: '上 0°', exact: true }).click()
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-asset-source', /cafe-sofa-0/)
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-bounds', '12x8')
  json.name = `${json.name} imported`
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByLabel('匯入專案').setInputFiles({
    name: 'rotated-cafe.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)),
  })
  await expect(page.getByText(json.name, { exact: true })).toBeVisible()
  await expect(page.locator('.editor-canvas')).not.toHaveAttribute('data-selected-bounds', /.+/)
  await page.getByRole('button', { name: '咖啡館室內', exact: true }).click()
  await page.getByRole('button', { name: '選取物件 綠絨雙人沙發', exact: true }).click()
  await expect(page.getByRole('button', { name: '右 90°', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-asset-source', /cafe-sofa-90/)
  await expect(page.locator('.editor-canvas')).toHaveAttribute('data-selected-bounds', '8x12')
  expect(errors).toEqual([])
})

test('keeps primary editor controls usable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')

  await expect(page.getByRole('main', { name: '地圖畫布', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '開啟素材庫', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '素材庫', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '關閉素材庫', exact: true }).click()
  await page.getByRole('button', { name: '開啟圖層與屬性', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '圖層與屬性', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 390)
})

test('keeps 100x100 terrain and 500 objects responsive', async ({ page }, testInfo) => {
  const errors = captureUnhandledErrors(page)
  const objects = Array.from({ length: 500 }, (_, index) => ({
    id: `object-${index}`, assetId: index === 0 ? 'table' : 'house', name: `Object ${index}`,
    position: { x: 4 + (index % 40) * 4, y: 8 + Math.floor(index / 40) * 4 },
    layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0,
  }))
  const scene = (id: string, kind: 'outdoor' | 'indoor') => {
    const portalObject = {
      id: `${id}-portal`, assetId: 'portal', name: `${id} portal`, position: { x: 4, y: 2 },
      layerId: 'objects', visible: true, locked: false, collision: [], interaction: null, rotation: 0,
    }
    return ({
    id, name: kind === 'outdoor' ? 'Outdoor' : 'Indoor', kind, width: 100, height: 100,
    tileLayers: [{ id: 'terrain', name: 'Terrain', tiles: {} }],
    objects: kind === 'outdoor' ? [...objects.slice(0, -1), portalObject] : [portalObject],
    spawnPoints: [{ id: `${id}-spawn`, position: { x: 2, y: 2 } }],
    portals: [{
      id: `${id}-portal`, position: { x: 4, y: 2 },
      targetSceneId: kind === 'outdoor' ? 'indoor' : 'outdoor',
      targetSpawnId: kind === 'outdoor' ? 'indoor-spawn' : 'outdoor-spawn',
    }],
    })
  }
  const project = {
    schemaVersion: 1, projectId: 'benchmark', name: 'Benchmark', gridSize: 24,
    assetPackIds: ['grass', 'house', 'table', 'portal'], scenes: [scene('outdoor', 'outdoor'), scene('indoor', 'indoor')],
  }
  await page.goto('/')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByLabel('匯入專案').setInputFiles({
    name: 'benchmark.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  })
  await expect(page.getByText('Benchmark')).toBeVisible()

  const timings = await page.locator('.konvajs-content').evaluate(async (surface) => {
    const results: { operation: string; milliseconds: number }[] = []
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    for (let index = 0; index < 20; index += 1) {
      const operation = index < 7 ? 'drag' : index < 14 ? 'pan' : 'zoom'
      const started = performance.now()
      if (operation === 'zoom') {
        const box = surface.getBoundingClientRect()
        surface.dispatchEvent(new WheelEvent('wheel', { bubbles: true, clientX: box.left + 180, clientY: box.top + 220, deltaY: index % 2 ? -80 : 80 }))
      } else {
        const box = surface.getBoundingClientRect()
        const dragOffset = index % 2
        const delta = index % 2 === 0 ? 12 : -12
        const x = box.left + (operation === 'drag' ? (4 + dragOffset) * 12 + 5 : 220)
        const y = box.top + (operation === 'drag' ? (8 + dragOffset) * 12 + 5 : 260)
        surface.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: x, clientY: y, buttons: 1 }))
        surface.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x + delta, clientY: y + delta, buttons: 1 }))
        surface.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x + delta, clientY: y + delta }))
      }
      await frame()
      results.push({ operation, milliseconds: performance.now() - started })
    }
    return results
  })
  console.log(`benchmark timings: ${JSON.stringify(timings)}`)
  await testInfo.attach('benchmark-timings.json', {
    body: Buffer.from(JSON.stringify(timings, null, 2)), contentType: 'application/json',
  })
  expect(timings.filter(({ milliseconds }) => milliseconds > 250)).toEqual([])
  const exported = await exportProjectJson(page)
  const moved = exported.scenes[0].objects.find((object: { id: string }) => object.id === 'object-0')
  expect(moved).toBeTruthy()
  expect(Number.isInteger(moved.position.x)).toBe(true)
  expect(Number.isInteger(moved.position.y)).toBe(true)
  expect(errors).toEqual([])
})
