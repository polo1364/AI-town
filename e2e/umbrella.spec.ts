import { expect, test } from '@playwright/test'

test('每位居民的傘柄都落在站姿和四向步幀的手掌範圍內', async ({ page }) => {
  await page.goto('/')
  const misses = await page.evaluate(async () => {
    const load = (name: string) => import('/src/' + name + '.ts')
    const { allResidentDefinitions }: typeof import('../src/simulation/residents') = await load('simulation/residents')
    const { townSource }: typeof import('../src/assets/manifest') = await load('assets/manifest')
    const { umbrellaGrip, umbrellaHands }: typeof import('../src/town/umbrella') = await load('town/umbrella')
    const { idleFrameCrop, walkFrameCrop }: typeof import('../src/town/residentMotion') = await load('town/residentMotion')
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 144
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const failures: string[] = []
    for (const { id } of allResidentDefinitions) {
      if (!umbrellaHands[id]) failures.push(id)
      for (const atlas of ['idle', 'walk']) {
        const image = new Image()
        image.src = townSource(`${atlas}-${id}`)!
        await image.decode()
        for (const facing of ['down', 'left', 'right', 'up'] as const) {
          for (const frame of atlas === 'idle' ? [0] : [0, 1, 2, 3]) {
            const crop = atlas === 'idle' ? idleFrameCrop(facing, image.width, image.height)
              : walkFrameCrop(facing, frame, image.width, image.height)
            ctx.clearRect(0, 0, 96, 144)
            ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, 96, 144)
            const { x, y } = umbrellaGrip(id, facing, frame)
            const pixels = ctx.getImageData(48 + x - 3, 144 + y - 3, 7, 7).data
            // 中心與周圍 7×7 區域至少 36 點須在角色內，避免僅擦到指尖。
            let covered = 0
            for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 150) covered++
            if (pixels[24 * 4 + 3] < 180 || covered < 36) failures.push([id, atlas, facing, frame].join('/'))
          }
        }
      }
    }
    return failures
  })
  expect(misses).toEqual([])
})
