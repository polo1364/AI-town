import { expect, test } from '@playwright/test'
import type { WeatherKind } from '../src/simulation/weather'
import { captureUnhandledErrors } from './helpers'

for (const mobile of [false, true]) {
  test(`weather changes outdoors and indoors (${mobile ? 'mobile' : 'desktop'})`, async ({ page }) => {
    const errors = captureUnhandledErrors(page)
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => localStorage.setItem('town-series:v1', 'off'))
    await page.goto('/')
    const badge = page.locator('.town-weather')
    await expect(badge).toBeVisible()
    // 減少動態時沒有逐幀重畫，換天氣仍要更新天氣圖層。
    const opacity = () => page.evaluate(() => {
      type Stage = { findOne(selector: string): { getCanvas(): { _canvas: HTMLCanvasElement } } }
      const stage = (window as Window & { Konva: { stages: Stage[] } }).Konva.stages[0]
      const canvas = stage.findOne('.town-weather').getCanvas()._canvas
      return canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3]
    })
    const change = async (kind: WeatherKind) => {
      await page.evaluate((value) => {
        const town = window as Window & {
          __townWeather(kind: WeatherKind): boolean
          __townFastForward(minutes: number): void
        }
        town.__townWeather(value)
        town.__townFastForward(2)
      }, kind)
      await expect(badge).toHaveAttribute('data-weather', kind)
      await expect.poll(() => badge.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
      if (process.env.TOWN_CAPTURE_DIR) {
        const scene = await page.locator('.town-canvas').getAttribute('data-scene-id')
        await page.screenshot({ path: `${process.env.TOWN_CAPTURE_DIR}/${mobile ? 'mobile' : 'desktop'}-${scene}-${kind}.png` })
      }
    }
    await change('sunny')
    await expect.poll(opacity).toBeLessThan(50)
    for (const kind of ['cloudy', 'drizzle', 'storm', 'fog'] as const) await change(kind)
    await expect.poll(opacity).toBeGreaterThan(70)
    if (mobile) await page.getByRole('button', { name: '房屋', exact: true }).click()
    else await page.getByRole('tab', { name: '房屋簿' }).click()
    await page.getByRole('button', { name: '進入溪畔小屋' }).click()
    await expect(page.locator('.town-canvas')).toHaveAttribute('data-scene-id', 'home-river')
    await change('storm')
    await change('sunny')
    expect(errors).toEqual([])
  })
}
