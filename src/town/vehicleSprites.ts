import { getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import type { RideKind } from '../simulation/vehicles'

/** 每種交通工具用哪張圖。 */
export const RIDE_SPRITES: Readonly<Record<RideKind, string>> = {
  bike: 'town-rental-bike',
  'police-car': 'town-police-car',
  'fire-engine': 'town-fire-engine',
}

/** 畫在小鎮上的大小（像素）。 */
export const rideSize = (kind: RideKind) => {
  const { width, height } = objectVisualBounds(getAsset(RIDE_SPRITES[kind]), 0)
  return { width: width * 12, height: height * 12 }
}

/** 警示燈在圖上的位置（車頭朝右的圖，0～1 的比例）和兩種輪流閃的顏色。 */
const BEACONS: Readonly<Record<'police-car' | 'fire-engine', ReadonlyArray<{ x: number; y: number; colors: [string, string]; delay: number }>>> = {
  'police-car': [
    { x: 0.4, y: 0.18, colors: ['#3f7dff', '#9fc0ff'], delay: 0 },
    { x: 0.55, y: 0.11, colors: ['#ff4a4a', '#ffb0a8'], delay: 0.5 },
  ],
  'fire-engine': [
    { x: 0.62, y: 0.24, colors: ['#ff3b30', '#ffb020'], delay: 0 },
    { x: 0.74, y: 0.3, colors: ['#ffb020', '#ff3b30'], delay: 0.25 },
  ],
}

/** 一閃一閃的警示燈（x 是車子正中間、top 是車頂的 y）。 */
export function drawVehicleBeacons(ctx: CanvasRenderingContext2D, kind: RideKind, side: 'left' | 'right', x: number, top: number, size: { width: number; height: number }, seconds: number) {
  if (kind === 'bike') return
  ctx.save()
  for (const beacon of BEACONS[kind]) {
    const fraction = side === 'left' ? 1 - beacon.x : beacon.x
    const cx = x - size.width / 2 + size.width * fraction
    const cy = top + size.height * beacon.y
    const on = Math.floor((seconds + beacon.delay) * 4) % 2 === 0
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, on ? 11 : 6)
    glow.addColorStop(0, on ? beacon.colors[0] : beacon.colors[1])
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.globalAlpha = on ? 0.85 : 0.35
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(cx, cy, on ? 11 : 6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
