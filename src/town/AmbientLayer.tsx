import Konva from 'konva'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Layer, Shape } from 'react-konva'
import type { MapObject, MapScene } from '../domain/mapProject'
import type { BoardPost, ResidentState } from '../simulation/townSimulation'
import {
  BOARD_SLOTS, bobberPosition, buildAmbientEmitters, fountainDrop, isFishingAction, isSteamingAction, noteFlutter, occupiedScenes,
  smokePuff, windGust, windSway, type AmbientEmitters, type PixelRect,
} from './ambientMotion'
import { townTimePhase } from './timeOfDay'
import { drawIncidents } from './incidentEffects'
import type { Incident } from '../simulation/incidents'
import { actionPoseFor, poseAtlasOf, poseSpotKey, poseSpotsOf, type PoseSpot } from './actionPoses'

export type AmbientSnapshot = { sunny?: boolean; residents: readonly ResidentState[]; timeMinutes: number; running: boolean; board: readonly BoardPost[]; incidents?: readonly Incident[] }

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * 一層不接收點擊的環境動畫，每格畫面依真實時間重畫：
 * 先畫會被風吹的樹和花（children，各自快取成顯示大小的小圖，重畫很便宜），
 * 再畫一個 Shape 的粒子（噴泉、炊煙、波光…），最上面是 overlay（建築名牌）。
 * 固定物件層（大張建築圖縮小很耗時）完全不需要重畫。
 */
export function AmbientLayer({ scene, visualOf, snapshot, children, overlay }: {
  scene: MapScene
  visualOf(object: MapObject): PixelRect
  snapshot: { current: AmbientSnapshot }
  children?: ReactNode
  overlay?: ReactNode
}) {
  const layerRef = useRef<Konva.Layer>(null)
  const emitters = useMemo(() => buildAmbientEmitters(scene, visualOf), [scene, visualOf])
  // 事件畫面要知道每棟房子、消防車、巡邏腳踏車畫在哪裡。
  const rects = useMemo(() => new Map(scene.objects.map((object) => [object.id, visualOf(object)])), [scene, visualOf])
  // 坐著釣魚的人：釣線從竿尖拉出去。
  const spots = useMemo(() => poseSpotsOf(scene.objects, visualOf), [scene, visualOf])
  const startedAt = useRef(performance.now())

  useEffect(() => {
    const layer = layerRef.current
    if (!layer || reducedMotion()) return
    const animation = new Konva.Animation(() => {
      const seconds = (performance.now() - startedAt.current) / 1000
      const ratio = Math.min(4, Math.abs(layer.getAbsoluteScale().x) * (window.devicePixelRatio || 1))
      for (const node of layer.find('.ambient-sway')) {
        // 大張原圖每格縮小太慢：快取成目前縮放下的大小，縮放變了才重做。
        const cachedRatio = node.getAttr('cachedRatio') as number | undefined
        if ((node as Konva.Image).image() && (!cachedRatio || Math.abs(cachedRatio / ratio - 1) > 0.15)) {
          node.cache({ pixelRatio: ratio })
          node.setAttr('cachedRatio', ratio)
        }
        node.skewX(windSway(node.getAttr('swayX') as number, seconds, node.getAttr('swayAmplitude') as number))
      }
    }, layer)
    animation.start()
    return () => { animation.stop() }
  }, [])

  return <Layer ref={layerRef} name="town-ambient" listening={false} imageSmoothingEnabled>
    {children}
    <Shape listening={false} perfectDrawEnabled={false} sceneFunc={(context) => {
      const ctx = (context as unknown as { _context: CanvasRenderingContext2D })._context
      const seconds = reducedMotion() ? 0 : (performance.now() - startedAt.current) / 1000
      drawAmbient(ctx, scene, emitters, spots, snapshot.current, seconds)
      const screen = rects.get('arts-screen')
      if (screen) drawProjection(ctx, screen, reducedMotion() ? 0 : snapshot.current.timeMinutes)
      if (snapshot.current.incidents?.length) drawIncidents(ctx, scene, rects, snapshot.current.incidents, snapshot.current.residents, seconds)
    }} />
    {overlay}
  </Layer>
}

/** 露天銀幕上的小船短片跟著小鎮時鐘播放，暫停時定格。 */
function drawProjection(ctx: CanvasRenderingContext2D, screen: PixelRect, minutes: number) {
  ctx.save()
  ctx.translate(screen.x + screen.width * 0.15, screen.y + screen.height * 0.19)
  ctx.scale(screen.width * 0.007, screen.height * 0.0095)
  ctx.beginPath()
  ctx.roundRect(0, 0, 100, 54, 3)
  ctx.clip()
  const sky = ctx.createLinearGradient(0, 0, 0, 42)
  sky.addColorStop(0, '#383e83')
  sky.addColorStop(1, '#ffab78')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 100, 54)
  ctx.fillStyle = '#fff6ce'
  ctx.beginPath()
  ctx.arc(74, 17, 10, 0, 2 * Math.PI)
  ctx.fill()
  ctx.fillStyle = '#326389'
  ctx.fillRect(0, 35, 100, 19)
  ctx.fillStyle = '#fbc187'
  for (let i = 0; i < 4; i++) ctx.fillRect(64 + 5 * Math.sin(minutes + i), 36 + i * 5, 17, 2)
  ctx.translate((minutes * 3) % 132 - 16, 40 + 1.6 * Math.sin(minutes))
  ctx.fillStyle = '#472848'
  ctx.beginPath()
  ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.lineTo(9, 6); ctx.lineTo(-9, 6)
  ctx.fill()
  ctx.fillStyle = '#fff7dc'
  ctx.beginPath()
  ctx.moveTo(-2, -26); ctx.lineTo(12, -2); ctx.lineTo(-2, -2)
  ctx.fill()
  ctx.restore()
}

function drawAmbient(ctx: CanvasRenderingContext2D, scene: MapScene, emitters: AmbientEmitters, spots: ReadonlyMap<string, PoseSpot>, snapshot: AmbientSnapshot, seconds: number) {
  const phase = townTimePhase(snapshot.timeMinutes)
  const dark = phase === 'night'
  const outdoor = scene.kind === 'outdoor'
  ctx.save()
  if (outdoor && !dark) drawCloudShadows(ctx, emitters, seconds)
  drawWaterGlints(ctx, emitters, seconds, dark)
  if (!outdoor && !dark && snapshot.sunny !== false) for (const window of emitters.windows) drawSunbeam(ctx, window, seconds, phase === 'day' ? 1 : 0.55)
  for (const fountain of emitters.fountains) drawFountain(ctx, fountain, seconds, dark)
  for (const board of emitters.boards) drawBoardNotes(ctx, board, snapshot.board, snapshot.timeMinutes, seconds, dark)
  const occupied = occupiedScenes(snapshot.residents)
  for (const chimney of emitters.chimneys) if (occupied.has(chimney.sceneId)) drawSmoke(ctx, chimney, seconds)
  const here = snapshot.residents.filter(({ sceneId }) => sceneId === scene.id)
  if (here.length) for (const steamer of emitters.steamers) drawSteam(ctx, steamer.x, steamer.y, seconds, 1)
  for (const resident of here) {
    // 居民停下來做事（不是在走路）才有手上的熱氣或釣竿。
    if (resident.path.length) continue
    const x = resident.position.x * 12 + 6
    const y = resident.position.y * 12 + 12
    const height = outdoor ? 36 : 72
    if (isSteamingAction(resident.currentAction)) {
      const side = resident.facing === 'left' ? -1 : resident.facing === 'right' ? 1 : 0.4
      drawSteam(ctx, x + side * height * 0.22, y - height * 0.5, seconds + resident.id.length, outdoor ? 0.5 : 0.8)
    }
    if (isFishingAction(resident.currentAction)) {
      const bobber = bobberPosition(resident, emitters.water)
      const pose = poseAtlasOf(resident.id) ? actionPoseFor(resident, spots.get(poseSpotKey(resident.position))) : null
      // 動態釣竿、釣線和浮標由居民圖層一起繪製。
      if (bobber && pose?.kind !== 'fish') drawBobber(ctx, x, y - height * 0.55, bobber, seconds)
    }
  }
  if (dark) for (const lamp of emitters.lamps) drawLampGlow(ctx, lamp, seconds)
  if (outdoor && !dark) for (const flower of emitters.flowers) drawButterfly(ctx, flower.x, flower.y, flower.seed, seconds)
  if (outdoor) for (const tree of emitters.trees) drawLeaf(ctx, tree, seconds, dark)
  if (outdoor && (dark || phase === 'dusk')) drawFireflies(ctx, emitters, seconds, dark ? 1 : 0.4)
  ctx.restore()
}

const NOTE_PAPERS = [
  { day: '#fbf6e8', dark: '#cfc6b2', ink: 'rgba(90, 80, 70, 0.55)', pin: '#c8483c' },
  { day: '#fbefb7', dark: '#c9bd8f', ink: 'rgba(150, 70, 50, 0.6)', pin: '#3f7fb0' },
  { day: '#f6e1dc', dark: '#c4b0aa', ink: 'rgba(110, 70, 80, 0.55)', pin: '#4f8f5a' },
]

/** 鎮長貼在布告欄上的紙條：釘子固定在上緣，下緣被風吹得輕輕翹動；剛貼的會微微發亮。 */
function drawBoardNotes(ctx: CanvasRenderingContext2D, panel: PixelRect, posts: readonly BoardPost[], timeMinutes: number, seconds: number, dark: boolean) {
  const width = panel.width * 0.22
  const height = panel.height * 0.4
  posts.slice(-BOARD_SLOTS.length).forEach((post, index) => {
    const slot = BOARD_SLOTS[(post.id - 1) % BOARD_SLOTS.length]
    const seed = ((post.id * 0.618) % 1)
    const pinX = panel.x + panel.width * slot.x + width / 2
    const pinY = panel.y + panel.height * slot.y + 1
    const flutter = noteFlutter(seconds, seed)
    ctx.save()
    ctx.translate(pinX, pinY)
    ctx.rotate(slot.tilt + flutter)
    const fresh = timeMinutes - post.postedAt < 30
    if (fresh) {
      ctx.shadowColor = 'rgba(255, 236, 170, 0.9)'
      ctx.shadowBlur = 4 + 2 * Math.sin(seconds * 4 + index)
    }
    // 紙的陰影、紙面（下緣會隨風翹起，所以畫成梯形）
    const lift = flutter * height * 0.9
    ctx.fillStyle = 'rgba(70, 44, 20, 0.22)'
    ctx.beginPath()
    ctx.moveTo(-width / 2 + 0.8, 0.8); ctx.lineTo(width / 2 + 0.8, 0.8); ctx.lineTo(width / 2 + 0.8 + lift, height + 0.8); ctx.lineTo(-width / 2 + 0.8 + lift * 0.6, height + 0.8)
    ctx.fill()
    ctx.shadowBlur = 0
    const paper = NOTE_PAPERS[post.id % NOTE_PAPERS.length]
    ctx.fillStyle = dark ? paper.dark : paper.day
    ctx.beginPath()
    ctx.moveTo(-width / 2, 0); ctx.lineTo(width / 2, 0); ctx.lineTo(width / 2 + lift, height); ctx.lineTo(-width / 2 + lift * 0.6, height)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(120, 92, 60, 0.35)'
    ctx.lineWidth = 0.3
    ctx.stroke()
    // 字跡
    ctx.strokeStyle = paper.ink
    ctx.lineWidth = 0.45
    for (let line = 0; line < 3; line += 1) {
      const t = (line + 1.4) / 4.4
      const left = -width / 2 + 1.2 + lift * 0.6 * t
      const right = width / 2 - 1.2 - (line === 2 ? width * 0.3 : 0) + lift * t
      ctx.beginPath(); ctx.moveTo(left, height * t); ctx.lineTo(right, height * t); ctx.stroke()
    }
    // 圖釘
    ctx.fillStyle = paper.pin
    ctx.beginPath(); ctx.arc(0, 0.6, 0.9, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
    ctx.beginPath(); ctx.arc(-0.3, 0.3, 0.3, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  })
}

function drawCloudShadows(ctx: CanvasRenderingContext2D, emitters: AmbientEmitters, seconds: number) {
  const span = emitters.width + 900
  for (let index = 0; index < 3; index += 1) {
    const x = ((seconds * (7 + index * 2) + index * span / 3) % span) - 450
    const y = emitters.height * (0.2 + index * 0.3) + Math.sin(seconds * 0.05 + index) * 30
    const radius = 220 + index * 40
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, 'rgba(46, 70, 40, 0.085)')
    gradient.addColorStop(1, 'rgba(46, 70, 40, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.ellipse(x, y, radius, radius * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawWaterGlints(ctx: CanvasRenderingContext2D, emitters: AmbientEmitters, seconds: number, dark: boolean) {
  ctx.lineCap = 'round'
  for (const glint of emitters.glints) {
    const twinkle = Math.sin(seconds * (1.6 + glint.seed) + glint.seed * 40)
    if (twinkle < 0.2) continue
    // 波光順著溪水往下游（南）漂。
    const y = glint.y + ((seconds * 9 + glint.seed * 24) % 24) - 12
    const width = 3 + twinkle * 5
    ctx.strokeStyle = dark ? `rgba(220, 230, 255, ${0.35 * twinkle})` : `rgba(255, 255, 245, ${0.75 * twinkle})`
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(glint.x - width / 2, y)
    ctx.lineTo(glint.x + width / 2, y)
    ctx.stroke()
  }
}

function drawSunbeam(ctx: CanvasRenderingContext2D, window: AmbientEmitters['windows'][number], seconds: number, strength: number) {
  // 左上來的陽光從窗戶斜斜照到地板，光裡有灰塵慢慢飄。
  const left = window.x + window.width * 0.18
  const right = window.x + window.width * 0.82
  const top = window.y + window.height * 0.82
  const reach = window.height * 2.6
  const shift = reach * 0.45
  const breathe = 0.85 + Math.sin(seconds * 0.4 + window.seed * 20) * 0.15
  const gradient = ctx.createLinearGradient(left, top, left + shift, top + reach)
  gradient.addColorStop(0, `rgba(255, 236, 180, ${0.2 * strength * breathe})`)
  gradient.addColorStop(1, 'rgba(255, 236, 180, 0)')
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(right, top)
  ctx.lineTo(right + shift, top + reach)
  ctx.lineTo(left + shift, top + reach)
  ctx.closePath()
  ctx.fill()
  for (let mote = 0; mote < 7; mote += 1) {
    const t = seconds * 0.12 + mote / 7 + window.seed
    const along = (t % 1)
    const across = (Math.sin(mote * 12.9 + window.seed * 40) + 1) / 2
    const x = left + (right - left) * across + shift * along + Math.sin(seconds * 0.8 + mote) * 3
    const y = top + reach * along * 0.8
    const alpha = 0.7 * strength * Math.sin(along * Math.PI) * (0.5 + 0.5 * Math.sin(seconds * 2 + mote * 3))
    ctx.fillStyle = `rgba(255, 250, 225, ${alpha})`
    ctx.beginPath()
    ctx.arc(x, y, 1.1, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawFountain(ctx: CanvasRenderingContext2D, rect: PixelRect, seconds: number, dark: boolean) {
  const color = dark ? '200, 220, 245' : '235, 248, 255'
  const count = 18
  for (let index = 0; index < count; index += 1) {
    const drop = fountainDrop(index, count, seconds)
    ctx.fillStyle = `rgba(${color}, ${drop.alpha})`
    ctx.beginPath()
    ctx.ellipse(rect.x + drop.x * rect.width, rect.y + drop.y * rect.height, 1.1, 1.6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // 底池的漣漪：一圈圈往外擴散變淡。
  const centerX = rect.x + rect.width * 0.505
  const centerY = rect.y + rect.height * 0.77
  ctx.lineWidth = 1
  for (let ring = 0; ring < 3; ring += 1) {
    const phase = (seconds * 0.5 + ring / 3) % 1
    ctx.strokeStyle = `rgba(${color}, ${0.55 * (1 - phase)})`
    ctx.beginPath()
    ctx.ellipse(centerX, centerY, rect.width * (0.08 + phase * 0.26), rect.height * (0.025 + phase * 0.075), 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function drawSmoke(ctx: CanvasRenderingContext2D, chimney: AmbientEmitters['chimneys'][number], seconds: number) {
  const count = 7
  for (let index = 0; index < count; index += 1) {
    const puff = smokePuff(index, count, seconds, chimney.x * 0.001)
    if (puff.alpha <= 0.01) continue
    ctx.fillStyle = `rgba(244, 240, 232, ${puff.alpha})`
    ctx.beginPath()
    ctx.arc(chimney.x + puff.dx * chimney.scale, chimney.y + puff.dy * chimney.scale, puff.radius * chimney.scale, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawSteam(ctx: CanvasRenderingContext2D, x: number, y: number, seconds: number, scale: number) {
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.6 * scale
  for (let wisp = 0; wisp < 2; wisp += 1) {
    const phase = (seconds * 0.6 + wisp * 0.5) % 1
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.6 * Math.sin(phase * Math.PI)})`
    ctx.beginPath()
    const baseX = x + (wisp - 0.5) * 4 * scale
    const baseY = y - phase * 14 * scale
    ctx.moveTo(baseX, baseY)
    ctx.bezierCurveTo(baseX + 3 * scale, baseY - 3 * scale, baseX - 3 * scale, baseY - 6 * scale, baseX + Math.sin(seconds * 2 + wisp) * 2 * scale, baseY - 9 * scale)
    ctx.stroke()
  }
}

/** sag：從高高的竿尖垂下來的線往下彎；從手上甩出去的線往上拋。 */
function drawBobber(ctx: CanvasRenderingContext2D, handX: number, handY: number, bobber: { x: number; y: number }, seconds: number, sag = false) {
  // 偶爾有魚咬餌：浮標往下沉一下。
  const bite = Math.max(0, Math.sin(seconds * 0.7) - 0.85) * 18
  const bob = Math.sin(seconds * 2.4) * 1.2 + bite
  ctx.strokeStyle = 'rgba(70, 55, 35, 0.55)'
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(handX, handY)
  const bendY = sag ? Math.max(handY, bobber.y) + 4 : Math.min(handY, bobber.y) - 14
  ctx.quadraticCurveTo((handX + bobber.x) / 2, bendY, bobber.x, bobber.y + bob - 2)
  ctx.stroke()
  for (let ring = 0; ring < 2; ring += 1) {
    const phase = (seconds * 0.45 + ring / 2) % 1
    ctx.strokeStyle = `rgba(240, 250, 255, ${0.6 * (1 - phase)})`
    ctx.beginPath()
    ctx.ellipse(bobber.x, bobber.y + 1, 3 + phase * 9, 1.2 + phase * 3, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = '#d9473a'
  ctx.beginPath()
  ctx.arc(bobber.x, bobber.y + bob - 2, 2.2, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#fbf6ea'
  ctx.beginPath()
  ctx.arc(bobber.x, bobber.y + bob - 2, 2.2, 0, Math.PI)
  ctx.fill()
}

function drawLampGlow(ctx: CanvasRenderingContext2D, lamp: AmbientEmitters['lamps'][number], seconds: number) {
  // 暖光微微呼吸，各盞燈步調不同。
  const pulse = 1 + Math.sin(seconds * 1.7 + lamp.seed * 30) * 0.06 + Math.sin(seconds * 7.3 + lamp.seed * 11) * 0.02
  const radius = lamp.radius * pulse
  const gradient = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, radius * 1.6)
  gradient.addColorStop(0, `rgba(255, 214, 130, ${0.34 * pulse})`)
  gradient.addColorStop(0.45, 'rgba(255, 196, 100, 0.12)')
  gradient.addColorStop(1, 'rgba(255, 190, 90, 0)')
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(lamp.x, lamp.y, radius * 1.6, 0, Math.PI * 2)
  ctx.fill()
}

const BUTTERFLY_COLORS = ['#f6d65c', '#f2a7c3', '#ffffff', '#b9d7f7']
function drawButterfly(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, seed: number, seconds: number) {
  const t = seconds + seed * 100
  const x = centerX + Math.sin(t * 0.55) * 22 + Math.sin(t * 1.7) * 6
  const y = centerY - 10 + Math.cos(t * 0.8) * 9 + Math.sin(t * 2.3) * 3
  const flap = Math.abs(Math.sin(t * 13))
  ctx.fillStyle = BUTTERFLY_COLORS[Math.floor(seed * BUTTERFLY_COLORS.length)]
  ctx.globalAlpha = 0.92
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(x + side * 1.8 * flap, y, 1.9 * flap + 0.4, 2.4, side * 0.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = '#4a3a28'
  ctx.fillRect(x - 0.4, y - 1.6, 0.8, 3.2)
}

function drawLeaf(ctx: CanvasRenderingContext2D, tree: AmbientEmitters['trees'][number], seconds: number, dark: boolean) {
  // 約三分之一的樹偶爾飄下一片葉子。
  if (tree.seed > 0.4) return
  const period = 9 + tree.seed * 8
  const phase = ((seconds + tree.seed * 50) % period) / period
  if (phase > 0.6) return
  const fall = phase / 0.6
  const x = tree.x + tree.width * (0.3 + tree.seed) + Math.sin(fall * 9) * 6 + fall * 14 * windGust(seconds)
  const y = tree.y + tree.height * (0.35 + fall * 0.6)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.sin(fall * 9) * 0.9)
  ctx.globalAlpha = (dark ? 0.5 : 0.9) * Math.min(1, (1 - fall) * 4)
  ctx.fillStyle = tree.seed < 0.2 ? '#c9b24a' : '#8fb04a'
  ctx.beginPath()
  ctx.ellipse(0, 0, 2.6, 1.3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawFireflies(ctx: CanvasRenderingContext2D, emitters: AmbientEmitters, seconds: number, strength: number) {
  const spots = [...emitters.trees.map(({ x, y, width, height, seed }) => ({ x: x + width / 2, y: y + height * 0.7, seed })), ...emitters.glints.filter((_, index) => index % 4 === 0)]
  for (const [index, spot] of spots.slice(0, 24).entries()) {
    const t = seconds + spot.seed * 60 + index
    const blink = Math.max(0, Math.sin(t * 1.3)) ** 3
    if (blink < 0.05) continue
    const x = spot.x + Math.sin(t * 0.37) * 26
    const y = spot.y + Math.cos(t * 0.29) * 14 - 8
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, 5)
    gradient.addColorStop(0, `rgba(240, 255, 160, ${0.95 * blink * strength})`)
    gradient.addColorStop(1, 'rgba(220, 255, 120, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, 5, 0, Math.PI * 2)
    ctx.fill()
  }
}
