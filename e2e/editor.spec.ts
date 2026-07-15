import { expect, test } from '@playwright/test'
import { captureUnhandledErrors, selectAndAdd } from './helpers'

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

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export' }).click()
  const download = await downloadPromise
  const path = await download.path()
  if (!path) throw new Error('Export download did not produce a file')
  const json = JSON.parse(await (await import('node:fs/promises')).readFile(path, 'utf8'))
  expect(json.schemaVersion).toBe(1)
  expect(json.scenes).toHaveLength(2)
  expect(json.scenes.find((scene: { id: string }) => scene.id === 'outdoor').objects.some((object: { assetId: string }) => object.assetId === 'house')).toBe(true)
  expect(json.scenes.find((scene: { id: string }) => scene.id === 'indoor').objects.some((object: { assetId: string }) => object.assetId === 'table')).toBe(true)
  expect(errors).toEqual([])
})

test('keeps 100x100 terrain and 500 objects responsive', async ({ page }, testInfo) => {
  const errors = captureUnhandledErrors(page)
  const objects = Array.from({ length: 500 }, (_, index) => ({
    id: `object-${index}`, assetId: index === 0 ? 'table' : 'house', name: `Object ${index}`,
    position: { x: 4 + (index % 40) * 4, y: 8 + Math.floor(index / 40) * 4 },
    layerId: 'objects', visible: true, locked: false, collision: [], interaction: null,
  }))
  const scene = (id: string, kind: 'outdoor' | 'indoor') => ({
    id, name: kind === 'outdoor' ? 'Outdoor' : 'Indoor', kind, width: 100, height: 100,
    tileLayers: [{ id: 'terrain', name: 'Terrain', tiles: {} }],
    objects: kind === 'outdoor' ? objects : [], spawnPoints: [], portals: [],
  })
  const project = {
    schemaVersion: 1, projectId: 'benchmark', name: 'Benchmark', gridSize: 24,
    assetPackIds: ['grass', 'house', 'table'], scenes: [scene('outdoor', 'outdoor'), scene('indoor', 'indoor')],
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
      const operation = index % 3 === 0 ? 'pan' : index % 3 === 1 ? 'zoom' : 'drag'
      const started = performance.now()
      if (operation === 'zoom') {
        surface.dispatchEvent(new WheelEvent('wheel', { bubbles: true, clientX: 180, clientY: 220, deltaY: index % 2 ? -80 : 80 }))
      } else {
        const x = operation === 'drag' ? 52 : 220
        const y = operation === 'drag' ? 98 : 260
        surface.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: x, clientY: y, buttons: 1 }))
        surface.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x + 12, clientY: y + 12, buttons: 1 }))
        surface.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x + 12, clientY: y + 12 }))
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
  expect(errors).toEqual([])
})
