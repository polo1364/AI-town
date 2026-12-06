import type { MapScene } from '../domain/mapProject'
import { incidentInfo, type Incident } from '../simulation/incidents'
import type { ResidentState } from '../simulation/townSimulation'
import type { PixelRect } from './ambientMotion'

/** 室內場景屬於哪一棟房子（大樓的每一戶都算晨光大樓）。 */
const buildingOf = (sceneId: string) => sceneId.startsWith('apartment-') ? 'apartment-lobby' : sceneId

/**
 * 小鎮事件的畫面：失火的房子冒火冒黑煙，出事的地方有閃動的警示標記，
 * 警察、消防員出勤時巡邏腳踏車和消防車的警示燈會閃。
 */
export function drawIncidents(ctx: CanvasRenderingContext2D, scene: MapScene, rects: ReadonlyMap<string, PixelRect>, incidents: readonly Incident[], residents: readonly ResidentState[], seconds: number) {
  if (!incidents.length) return
  if (scene.kind === 'indoor') {
    for (const incident of incidents) if (incident.kind === 'fire' && incident.sceneId === scene.id) drawRoomFire(ctx, scene, seconds)
    return
  }
  for (const incident of incidents) {
    const house = incident.sceneId === scene.id ? null : rects.get(`house-${buildingOf(incident.sceneId)}`)
    if (house) {
      if (incident.kind === 'fire') drawHouseFire(ctx, house, seconds)
      drawBadge(ctx, house.x + house.width / 2, house.y + house.height * 0.12, incidentInfo[incident.kind].emoji, seconds)
      continue
    }
    // 在外面出的事：標在出事的人頭上；路倒樹就標在處理的人身邊。
    const who = residents.find(({ id }) => id === (incident.victimIds[0] ?? incident.responderId))
    if (who && who.sceneId === scene.id) drawBadge(ctx, who.position.x * 12 + 6, who.position.y * 12 - 34, incidentInfo[incident.kind].emoji, seconds)
  }
  const police = incidents.some(({ responderId }) => responderId === 'zheng')
  const fire = incidents.some(({ responderId }) => responderId === 'yong')
  const bike = rects.get('police-bike')
  const engine = rects.get('fire-engine')
  if (police && bike) drawBeacon(ctx, bike.x + bike.width * 0.78, bike.y + bike.height * 0.32, seconds, ['#3f7dff', '#ff4a4a'])
  if (fire && engine) {
    drawBeacon(ctx, engine.x + engine.width * 0.62, engine.y + engine.height * 0.24, seconds, ['#ff3b30', '#ffb020'])
    drawBeacon(ctx, engine.x + engine.width * 0.74, engine.y + engine.height * 0.3, seconds + 0.25, ['#ffb020', '#ff3b30'])
  }
}

/** 一閃一閃的警示標記：白底圓圈、外圈紅光一圈圈擴散。 */
function drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, emoji: string, seconds: number) {
  const pulse = (seconds * 1.4) % 1
  const bob = Math.sin(seconds * 3) * 2.5
  ctx.save()
  ctx.strokeStyle = `rgba(230, 60, 50, ${0.7 * (1 - pulse)})`
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(x, y + bob, 12 + pulse * 16, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255, 252, 244, 0.95)'
  ctx.strokeStyle = '#d6463b'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(x, y + bob, 12, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.font = '14px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(emoji, x, y + bob + 1)
  ctx.restore()
}

/** 屋頂竄出的火舌和往上飄的黑煙。 */
function drawHouseFire(ctx: CanvasRenderingContext2D, house: PixelRect, seconds: number) {
  const roofY = house.y + house.height * 0.34
  ctx.save()
  // 黑煙：一團團往上飄、越飄越大越淡。
  for (let index = 0; index < 14; index += 1) {
    const life = (seconds * 0.35 + index / 14) % 1
    const x = house.x + house.width * (0.35 + 0.3 * Math.sin(index * 2.1)) + Math.sin(seconds * 0.8 + index) * 8 + life * 18
    const y = roofY - life * house.height * 0.9
    const radius = 8 + life * 22
    ctx.fillStyle = `rgba(48, 44, 46, ${0.55 * (1 - life)})`
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  // 火舌：橘紅色的尖角不停跳動。
  for (let index = 0; index < 7; index += 1) {
    const baseX = house.x + house.width * (0.25 + index * 0.08)
    const flicker = 0.6 + 0.4 * Math.abs(Math.sin(seconds * (7 + index) + index * 1.7))
    const height = (16 + (index % 3) * 6) * flicker
    const gradient = ctx.createLinearGradient(baseX, roofY, baseX, roofY - height)
    gradient.addColorStop(0, 'rgba(255, 90, 30, 0.95)')
    gradient.addColorStop(0.6, 'rgba(255, 180, 40, 0.85)')
    gradient.addColorStop(1, 'rgba(255, 240, 150, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.moveTo(baseX - 7, roofY)
    ctx.quadraticCurveTo(baseX - 3 + Math.sin(seconds * 9 + index) * 3, roofY - height * 0.6, baseX + Math.sin(seconds * 6 + index) * 4, roofY - height)
    ctx.quadraticCurveTo(baseX + 3, roofY - height * 0.5, baseX + 7, roofY)
    ctx.fill()
  }
  // 火光映在牆上。
  const glow = ctx.createRadialGradient(house.x + house.width / 2, roofY, 0, house.x + house.width / 2, roofY, house.width * 0.7)
  glow.addColorStop(0, `rgba(255, 120, 40, ${0.28 + 0.1 * Math.sin(seconds * 11)})`)
  glow.addColorStop(1, 'rgba(255, 120, 40, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(house.x - house.width * 0.2, house.y, house.width * 1.4, house.height)
  ctx.restore()
}

/** 室內失火：整間房間被火光映得一明一暗，天花板下有煙。 */
function drawRoomFire(ctx: CanvasRenderingContext2D, scene: MapScene, seconds: number) {
  const width = scene.width * 24
  const height = scene.height * 24
  ctx.save()
  ctx.fillStyle = `rgba(255, 110, 40, ${0.12 + 0.06 * Math.sin(seconds * 13) + 0.04 * Math.sin(seconds * 7.3)})`
  ctx.fillRect(0, 0, width, height)
  for (let index = 0; index < 10; index += 1) {
    const drift = (seconds * (12 + index) + index * 61) % (width + 120) - 60
    const y = 40 + Math.sin(seconds * 0.6 + index) * 10 + (index % 3) * 14
    ctx.fillStyle = 'rgba(60, 56, 58, 0.22)'
    ctx.beginPath()
    ctx.ellipse(drift, y, 50, 18, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** 旋轉的警示燈：兩種顏色交替閃，外面一圈光暈。 */
function drawBeacon(ctx: CanvasRenderingContext2D, x: number, y: number, seconds: number, colors: [string, string]) {
  const on = Math.floor(seconds * 4) % 2
  const color = colors[on]
  ctx.save()
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 22)
  glow.addColorStop(0, color)
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.globalAlpha = 0.55 + 0.35 * Math.abs(Math.sin(seconds * 8))
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, 22, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, 3.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
