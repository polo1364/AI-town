import { expect, test, type Page } from '@playwright/test'
import { captureUnhandledErrors, exportProjectJson, openTown } from './helpers'

type MotionSample = { x: number; y: number; frame: number; facing: string; walking: boolean; ready: boolean; idleReady: boolean; pose: string; scene: string }

async function residentMotion(page: Page, id = 'lin'): Promise<MotionSample | null> {
  return page.evaluate((residentId) => {
    type Node = { x(): number; y(): number; getAttr(key: string): unknown }
    type Stage = { findOne(selector: string): Node | undefined }
    const konva = (window as unknown as { Konva: { stages: Stage[] } }).Konva
    const node = konva.stages.flatMap((stage) => stage.findOne(`.resident-${residentId}`) ?? [])[0]
    return node ? {
      x: node.x(), y: node.y(), frame: Number(node.getAttr('motionFrame')),
      facing: String(node.getAttr('motionFacing')), walking: Boolean(node.getAttr('motionWalking')),
      ready: Boolean(node.getAttr('motionAtlasReady')), idleReady: Boolean(node.getAttr('motionIdleReady')),
      pose: String(node.getAttr('motionPose')), scene: String(node.getAttr('motionSceneId')),
    } : null
  }, id)
}

for (const [name, width, height, dpr] of [['desktop', 1440, 900, 1], ['mobile', 390, 844, 3]] as const) {
  test.describe(`${name} walking and display clarity`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr })
    test('uses detailed walk frames, smooth travel and immediate pause on a sharp canvas', async ({ page }) => {
      const errors = captureUnhandledErrors(page)
      await openTown(page)
      await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
      const residentIds = ['lin', 'yu', 'chen', 'an', 'mu', 'xia']
      for (const id of residentIds) await expect.poll(async () => {
        const motion = await residentMotion(page, id)
        return motion?.ready && motion.idleReady
      }).toBe(true)
      const buffers = await page.locator('.town-canvas canvas').evaluateAll((canvases) => canvases.map((element) => {
        const canvas = element as HTMLCanvasElement
        return { ratioX: canvas.width / canvas.clientWidth, ratioY: canvas.height / canvas.clientHeight, sampling: getComputedStyle(canvas).imageRendering }
      }))
      expect(buffers.length).toBeGreaterThan(0)
      for (const buffer of buffers) {
        expect(buffer.ratioX).toBeCloseTo(Math.max(2, dpr), 1)
        expect(buffer.ratioY).toBeCloseTo(Math.max(2, dpr), 1)
        expect(buffer.sampling).toBe('auto')
      }
      await page.getByRole('button', { name: '繼續小鎮時間', exact: true }).click()
      const samples: MotionSample[] = []
      for (let sample = 0; sample < 22; sample += 1) {
        const motions = await Promise.all(residentIds.map((id) => residentMotion(page, id)))
        samples.push(...motions.filter((motion): motion is MotionSample => motion !== null))
        await page.waitForTimeout(65)
      }
      expect(new Set(samples.filter((sample) => sample.walking).map((sample) => sample.frame)).size).toBeGreaterThanOrEqual(3)
      expect(new Set(samples.map((sample) => `${sample.x},${sample.y}`)).size).toBeGreaterThan(12)
      // The feet visit positions between simulation cells instead of jumping cell to cell.
      expect(samples.some(({ x, y }) => Math.abs((x - 6) % 12) > 0.1 || Math.abs((y - 12) % 12) > 0.1)).toBe(true)
      let walkingResidentId = ''
      await expect.poll(async () => {
        const motions = await Promise.all(residentIds.map((id) => residentMotion(page, id)))
        const activities = await Promise.all(residentIds.map((id) => page.locator(`.town-notebook [data-resident-id="${id}"]`).getAttribute('data-activity')))
        walkingResidentId = residentIds.find((_, index) => activities[index] === 'walking' && motions[index]?.pose === 'walk') ?? ''
        return walkingResidentId
      }).not.toBe('')
      await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
      await page.waitForTimeout(80)
      const paused = await Promise.all(residentIds.map(async (id) => ({
        id,
        state: await residentMotion(page, id),
        activity: await page.locator(`.town-notebook [data-resident-id="${id}"]`).getAttribute('data-activity'),
      })))
      expect(paused.find(({ id }) => id === walkingResidentId)?.state?.pose).toBe('walk')
      await page.waitForTimeout(450)
      for (const { id, state } of paused) expect(await residentMotion(page, id)).toEqual(state)
      await page.getByRole('button', { name: '繼續小鎮時間', exact: true }).click()
      const moving = paused.filter(({ activity, state }) => activity === 'walking' && state?.pose === 'walk')
      await expect.poll(async () => {
        const current = await Promise.all(moving.map(({ id }) => residentMotion(page, id)))
        return current.some((motion, index) => motion?.x !== moving[index].state?.x || motion?.y !== moving[index].state?.y)
      }).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      expect(errors).toEqual([])
    })
  })
}

test('4× travel enters a room and settles into a stable facing pose', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await openTown(page)
  await page.getByRole('button', { name: '觀看小琳', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  await page.getByRole('button', { name: '調整小鎮速度', exact: true }).click()
  const lin = page.locator('.town-notebook [data-resident-id="lin"]')
  await expect(lin).toHaveAttribute('data-activity', 'working', { timeout: 15000 })
  await expect(page.locator('.town-canvas')).toHaveAttribute('data-scene-id', 'cafe-interior')
  await expect.poll(async () => (await residentMotion(page))?.walking).toBe(false)
  const resting = await residentMotion(page)
  await page.waitForTimeout(450)
  expect(await residentMotion(page)).toEqual(resting)
  expect(resting?.scene).toBe('cafe-interior')
  expect(resting?.ready).toBe(true)
  expect(resting?.idleReady).toBe(true)
  expect(resting?.pose).toBe('idle')
  expect(errors).toEqual([])
})

test('importing a new town while paused resets the visible resident to the new spawn', async ({ page }) => {
  const errors = captureUnhandledErrors(page)
  await openTown(page)
  await expect.poll(async () => (await residentMotion(page))?.walking).toBe(true)
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  const previous = await residentMotion(page)
  await page.getByRole('button', { name: '佈置小鎮', exact: true }).click()
  const project = await exportProjectJson(page)
  project.projectId = 'walking-import-regression'
  project.name = '匯入後的小鎮'
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByLabel('匯入專案').setInputFiles({
    name: 'new-town.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
  })
  await expect(page.getByText(project.name, { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '返回小鎮生活', exact: false }).click()
  await expect(page.getByRole('heading', { name: project.name, level: 1 })).toBeVisible()
  const lin = page.locator('.town-notebook [data-resident-id="lin"]')
  await expect(lin).toHaveAttribute('data-position', '65,55')
  await expect.poll(async () => {
    const motion = await residentMotion(page)
    return motion && { x: motion.x, y: motion.y, pose: motion.pose }
  }).toEqual({ x: 786, y: 672, pose: 'idle' })
  expect(previous?.y).not.toBe(672)
  const reset = await residentMotion(page)
  await page.waitForTimeout(300)
  expect(await residentMotion(page)).toEqual(reset)
  await page.getByRole('button', { name: '佈置小鎮', exact: true }).click()
  await page.getByRole('button', { name: '返回小鎮生活', exact: false }).click()
  await expect.poll(() => residentMotion(page)).toEqual(reset)
  expect(errors).toEqual([])
})

test('moving to a denser display updates town and editor backing canvases', async ({ page, context }) => {
  const errors = captureUnhandledErrors(page)
  await openTown(page)
  await page.getByRole('button', { name: '暫停小鎮時間', exact: true }).click()
  const canvasRatios = (selector: string) => page.locator(selector).evaluateAll(elements => elements.map(element => {
    const canvas = element as HTMLCanvasElement
    return Math.round(canvas.width / canvas.clientWidth * 10) / 10
  }))
  await expect.poll(() => canvasRatios('.town-canvas canvas')).toEqual([2, 2, 2, 2, 2])
  const session = await context.newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', { width: 1439, height: 900, deviceScaleFactor: 3, mobile: false })
  await expect.poll(() => canvasRatios('.town-canvas canvas')).toEqual([3, 3, 3, 3, 3])
  await page.getByRole('button', { name: '佈置小鎮', exact: true }).click()
  await expect(page.locator('.editor-canvas canvas').first()).toBeVisible()
  const editorRatios = await canvasRatios('.editor-canvas canvas')
  expect(editorRatios.length).toBeGreaterThan(0)
  expect(editorRatios.every(ratio => ratio === 3)).toBe(true)
  await session.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await expect.poll(() => canvasRatios('.editor-canvas canvas')).toEqual(editorRatios.map(() => 2))
  expect(errors).toEqual([])
})
