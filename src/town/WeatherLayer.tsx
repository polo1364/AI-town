import Konva from 'konva'
import { memo, useEffect, useMemo, useRef } from 'react'
import { Layer, Shape } from 'react-konva'
import type { MapObject, MapScene } from '../domain/mapProject'
import type { WeatherKind } from '../simulation/weather'
import { buildAmbientEmitters, type PixelRect } from './ambientMotion'

/** 每種天氣的目標強度；換天氣時每格慢慢靠過去，雨是一點一點下起來的。 */
const targets: Record<WeatherKind, { rain: number; storm: number; fog: number; cloud: number }> = {
  sunny: { rain: 0, storm: 0, fog: 0, cloud: 0 },
  cloudy: { rain: 0, storm: 0, fog: 0, cloud: 1 },
  drizzle: { rain: 0.45, storm: 0, fog: 0, cloud: 1 },
  storm: { rain: 1, storm: 1, fog: 0, cloud: 1 },
  fog: { rain: 0, storm: 0, fog: 1, cloud: 0.4 },
}
type Mix = { rain: number; storm: number; fog: number; cloud: number }

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** 固定的小雜湊：同一個編號永遠在同一個位置，不用存每一滴雨。 */
const scatter = (index: number, salt: number) => { const n = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453; return n - Math.floor(n) }
// 每千平方像素的雨滴密度，限制大型場景的繪製成本。
const RAIN_DENSITY = 0.38
const SPLASHES = 140
const FOG_BANKS = 10

/**
 * 天氣：畫在居民上面、不接收點擊的一層。雨絲會落下、地上濺起水花、湖面起漣漪，
 * 大雨會打閃電，霧會一團團飄過；室內則是窗外看得到雨。
 */
export const WeatherLayer = memo(function WeatherLayer({ scene, visualOf, weather, dark }: {
  scene: MapScene
  visualOf(object: MapObject): PixelRect
  weather: WeatherKind
  dark: boolean
}) {
  const layerRef = useRef<Konva.Layer>(null)
  const emitters = useMemo(() => buildAmbientEmitters(scene, visualOf), [scene, visualOf])
  const water = useMemo(() => [...emitters.water].map((key) => key.split(',').map(Number) as [number, number]), [emitters.water])
  const startedAt = useRef(performance.now())
  const target = targets[weather]
  const mix = useRef<Mix>({ ...target })
  const lastFrame = useRef(performance.now())

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    layer.batchDraw()
    if (reducedMotion()) return
    const animation = new Konva.Animation(() => {
      // 沒有天氣效果、也不在變化中就不用重畫。
      const settled = (Object.keys(target) as Array<keyof Mix>).every((key) => Math.abs(mix.current[key] - target[key]) < 0.002)
      // 沒在畫的時候時間照樣往前走：下次變天才會從這一刻開始慢慢轉變，不會因為「隔了很久」直接跳到新天氣。
      if (settled && target.rain === 0 && target.fog === 0 && target.cloud === 0) { lastFrame.current = performance.now(); return false }
      return undefined
    }, layer)
    animation.start()
    return () => { animation.stop() }
  }, [target, dark])

  return <Layer ref={layerRef} name="town-weather" listening={false}>
    <Shape listening={false} perfectDrawEnabled={false} sceneFunc={(context, shape) => {
      const ctx = (context as unknown as { _context: CanvasRenderingContext2D })._context
      const now = performance.now()
      const still = reducedMotion()
      const seconds = still ? 0 : (now - startedAt.current) / 1000
      // 大約 4 秒換到新的天氣。
      const step = still ? 1 : Math.min(1, (now - lastFrame.current) / 4000)
      lastFrame.current = now
      for (const key of Object.keys(target) as Array<keyof Mix>) mix.current[key] += (target[key] - mix.current[key]) * Math.min(1, step * 3)
      // 地圖縮得很小時雨絲也要看得到：線寬換算成螢幕上大約 1 像素多。
      const zoom = Math.max(0.2, Math.abs(shape.getAbsoluteScale().x))
      const width = scene.width * 24
      const height = scene.height * 24
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, width, height)
      ctx.clip()
      if (scene.kind === 'outdoor') drawOutdoor(ctx, mix.current, seconds, width, height, water, dark, zoom)
      else drawIndoor(ctx, mix.current, seconds, emitters.windows, dark, width, height)
      ctx.restore()
    }} />
  </Layer>
})

function drawOutdoor(ctx: CanvasRenderingContext2D, mix: Mix, seconds: number, width: number, height: number, water: Array<[number, number]>, dark: boolean, zoom: number) {
  // 陰天、下雨時整個小鎮暗一點、偏藍灰。
  const gloom = mix.cloud * 0.13 + mix.rain * 0.12 + mix.storm * 0.14
  if (gloom > 0.004) {
    const shade = ctx.createLinearGradient(0, 0, 0, height)
    shade.addColorStop(0, `rgba(42, 51, 94, ${gloom * 1.3})`)
    shade.addColorStop(1, `rgba(57, 88, 116, ${gloom * 0.8})`)
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, width, height)
  }
  if (!dark && mix.cloud < 0.99) {
    const sun = ctx.createLinearGradient(0, 0, width, height * 0.45)
    const light = (1 - mix.cloud) * (1 - mix.fog)
    for (const [stop, alpha] of [[0, 0.17], [0.21, 0], [0.26, 0.12], [0.34, 0], [0.62, 0.08], [0.82, 0]]) {
      sun.addColorStop(stop, `rgba(255, 239, 158, ${alpha * light})`)
    }
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, width, height)
  }
  if (mix.cloud > 0.01 && !dark) {
    const span = width + 900
    for (let i = 0; i < 7; i++) {
      const x = (seconds * (12 + mix.storm * 32) + scatter(i, 23) * span) % span - 450
      const y = height * (i + 0.5) / 7
      const shadow = ctx.createRadialGradient(x, y, 0, x, y, 420)
      shadow.addColorStop(0, `rgba(44, 44, 88, ${mix.cloud * 0.18})`)
      shadow.addColorStop(1, 'rgba(44, 44, 88, 0)')
      ctx.fillStyle = shadow
      ctx.fillRect(x - 420, y - 420, 840, 840)
    }
  }
  if (mix.rain > 0.01) {
    drawRipples(ctx, water, seconds, mix.rain, dark)
    drawSplashes(ctx, seconds, width, height, mix.rain, dark)
    drawRain(ctx, seconds, width, height, mix.rain, mix.storm, dark, zoom)
  }
  if (mix.storm > 0.05) drawLightning(ctx, seconds, width, height, mix.storm)
  if (mix.fog > 0.01) drawFog(ctx, seconds, width, height, mix.fog, dark)
}

/** 斜斜落下的雨絲：每一滴有自己的速度和起點，落到底再從上面出現。 */
function drawRain(ctx: CanvasRenderingContext2D, seconds: number, width: number, height: number, amount: number, storm: number, dark: boolean, zoom: number) {
  const count = Math.round(Math.min(2200, RAIN_DENSITY * width * height / 1000) * amount)
  const slant = 0.18 + storm * 0.22 + Math.sin(seconds * 0.4) * 0.05 * (1 + storm)
  const length = (14 + storm * 10) * Math.min(2, Math.max(1, 0.8 / zoom))
  ctx.lineCap = 'round'
  ctx.strokeStyle = dark ? `rgba(190, 205, 235, ${0.35 + storm * 0.15})` : `rgba(225, 235, 250, ${0.5 + storm * 0.15})`
  ctx.lineWidth = Math.min(4, Math.max(1.1, 1.3 / zoom)) * (1 + storm * 0.35)
  ctx.beginPath()
  const span = height + 120
  for (let index = 0; index < count; index += 1) {
    const speed = 520 + scatter(index, 1) * 260 + storm * 260
    const y = ((seconds * speed + scatter(index, 2) * span) % span) - 60
    const x = ((scatter(index, 3) * (width + 200) - 100 + y * slant) % (width + 200) + width + 200) % (width + 200) - 100
    ctx.moveTo(x, y)
    const size = length * (0.55 + scatter(index, 24) * 0.8)
    ctx.lineTo(x - size * slant, y - size)
  }
  ctx.stroke()
}

/** 雨打在地上濺起的小水花：一圈圈很快散開，散完換個地方。 */
function drawSplashes(ctx: CanvasRenderingContext2D, seconds: number, width: number, height: number, amount: number, dark: boolean) {
  const count = Math.round(SPLASHES * amount)
  ctx.lineWidth = 1
  for (let index = 0; index < count; index += 1) {
    const period = 0.45 + scatter(index, 4) * 0.35
    const t = seconds / period + scatter(index, 5)
    const cycle = Math.floor(t)
    const life = t - cycle
    const x = scatter(index * 31 + cycle, 6) * width
    const y = scatter(index * 17 + cycle, 7) * height
    const radius = 1.5 + life * 6
    ctx.strokeStyle = dark ? `rgba(200, 215, 240, ${0.45 * (1 - life)})` : `rgba(240, 246, 255, ${0.7 * (1 - life)})`
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * 0.4, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

/** 湖面、溪面上的漣漪。 */
function drawRipples(ctx: CanvasRenderingContext2D, water: Array<[number, number]>, seconds: number, amount: number, dark: boolean) {
  if (!water.length) return
  const count = Math.round(Math.min(220, water.length * 0.6) * amount)
  ctx.lineWidth = 0.9
  for (let index = 0; index < count; index += 1) {
    const period = 1.1 + scatter(index, 8) * 0.8
    const t = seconds / period + scatter(index, 9)
    const cycle = Math.floor(t)
    const life = t - cycle
    const [tileX, tileY] = water[Math.floor(scatter(index * 13 + cycle, 10) * water.length) % water.length]
    const x = tileX * 24 + scatter(index + cycle, 11) * 24
    const y = tileY * 24 + scatter(index + cycle, 12) * 24
    const alpha = (1 - life) * (dark ? 0.35 : 0.55)
    ctx.strokeStyle = `rgba(235, 245, 255, ${alpha})`
    for (const ring of [1, 0.55]) {
      const radius = (2 + life * 9) * ring
      ctx.beginPath()
      ctx.ellipse(x, y, radius, radius * 0.45, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}

/** 閃電：每隔一陣子天空一亮，常常連閃兩下。 */
function drawLightning(ctx: CanvasRenderingContext2D, seconds: number, width: number, height: number, storm: number) {
  const period = 7.5
  const cycle = Math.floor(seconds / period)
  const offset = scatter(cycle, 13) * (period - 1)
  const local = seconds - cycle * period - offset
  if (local < 0 || local > 0.55 || scatter(cycle, 14) > 0.75) return
  const flash = local < 0.1 ? 1 - local / 0.1 : local > 0.22 && local < 0.34 ? 0.7 * (1 - (local - 0.22) / 0.12) : 0
  if (flash <= 0) return
  ctx.fillStyle = `rgba(235, 240, 255, ${0.42 * flash * storm})`
  ctx.fillRect(0, 0, width, height)
  // 遠方的一道閃電。
  if (local < 0.1) {
    let x = width * (0.15 + scatter(cycle, 15) * 0.7)
    let y = 0
    ctx.strokeStyle = `rgba(255, 255, 240, ${0.85 * flash})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let segment = 0; segment < 7; segment += 1) {
      x += (scatter(cycle * 7 + segment, 16) - 0.5) * 70
      y += height * 0.045
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

/** 霧：幾大團白霧從西往東慢慢飄，邊飄邊變淡變濃。 */
function drawFog(ctx: CanvasRenderingContext2D, seconds: number, width: number, height: number, amount: number, dark: boolean) {
  const tint = dark ? '170, 180, 200' : '240, 242, 245'
  ctx.fillStyle = `rgba(${tint}, ${0.3 * amount})`
  ctx.fillRect(0, 0, width, height)
  const span = width + 1200
  for (let index = 0; index < FOG_BANKS; index += 1) {
    const speed = 10 + scatter(index, 17) * 14
    const x = ((seconds * speed + scatter(index, 18) * span) % span) - 600
    const y = height * (0.08 + index / FOG_BANKS * 0.9) + Math.sin(seconds * 0.07 + index) * 40
    const radius = 380 + scatter(index, 19) * 260
    const breathe = 0.75 + 0.25 * Math.sin(seconds * 0.13 + index * 1.7)
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, `rgba(${tint}, ${0.62 * amount * breathe})`)
    gradient.addColorStop(0.6, `rgba(${tint}, ${0.32 * amount * breathe})`)
    gradient.addColorStop(1, `rgba(${tint}, 0)`)
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * 0.42, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** 室內：窗外下著雨，玻璃上有雨絲流下；打雷時整個房間一亮。 */
function drawIndoor(ctx: CanvasRenderingContext2D, mix: Mix, seconds: number, windows: Array<PixelRect & { seed: number }>, dark: boolean, width: number, height: number) {
  if (mix.cloud < 0.01) return
  for (const pane of windows) {
    const left = pane.x + pane.width * 0.16
    const right = pane.x + pane.width * 0.84
    const top = pane.y + pane.height * 0.12
    const bottom = pane.y + pane.height * 0.78
    ctx.save()
    ctx.beginPath()
    ctx.rect(left, top, right - left, bottom - top)
    ctx.clip()
    ctx.fillStyle = `rgba(54, 82, 123, ${0.16 * mix.cloud + 0.25 * mix.rain})`
    ctx.fillRect(left, top, right - left, bottom - top)
    ctx.fillStyle = `rgba(220, 234, 241, ${0.55 * mix.fog})`
    ctx.fillRect(left, top, right - left, bottom - top)
    ctx.strokeStyle = dark ? 'rgba(200, 210, 235, 0.6)' : 'rgba(235, 242, 255, 0.85)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    const count = Math.round(26 * mix.rain)
    const span = bottom - top + 12
    for (let index = 0; index < count; index += 1) {
      const x = left + scatter(index + pane.seed * 100, 20) * (right - left)
      const y = top + ((seconds * (90 + scatter(index, 21) * 60) + scatter(index, 22) * span) % span) - 6
      ctx.moveTo(x, y)
      ctx.lineTo(x - 1.2, y - 6)
    }
    ctx.stroke()
    ctx.restore()
  }
  if (mix.storm > 0.05) {
    const period = 7.5
    const cycle = Math.floor(seconds / period)
    const local = seconds - cycle * period - scatter(cycle, 13) * (period - 1)
    if (local >= 0 && local < 0.1 && scatter(cycle, 14) <= 0.75) {
      ctx.fillStyle = `rgba(235, 240, 255, ${0.18 * (1 - local / 0.1) * mix.storm})`
      ctx.fillRect(0, 0, width, height)
    }
  }
}
