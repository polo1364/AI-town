/**
 * 小鎮的環境動態：風吹樹搖、噴泉水花、煙囪炊煙、溪面波光、蝴蝶螢火蟲、
 * 釣魚浮標、熱飲蒸氣、電梯與住戶大門開關。
 * 這裡只放純計算（可測試），畫圖在 AmbientLayer／AnimatedDoor。
 * 時間一律用「真實秒數」，所以暫停模擬時風景仍然輕輕在動，但居民不動。
 */
import type { MapObject, MapScene } from '../domain/mapProject'
import type { ResidentState } from '../simulation/townSimulation'

export interface PixelRect { x: number; y: number; width: number; height: number }

/** 會被風吹動的素材與擺幅（skewX，底部固定）。室內沒有風，只有室外會搖。 */
export const SWAY_AMPLITUDE: Readonly<Record<string, number>> = {
  'town-tree': 0.035,
  'town-shrub': 0.05,
  'town-flowerbed': 0.045,
  'town-garden-bed': 0.03,
}

/**
 * 哪些物件要搖：會被風吹的素材，且畫面上沒有被排在它後面（較前方）的固定物件蓋住。
 * 會搖的物件畫在環境動畫層（在固定物件層之上），所以被蓋住的就留在原層不搖，前後關係才不會錯。
 */
export function swayingObjectIds(objects: readonly MapObject[], visualOf: (object: MapObject) => PixelRect) {
  const rects = objects.map(visualOf)
  const result = new Set<string>()
  objects.forEach((object, index) => {
    if (object.rotation !== 0 || SWAY_AMPLITUDE[object.assetId] === undefined) return
    const rect = rects[index]
    const margin = rect.height * SWAY_AMPLITUDE[object.assetId] + 2
    const covered = objects.some((other, otherIndex) => otherIndex > index && SWAY_AMPLITUDE[other.assetId] === undefined
      && rects[otherIndex].x < rect.x + rect.width + margin && rects[otherIndex].x + rects[otherIndex].width > rect.x - margin
      && rects[otherIndex].y < rect.y + rect.height && rects[otherIndex].y + rects[otherIndex].height > rect.y)
    if (!covered) result.add(object.id)
  })
  return result
}

/** 陣風強弱：每 25 秒左右一陣，不會整天固定擺動。 */
export function windGust(seconds: number) {
  return 0.55 + 0.3 * Math.sin(seconds * 0.25) + 0.15 * Math.sin(seconds * 0.61 + 1.3)
}

/** 某個位置的樹在某時刻的傾斜量。x 讓風像波一樣從西吹到東，不會所有樹同步。 */
export function windSway(x: number, seconds: number, amplitude: number) {
  const wave = Math.sin(seconds * 1.35 - x * 0.011) * 0.72 + Math.sin(seconds * 2.9 - x * 0.027 + 0.7) * 0.28
  return amplitude * windGust(seconds - x * 0.004) * wave
}

/** 煙囪口在建築圖上的位置（相對於整張圖的比例，從原圖量出）。 */
export const CHIMNEY_ANCHORS: Readonly<Record<string, ReadonlyArray<{ x: number; y: number }>>> = {
  'town-home-hill': [{ x: 0.195, y: 0.035 }],
  'town-home-river': [{ x: 0.188, y: 0.035 }],
  'town-home-pine': [{ x: 0.752, y: 0.04 }],
  'town-cafe': [{ x: 0.211, y: 0.022 }],
}

export interface AmbientEmitters {
  fountains: PixelRect[]
  /** 煙囪口位置；sceneId 是那棟房子的室內，有人在家才冒炊煙。 */
  chimneys: Array<{ x: number; y: number; scale: number; sceneId: string }>
  lamps: Array<{ x: number; y: number; radius: number; seed: number }>
  flowers: Array<{ x: number; y: number; seed: number }>
  trees: Array<{ x: number; y: number; width: number; height: number; seed: number }>
  steamers: Array<{ x: number; y: number }>
  /** 室內窗戶：白天有斜斜的光束和飄浮的灰塵。 */
  windows: Array<PixelRect & { seed: number }>
  /** 溪面上會閃的波光點。 */
  glints: Array<{ x: number; y: number; seed: number }>
  water: ReadonlySet<string>
  /** 布告欄的軟木板範圍（玩家貼的紙條畫在上面）。 */
  boards: PixelRect[]
  width: number
  height: number
}

/** 布告欄圖上軟木板的範圍（比例，見 artifacts/notice-board/board-panel.json）。 */
export const BOARD_PANEL = { x: 26 / 216, y: 71 / 240, width: 164 / 216, height: 95 / 240 }

/** 紙條釘在軟木板上的位置（板面比例）。右上角留給圖上原本就有的舊公告。 */
export const BOARD_SLOTS: ReadonlyArray<{ x: number; y: number; tilt: number }> = [
  { x: 0.06, y: 0.1, tilt: -0.08 }, { x: 0.3, y: 0.06, tilt: 0.06 }, { x: 0.54, y: 0.12, tilt: -0.03 },
  { x: 0.08, y: 0.54, tilt: 0.05 }, { x: 0.32, y: 0.52, tilt: -0.07 }, { x: 0.56, y: 0.56, tilt: 0.04 },
]

/** 紙條被風吹得輕輕翹起來的角度（弧度），每張紙條步調不同。 */
export function noteFlutter(seconds: number, seed: number) {
  return 0.06 * windGust(seconds + seed * 7) * Math.sin(seconds * (2.1 + seed) + seed * 11) + 0.02 * Math.sin(seconds * 5.3 + seed * 3)
}

/** 確定性的偽亂數（同一個物件每次都一樣），讓動畫不會每次重繪都換位置。 */
export function hashSeed(text: string) {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return ((hash >>> 0) % 10000) / 10000
}

export function buildAmbientEmitters(scene: MapScene, visualOf: (object: MapObject) => PixelRect): AmbientEmitters {
  const objects = scene.objects.filter(({ visible }) => visible)
  const water = new Set<string>()
  const emitters: AmbientEmitters = {
    fountains: [], chimneys: [], lamps: [], flowers: [], trees: [], steamers: [], windows: [], glints: [], boards: [],
    water, width: scene.width * 24, height: scene.height * 24,
  }
  for (const object of objects) {
    const visual = visualOf(object)
    const seed = hashSeed(object.id)
    if (object.assetId === 'town-fountain') emitters.fountains.push(visual)
    const portal = scene.portals.find(({ id }) => id === object.id)
    for (const anchor of CHIMNEY_ANCHORS[object.assetId] ?? []) {
      if (portal) emitters.chimneys.push({ x: visual.x + anchor.x * visual.width, y: visual.y + anchor.y * visual.height, scale: visual.width / 160, sceneId: portal.targetSceneId })
    }
    if (object.assetId === 'town-street-lamp' || object.assetId === 'town-pendant') {
      emitters.lamps.push({ x: visual.x + visual.width / 2, y: visual.y + visual.height * 0.35, radius: scene.kind === 'outdoor' ? 30 : 22, seed })
    }
    if (object.assetId === 'town-flowerbed' || object.assetId === 'town-garden-bed' || object.assetId === 'town-shrub') {
      emitters.flowers.push({ x: visual.x + visual.width / 2, y: visual.y + visual.height * 0.3, seed })
    }
    if (object.assetId === 'town-tree') emitters.trees.push({ ...visual, seed })
    if (object.assetId === 'town-window' && scene.kind === 'indoor') emitters.windows.push({ ...visual, seed })
    if (object.assetId === 'town-notice-board') emitters.boards.push({
      x: visual.x + visual.width * BOARD_PANEL.x, y: visual.y + visual.height * BOARD_PANEL.y,
      width: visual.width * BOARD_PANEL.width, height: visual.height * BOARD_PANEL.height,
    })
    if (object.assetId === 'town-coffee-machine') emitters.steamers.push({ x: visual.x + visual.width * 0.5, y: visual.y + visual.height * 0.12 })
  }
  for (const layer of scene.tileLayers) {
    for (const [key, assetId] of Object.entries(layer.tiles)) {
      if (assetId !== 'town-water') continue
      water.add(key)
      const seed = hashSeed(key)
      if (seed < 0.3) {
        const [x, y] = key.split(',').map(Number)
        emitters.glints.push({ x: (x + 0.2 + seed * 2) * 24, y: (y + 0.5) * 24, seed })
      }
    }
  }
  // 蝴蝶太多會像蟲害：最多 8 隻。
  emitters.flowers = emitters.flowers.filter((_, index) => index % 2 === 0).slice(0, 8)
  return emitters
}

/** 有人在家（或店裡）才冒炊煙。 */
export function occupiedScenes(residents: readonly ResidentState[]) {
  return new Set(residents.map(({ sceneId }) => sceneId))
}

/** 一縷煙中第 index 團煙在某時刻的位置、大小、透明度。週期 6 秒，往上飄並被風吹向東。 */
export function smokePuff(index: number, count: number, seconds: number, seed: number) {
  const phase = ((seconds / 6 + index / count + seed) % 1 + 1) % 1
  const drift = phase * 16 * windGust(seconds) + Math.sin(seconds * 0.9 + index * 1.7) * 2.5 * phase
  return {
    dx: drift,
    dy: -phase * 44,
    radius: 2.5 + phase * 8,
    alpha: 0.42 * (1 - phase) * Math.min(1, phase * 6),
  }
}

/** 噴泉水滴：從頂端噴出，落到中層水盤，再從水盤邊落到底池。 */
export function fountainDrop(index: number, count: number, seconds: number) {
  const phase = ((seconds * 1.1 + index / count) % 1 + 1) % 1
  const side = index % 2 === 0 ? -1 : 1
  const spread = 0.55 + ((index * 7) % 5) / 10
  if (index % 3 !== 2) {
    // 頂端噴口 → 中層水盤
    return { x: 0.505 + side * spread * 0.13 * phase, y: 0.08 - 0.06 * Math.sin(phase * Math.PI) + 0.32 * phase * phase, alpha: 0.85 * (1 - phase * 0.4) }
  }
  // 中層水盤邊緣 → 底池
  return { x: 0.505 + side * (0.2 + spread * 0.1 * phase), y: 0.43 + 0.3 * phase * phase, alpha: 0.7 * (1 - phase * 0.5) }
}

/** 門的開合進度往目標靠近（0 關、1 開），一次開關約 0.45 秒，帶緩動。 */
export function stepDoorProgress(current: number, open: boolean, elapsedMs: number, durationMs = 450) {
  const step = Math.max(0, elapsedMs) / durationMs
  return open ? Math.min(1, current + step) : Math.max(0, current - step)
}

export const easeDoor = (progress: number) => progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2

/**
 * 比對開門圖與關門圖，找出只有門扇不同的範圍（原圖像素座標）。
 * 差異太小（同一張圖或還沒畫好）或太大（構圖不同）就回傳 null，改用直接換圖。
 */
export function doorAperture(closed: Uint8ClampedArray, opened: Uint8ClampedArray, width: number, height: number): PixelRect | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  let changed = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const difference = Math.abs(closed[offset] - opened[offset]) + Math.abs(closed[offset + 1] - opened[offset + 1])
        + Math.abs(closed[offset + 2] - opened[offset + 2]) + Math.abs(closed[offset + 3] - opened[offset + 3]) * 2
      if (difference < 60) continue
      changed += 1
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return null
  const rect = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
  const area = width * height
  if (changed < area * 0.03 || rect.width * rect.height > area * 0.85) return null
  return rect
}

/** 正在做會冒熱氣的事（煮飯、喝咖啡、吃東西）的居民。 */
const HOT_ACTION = /煮|做飯|下廚|料理|早餐|午餐|晚餐|吃|喝|咖啡|茶|烤|湯|麵包/
export function isSteamingAction(action: string) {
  return HOT_ACTION.test(action)
}

export const isFishingAction = (action: string) => action.includes('釣魚')

const FACING_STEP: Readonly<Record<ResidentState['facing'], { x: number; y: number }>> = {
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
}

/** 釣魚的人面前第一格水裡放浮標（半格座標轉像素）。找不到水就不畫。 */
export function bobberPosition(resident: Pick<ResidentState, 'position' | 'facing'>, water: ReadonlySet<string>) {
  const step = FACING_STEP[resident.facing]
  const startX = (resident.position.x + 0.5) / 2
  const startY = (resident.position.y + 0.5) / 2
  for (let distance = 1; distance <= 6; distance += 1) {
    const tileX = Math.floor(startX + step.x * distance)
    const tileY = Math.floor(startY + step.y * distance)
    if (water.has(`${tileX},${tileY}`)) {
      // 再往水裡多半格，浮標不會貼在岸邊。
      return { x: (tileX + 0.5 + step.x * 0.5) * 24, y: (tileY + 0.5 + step.y * 0.5) * 24 }
    }
  }
  return null
}
