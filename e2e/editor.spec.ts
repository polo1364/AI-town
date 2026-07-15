import { expect, test } from '@playwright/test'
import { captureUnhandledErrors, exportProjectJson, selectAndAdd } from './helpers'

test('creates, links, previews, and exports both scenes', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await page.goto('/')

  await page.locator('.asset-button').filter({ hasText: 'grass' }).click()
  await page.getByRole('button', { name: 'brush' }).click()
  const canvas = page.locator('.konvajs-content canvas').last()
  const box = await canvas.boundingBox()
  if (!box) throw new Error('Editor canvas is not visible')
  await page.mouse.click(box.x + 80, box.y + 120)
  await selectAndAdd(page, 'house')

  await page.getByRole('button', { name: 'Indoor', exact: true }).click()
  await selectAndAdd(page, 'table')
  await selectAndAdd(page, 'portal')
  await selectAndAdd(page, 'spawn')
  await selectAndAdd(page, 'interaction')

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
  expect(json.scenes.find((scene: { id: string }) => scene.id === 'outdoor').objects.some((object: { assetId: string }) => object.assetId === 'house')).toBe(true)
  expect(json.scenes.find((scene: { id: string }) => scene.id === 'indoor').objects.some((object: { assetId: string }) => object.assetId === 'table')).toBe(true)
  const outdoor = json.scenes.find((scene: { id: string }) => scene.id === 'outdoor')
  const indoor = json.scenes.find((scene: { id: string }) => scene.id === 'indoor')
  expect(Object.keys(outdoor.tileLayers[0].tiles).length).toBeGreaterThan(0)
  expect(outdoor.portals.some((portal: { targetSceneId: string; targetSpawnId: string }) => portal.targetSceneId === 'indoor' && indoor.spawnPoints.some((spawn: { id: string }) => spawn.id === portal.targetSpawnId))).toBe(true)
  expect(indoor.portals.some((portal: { targetSceneId: string; targetSpawnId: string }) => portal.targetSceneId === 'outdoor' && outdoor.spawnPoints.some((spawn: { id: string }) => spawn.id === portal.targetSpawnId))).toBe(true)
  expect(outdoor.spawnPoints.length).toBeGreaterThan(0)
  expect(indoor.spawnPoints.length).toBeGreaterThan(0)
  expect(indoor.objects.some((object: { interaction: unknown }) => object.interaction !== null)).toBe(true)
  expect(errors).toEqual([])
})

test('keeps 100x100 terrain and 500 objects responsive', async ({ page }, testInfo) => {
  const errors = captureUnhandledErrors(page)
  const objects = Array.from({ length: 500 }, (_, index) => ({
    id: `object-${index}`, assetId: index === 0 ? 'table' : 'house', name: `Object ${index}`,
    position: { x: 4 + (index % 40) * 4, y: 8 + Math.floor(index / 40) * 4 },
    layerId: 'objects', visible: true, locked: false, collision: [], interaction: null,
  }))
  const scene = (id: string, kind: 'outdoor' | 'indoor') => {
    const portalObject = {
      id: `${id}-portal`, assetId: 'portal', name: `${id} portal`, position: { x: 4, y: 2 },
      layerId: 'objects', visible: true, locked: false, collision: [], interaction: null,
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
  await page.getByLabel('Import project').setInputFiles({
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
  expect(moved.position).toEqual({ x: 5, y: 9 })
  expect(errors).toEqual([])
})
