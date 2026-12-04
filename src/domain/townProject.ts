import { getAsset } from '../assets/manifest'
import type { HalfGridPoint, MapObject, MapProject, MapScene } from './mapProject'

export const townBuildings = [
  { sceneId: 'cafe-interior', assetId: 'town-cafe', name: '小麥咖啡館', subtitle: '樹蔭露臺與早晨的手沖咖啡', door: { x: 17, y: 24 } },
  { sceneId: 'market-interior', assetId: 'town-market', name: '山谷雜貨鋪', subtitle: '蔬果攤、麵包與日常所需', door: { x: 47, y: 20 } },
  { sceneId: 'library-interior', assetId: 'town-library', name: '森林書屋', subtitle: '花園裡的書屋與窗邊閱讀角', door: { x: 78, y: 24 } },
  { sceneId: 'florist-interior', assetId: 'town-florist', name: '花房工坊', subtitle: '溫室花草與手作的午後', door: { x: 16, y: 56 } },
  { sceneId: 'home-hill', assetId: 'town-home-hill', name: '山坡小屋', subtitle: '菜圃旁的畫室與溫暖臥房', door: { x: 48, y: 60 } },
  { sceneId: 'home-river', assetId: 'town-home-river', name: '溪畔小屋', subtitle: '溪邊庭院、用餐與閱讀的家', door: { x: 79, y: 55 } },
  // 河對岸的新街區：給從外地搬來的居民住。
  { sceneId: 'apartment-lobby', assetId: 'town-apartment', name: '晨光大樓', subtitle: '五層樓電梯大樓：一樓大廳，二到五樓每層兩戶', door: { x: 120, y: 30 } },
  { sceneId: 'home-pine', assetId: 'town-home-pine', name: '松林小屋', subtitle: '河對岸松樹下，可住三個人的木屋', door: { x: 122, y: 66 } },
] as const

/** 晨光大樓的樓層：一樓是大廳，二到五樓是走廊，每層兩戶。 */
export const apartmentFloors = [
  { sceneId: 'apartment-lobby', level: 1, name: '晨光大樓 1F 大廳', subtitle: '信箱、管理員櫃台與電梯' },
  { sceneId: 'apartment-2f', level: 2, name: '晨光大樓 2F', subtitle: '201、202 兩戶' },
  { sceneId: 'apartment-3f', level: 3, name: '晨光大樓 3F', subtitle: '301、302 兩戶' },
  { sceneId: 'apartment-4f', level: 4, name: '晨光大樓 4F', subtitle: '401、402 兩戶' },
  { sceneId: 'apartment-5f', level: 5, name: '晨光大樓 5F', subtitle: '頂樓 501、502 兩戶' },
] as const

/** 晨光大樓各戶：走廊上有自己的大門，門後是各自的家。 */
export const apartmentUnits = apartmentFloors.filter(({ level }) => level > 1).flatMap(({ sceneId, level }) =>
  (['a', 'b'] as const).map((side, index) => ({
    sceneId: `${sceneId}-${side}`, floorSceneId: sceneId, level, side, number: `${level}0${index + 1}`,
    name: `晨光大樓 ${level}0${index + 1} 室`,
  })))

/** 每個住家最多住幾個人。 */
export const homeCapacity: Readonly<Record<string, number>> = {
  'home-hill': 3, 'home-river': 3, 'home-pine': 3,
  ...Object.fromEntries(apartmentUnits.map(({ sceneId }) => [sceneId, 2])),
}

/** 大樓裡的場景（大廳、走廊、各戶）。 */
export const isTowerScene = (sceneId: string) => sceneId.startsWith('apartment-')
/** 大樓場景在第幾樓。 */
export const towerLevelOf = (sceneId: string) => apartmentFloors.find(({ sceneId: id }) => id === sceneId)?.level
  ?? apartmentUnits.find(({ sceneId: id }) => id === sceneId)?.level

/** 小鎮的入口：從外地搬來的人從這裡走進小鎮。 */
export const TOWN_GATE_SPAWN = 'town-gate'
/** 噴泉旁的布告欄。 */
export const NOTICE_BOARD_ID = 'plaza-notice-board'

function object(
  id: string, assetId: string, name: string, x: number, y: number,
  action?: string, standAt?: HalfGridPoint,
  facing: 'up' | 'down' | 'left' | 'right' = 'up',
): MapObject {
  return {
    id, assetId, name, position: { x, y }, layerId: 'objects', visible: true, locked: false,
    collision: getAsset(assetId).defaultCollision.map((rect) => ({ ...rect })), rotation: 0,
    interaction: action && standAt ? { action, standAt, facing } : null,
  }
}

// Store the new example in paint order so the existing editor and observer agree.
// Imported projects keep their saved order.
function paintOrder(objects: MapObject[]): MapObject[] {
  const floor = (item: MapObject) => item.assetId === 'town-rug' || item.assetId === 'town-round-rug'
  const bottom = (item: MapObject) => {
    const asset = getAsset(item.assetId)
    return item.position.y + asset.sizeInHalfGrid.height - asset.anchor.y
  }
  return objects.sort((a, b) => Number(floor(b)) - Number(floor(a)) || bottom(a) - bottom(b))
}

function interior(sceneId: string, name: string): MapScene {
  const residential = sceneId === 'home-hill' || sceneId === 'home-river' || sceneId === 'home-pine'
  const width = residential ? 13 : 14
  const height = residential ? 9 : 11
  const halfWidth = width * 2
  const halfHeight = height * 2
  const tiles: Record<string, string> = {}
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    tiles[`${x},${y}`] = y < 3 ? 'town-room-wall' : 'town-room-floor'
  }
  const pieces: MapObject[] = []
  const add = (
    id: string, assetId: string, label: string, x: number, y: number,
    action?: string, standAt?: HalfGridPoint, facing: 'up' | 'down' | 'left' | 'right' = 'up',
  ) => {
    const piece = object(`${sceneId}-${id}`, assetId, label, x, y, action, standAt, facing)
    pieces.push(piece)
  }

  if (sceneId === 'cafe-interior') {
    add('counter', 'town-coffee-counter', '手沖吧台', 4, 4, '沖泡咖啡', { x: 14, y: 6 }, 'down')
    const machine = object(`${sceneId}-machine`, 'town-coffee-machine', '吧台上的咖啡機', 18, 4)
    machine.collision = []
    pieces.push(machine)
    add('pastries', 'town-pastry-case', '甜點展示櫃', 0, 4, '挑選甜點', { x: 5, y: 9 }, 'left')
    add('round-rug', 'town-round-rug', '窗邊雙人桌地毯', 8, 11)
    add('table-a', 'town-dining-table', '窗邊雙人桌', 9, 12, '喝咖啡', { x: 16, y: 10 }, 'down')
    add('chair-a1', 'town-cafe-chair', '窗邊桌椅', 9, 17)
    add('chair-a2', 'town-cafe-chair', '窗邊桌椅', 11, 17)
    add('table-b', 'town-dining-table', '中央雙人桌', 19, 12, '喝咖啡', { x: 16, y: 10 }, 'down')
    add('chair-b1', 'town-cafe-chair', '中央桌椅', 19, 17)
    add('chair-b2', 'town-cafe-chair', '中央桌椅', 21, 17)
    add('sofa', 'town-couch', '窗邊沙發', 0, 15, '休息', { x: 8, y: 16 }, 'left')
    add('pendant-a', 'town-pendant', '窗邊桌上吊燈', 10, 9)
    add('pendant-b', 'town-pendant', '中央桌上吊燈', 20, 9)
  } else if (sceneId === 'market-interior') {
    add('shelf-left', 'town-grocery-shelf', '蔬果與乾貨貨架', 0, 4, '整理貨架', { x: 7, y: 10 })
    add('shelf-right', 'town-grocery-shelf', '麵包與果醬貨架', 22, 4, '採買食材', { x: 19, y: 10 })
    add('shelf-back', 'town-grocery-shelf', '日用品貨架', 10, 4)
    add('cashier', 'town-reading-desk', '靠門收銀檯', 11, 14, '招呼客人', { x: 16, y: 16 })
    add('crates-a', 'town-crates', '蔬菜木箱', 0, 14)
    add('crates-b', 'town-crates', '水果木箱', 5, 14)
    add('plant', 'town-room-plant', '門邊盆栽', 22, 14)
  } else if (sceneId === 'library-interior') {
    add('books-left', 'town-bookcase', '小說書架', 0, 4)
    add('books-back', 'town-bookcase', '自然書架', 9, 4)
    add('books-right', 'town-bookcase', '旅行書架', 22, 4)
    add('desk', 'town-reading-desk', '圖書整理與閱讀桌', 8, 11, '整理圖書與閱讀', { x: 14, y: 13 }, 'left')
    add('chair', 'town-cafe-chair', '閱讀桌椅', 9, 15)
    add('sofa', 'town-couch', '閱讀角沙發', 17, 15, '安靜休息', { x: 15, y: 17 }, 'right')
    add('rug', 'town-rug', '閱讀角地毯', 16, 14)
    add('plant', 'town-room-plant', '窗邊植物', 0, 14)
  } else if (sceneId === 'florist-interior') {
    add('workbench', 'town-flower-workbench', '花藝工作檯', 1, 4, '照顧花草', { x: 6, y: 10 }, 'left')
    add('shelf', 'town-grocery-shelf', '花盆與工具架', 22, 4)
    add('pack-table', 'town-dining-table', '花束包裝桌', 9, 11, '製作花束', { x: 8, y: 14 }, 'right')
    add('pack-chair', 'town-cafe-chair', '包裝工作椅', 9, 16)
    add('pots', 'town-sideboard', '花瓶與緞帶', 0, 14)
    add('flowers', 'town-flowerbed', '窗邊花台', 10, 4)
    add('plant-left', 'town-room-plant', '蕨葉盆栽', 16, 4)
    add('plant-right', 'town-room-plant', '綠植盆栽', 22, 14)
  } else if (sceneId === 'home-hill') {
    add('bed', 'town-bed', '靠牆拼布床', 0, 3, '休息', { x: 6, y: 8 }, 'left')
    add('kitchen', 'town-kitchen', '沿牆流理台', 17, 3, '準備晚餐', { x: 15, y: 8 }, 'right')
    add('easel', 'town-easel', '小沐的畫架', 0, 9, '作畫', { x: 5, y: 14 }, 'left')
    add('sofa', 'town-couch', '面向餐桌的沙發', 7, 5, '休息', { x: 14, y: 7 }, 'left')
    add('dining', 'town-dining-table', '餐桌', 6, 9, '用餐', { x: 13, y: 11 }, 'left')
    add('chair', 'town-cafe-chair', '餐椅', 6, 14)
  } else if (sceneId === 'home-pine') {
    add('bed', 'town-bed', '松木雙層床', 0, 3, '休息', { x: 6, y: 8 }, 'left')
    add('kitchen', 'town-kitchen', '燒柴爐灶與流理台', 17, 3, '準備晚餐', { x: 15, y: 8 }, 'right')
    add('dining', 'town-dining-table', '大木餐桌', 9, 9, '用餐', { x: 12, y: 15 }, 'up')
    add('chair-a', 'town-cafe-chair', '餐椅', 7, 10)
    add('chair-b', 'town-cafe-chair', '餐椅', 16, 10)
    add('sofa', 'town-couch', '壁爐前的沙發', 0, 13, '休息', { x: 8, y: 15 }, 'left')
    add('boxes', 'town-moving-boxes', '還沒拆完的搬家紙箱', 16, 14)
    add('plant', 'town-room-plant', '角落盆栽', 21, 11)
  } else {
    add('bed', 'town-bed', '靠牆溪畔床', 20, 3, '休息', { x: 18, y: 8 }, 'right')
    add('kitchen', 'town-kitchen', '沿牆流理台', 0, 3, '準備晚餐', { x: 10, y: 8 }, 'left')
    add('sofa', 'town-couch', '面向茶几的沙發', 0, 13, '休息', { x: 9, y: 15 }, 'left')
    add('table', 'town-dining-table', '客廳茶几', 0, 8, '喝茶', { x: 10, y: 10 }, 'left')
    add('table-chair', 'town-cafe-chair', '茶几座椅', 7, 13)
    add('desk', 'town-reading-desk', '日記書桌', 19, 10, '閱讀', { x: 18, y: 16 }, 'right')
    add('chair', 'town-cafe-chair', '書桌椅', 19, 14)
  }

  add('window-left', 'town-window', '左側窗', 2, 0)
  add('window-right', 'town-window', '右側窗', halfWidth - 10, 0)
  add('wall-art', 'town-wall-art', '牆上掛畫', Math.floor((halfWidth - 6) / 2), 0)
  const doorX = Math.floor(halfWidth / 2)
  const doorY = halfHeight - 2
  const exitId = `${sceneId}-exit`
  pieces.push(object(exitId, 'portal', '返回小鎮', doorX, doorY))

  return {
    id: sceneId, name, kind: 'indoor', width, height,
    tileLayers: [{ id: 'terrain', name: '地板與牆面', tiles }], objects: paintOrder(pieces),
    spawnPoints: [{ id: `${sceneId}-entry`, position: { x: doorX, y: doorY - 2 } }],
    portals: [{ id: exitId, position: { x: doorX, y: doorY }, targetSceneId: 'town-square', targetSpawnId: `${sceneId}-outside` }],
  }
}


type Facing = 'up' | 'down' | 'left' | 'right'
const floorTiles = (width: number, height: number) => {
  const tiles: Record<string, string> = {}
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) tiles[`${x},${y}`] = y < 3 ? 'town-room-wall' : 'town-room-floor'
  return tiles
}

/** 搭電梯要等多久（分鐘）：等電梯來、開門，再加上每經過一層樓的時間。 */
export const elevatorMinutes = (fromLevel: number, toLevel: number) => 1.5 + Math.abs(toLevel - fromLevel) * 0.5
export const ELEVATOR_SPAWN = 'elevator-out'
const ELEVATOR_STOP = { x: 14, y: 8 }

/**
 * 晨光大樓的一層：一樓大廳接小鎮；樓上是走廊，左右各一戶的大門。
 * 每層的電梯可以直接到其他每一層：電梯本身是第一個目的地（一樓到二樓、樓上回一樓），
 * 其他樓層用疊在電梯門前、看不見的樓層按鈕。居民走到電梯前會先等電梯。
 */
function apartmentScene(level: number, name: string): MapScene {
  const sceneId = apartmentFloors.find((floor) => floor.level === level)!.sceneId
  const width = 14
  const height = 9
  const pieces: MapObject[] = []
  const portals: MapScene['portals'] = []
  const spawnPoints: MapScene['spawnPoints'] = []
  const add = (id: string, assetId: string, label: string, x: number, y: number, action?: string, standAt?: HalfGridPoint, facing: Facing = 'up') => {
    const piece = object(`${sceneId}-${id}`, assetId, label, x, y, action, standAt, facing)
    pieces.push(piece)
    return piece
  }
  const others = apartmentFloors.filter((floor) => floor.level !== level)
  others.forEach((floor, index) => {
    const id = index === 0 ? `${sceneId}-elevator` : `${sceneId}-elevator-to-${floor.level}f`
    if (index === 0) add('elevator', 'town-elevator', '電梯', ELEVATOR_STOP.x, ELEVATOR_STOP.y)
    else add(`elevator-to-${floor.level}f`, 'town-elevator-call', `搭電梯到 ${floor.level} 樓`, ELEVATOR_STOP.x, ELEVATOR_STOP.y)
    portals.push({ id, position: { ...ELEVATOR_STOP }, targetSceneId: floor.sceneId, targetSpawnId: `${floor.sceneId}-${ELEVATOR_SPAWN}` })
  })
  spawnPoints.push({ id: `${sceneId}-${ELEVATOR_SPAWN}`, position: { x: ELEVATOR_STOP.x, y: ELEVATOR_STOP.y + 2 } })
  if (level === 1) {
    add('mailboxes', 'town-mailbox-wall', '住戶信箱', 1, 2, '整理信件', { x: 4, y: 8 }, 'up')
    add('plant-back', 'town-room-plant', '電梯旁的盆栽', 7, 2)
    add('counter', 'town-lobby-counter', '管理員櫃台', 20, 9, '管理大樓、修理家具', { x: 23, y: 8 }, 'down')
    add('rug', 'town-round-rug', '大廳圓地墊', 10, 9)
    add('wall-art', 'town-wall-art', '大樓落成紀念畫', 17, 0)
    add('sofa', 'town-couch', '大廳等候沙發', 1, 11, '休息', { x: 9, y: 13 }, 'left')
    const doorX = 14
    const doorY = height * 2 - 2
    const exitId = `${sceneId}-exit`
    pieces.push(object(exitId, 'portal', '返回小鎮', doorX, doorY))
    portals.push({ id: exitId, position: { x: doorX, y: doorY }, targetSceneId: 'town-square', targetSpawnId: `${sceneId}-outside` })
    spawnPoints.unshift({ id: `${sceneId}-entry`, position: { x: doorX, y: doorY - 2 } })
  } else {
    // 走廊：左右兩戶的大門，中間是電梯。
    for (const unit of apartmentUnits.filter(({ floorSceneId }) => floorSceneId === sceneId)) {
      const door = { x: unit.side === 'a' ? 5 : 23, y: 8 }
      add(`door-${unit.side}`, 'town-unit-door', `${unit.number} 室大門`, door.x, door.y)
      portals.push({ id: `${sceneId}-door-${unit.side}`, position: door, targetSceneId: unit.sceneId, targetSpawnId: `${unit.sceneId}-entry` })
      spawnPoints.push({ id: `${unit.sceneId}-outside`, position: { x: door.x, y: door.y + 2 } })
    }
    add('runner', 'town-rug', '走廊長地毯', 8, 10)
    add('plant-left', 'town-room-plant', '走廊盆栽', 0, 11)
    add('plant-right', 'town-room-plant', '走廊盆栽', 23, 11)
    if (level === apartmentFloors.length) add('window', 'town-window', '頂樓天窗', 17, 0)
    else add('wall-art', 'town-wall-art', `${level} 樓的樓層畫`, 18, 0)
  }
  return {
    id: sceneId, name, kind: 'indoor', width, height,
    tileLayers: [{ id: 'terrain', name: '地板與牆面', tiles: floorTiles(width, height) }], objects: paintOrder(pieces),
    spawnPoints, portals,
  }
}

/** 晨光大樓的一戶：大門在下面，出去就是走廊。A 戶和 B 戶的擺設左右相反。 */
function apartmentUnit(unit: (typeof apartmentUnits)[number]): MapScene {
  const { sceneId } = unit
  const width = 13
  const height = 9
  const pieces: MapObject[] = []
  const add = (id: string, assetId: string, label: string, x: number, y: number, action?: string, standAt?: HalfGridPoint, facing: Facing = 'up') => {
    pieces.push(object(`${sceneId}-${id}`, assetId, label, x, y, action, standAt, facing))
  }
  if (unit.side === 'a') {
    add('bed', 'town-bed', '臥室的床', 0, 3, '休息', { x: 6, y: 8 }, 'left')
    add('kitchen', 'town-kitchen', '小廚房', 17, 3, '準備晚餐', { x: 15, y: 8 }, 'right')
    add('sofa', 'town-couch', '客廳沙發', 0, 13, '休息', { x: 8, y: 15 }, 'left')
    add('dining', 'town-dining-table', '餐桌', 9, 9, '用餐', { x: 12, y: 15 }, 'up')
  } else {
    add('bed', 'town-bed', '臥室的床', 20, 3, '休息', { x: 18, y: 8 }, 'right')
    add('kitchen', 'town-kitchen', '小廚房', 0, 3, '準備晚餐', { x: 10, y: 8 }, 'left')
    add('sofa', 'town-couch', '客廳沙發', 19, 13, '休息', { x: 17, y: 15 }, 'right')
    add('dining', 'town-dining-table', '餐桌', 9, 9, '用餐', { x: 12, y: 15 }, 'up')
  }
  // 每戶的小東西不一樣。
  const extras: Record<number, () => void> = {
    2: () => add('desk', 'town-reading-desk', '窗邊書桌', unit.side === 'a' ? 19 : 1, 11, '閱讀', { x: unit.side === 'a' ? 18 : 7, y: 16 }, unit.side === 'a' ? 'right' : 'left'),
    3: () => add('plant', 'town-room-plant', '陽台邊的盆栽', unit.side === 'a' ? 21 : 0, 11),
    4: () => add('sideboard', 'town-sideboard', '收納矮櫃', unit.side === 'a' ? 20 : 1, 12),
    5: () => add('boxes', 'town-moving-boxes', '還沒拆完的搬家紙箱', unit.side === 'a' ? 20 : 3, 12),
  }
  extras[unit.level]?.()
  add('window', 'town-window', '陽台落地窗', unit.side === 'a' ? 8 : 10, 0)
  add('wall-art', 'town-wall-art', '牆上掛畫', unit.side === 'a' ? 2 : 18, 0)
  const doorX = Math.floor(width)
  const doorY = height * 2 - 2
  const exitId = `${sceneId}-exit`
  pieces.push(object(exitId, 'portal', '回到走廊', doorX, doorY))
  return {
    id: sceneId, name: unit.name, kind: 'indoor', width, height,
    tileLayers: [{ id: 'terrain', name: '地板與牆面', tiles: floorTiles(width, height) }], objects: paintOrder(pieces),
    spawnPoints: [{ id: `${sceneId}-entry`, position: { x: doorX, y: doorY - 2 } }],
    portals: [{ id: exitId, position: { x: doorX, y: doorY }, targetSceneId: unit.floorSceneId, targetSpawnId: `${sceneId}-outside` }],
  }
}

/** A separate starting town. The legacy cafe factory and imported project data remain intact. */
/** 第六輪往東擴建：河對岸多了新街區（原本 52 格寬）。 */
export const TOWN_WIDTH = 70

export function createTownProject(projectId: string = crypto.randomUUID()): MapProject {
  const tiles: Record<string, string> = {}
  // A gently winding stream leaves the eastern bank and a traversable bridge
  // reconnects the small meadow beyond it to the village path network.
  const riverCenter = (y: number) => Math.round(45 + Math.sin((y - 7) / 8) * 2.2 + Math.sin(y / 4) * 0.7)
  const riverEdge = (y: number) => riverCenter(y) - 1
  for (let y = 0; y < 39; y += 1) for (let x = 0; x < TOWN_WIDTH; x += 1) {
    const center = riverCenter(y)
    tiles[`${x},${y}`] = x >= center - 2 && x <= center + 1 ? 'town-water' : 'town-grass'
  }
  const pave = (left: number, top: number, width: number, height: number) => {
    for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) {
      if (x < riverEdge(y)) tiles[`${x},${y}`] = 'town-path'
    }
  }
  // Main street and north-south lane form a walkable village skeleton.
  pave(2, 18, 42, 3)
  pave(24, 5, 3, 31)
  pave(4, 9, 17, 2)
  pave(30, 9, 14, 2)
  pave(4, 28, 17, 2)
  pave(30, 28, 14, 2)
  // Open central square with a clear walking loop around its furnishings.
  pave(18, 14, 16, 11)
  // Residential access paths meet each front door without crossing gardens.
  pave(6, 11, 3, 7)
  pave(37, 11, 3, 7)
  pave(5, 21, 3, 7)
  pave(36, 21, 3, 7)
  // The bridge approaches are paved on both banks; the stream keeps flowing under
  // the bridge sprite so the river reads as one continuous curve.
  for (let y = 17; y <= 19; y += 1) for (let x = 42; x < 50; x += 1) {
    const center = riverCenter(y)
    tiles[`${x},${y}`] = x >= center - 2 && x <= center + 1 ? 'town-water' : 'town-path'
  }
  // 河對岸新街區：大街一路通到東邊的小鎮入口，晨光大樓和松林小屋沿著小路蓋。
  const paveEast = (left: number, top: number, width: number, height: number) => {
    for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) {
      if (x > riverCenter(y) + 1) tiles[`${x},${y}`] = 'town-path'
    }
  }
  paveEast(48, 17, TOWN_WIDTH - 48, 3)
  paveEast(59, 15, 3, 2)
  paveEast(59, 20, 3, 7)
  paveEast(52, 20, 2, 15)
  paveEast(52, 34, 10, 2)
  const outdoor: MapScene = {
    id: 'town-square', name: '晨光小鎮', kind: 'outdoor', width: TOWN_WIDTH, height: 39,
    tileLayers: [{ id: 'terrain', name: '街道、綠地與溪流', tiles }], objects: [], portals: [],
    spawnPoints: [{ id: 'town-spawn', position: { x: 65, y: 55 } }, { id: TOWN_GATE_SPAWN, position: { x: TOWN_WIDTH * 2 - 2, y: 37 } }],
  }
  for (const building of townBuildings) {
    outdoor.objects.push(object(`house-${building.sceneId}`, building.assetId, building.name, building.door.x, building.door.y))
    outdoor.portals.push({ id: `house-${building.sceneId}`, position: { ...building.door }, targetSceneId: building.sceneId, targetSpawnId: `${building.sceneId}-entry` })
    outdoor.spawnPoints.push({
      id: `${building.sceneId}-outside`,
      position: {
        x: building.sceneId === 'home-river' ? 72 : building.door.x,
        y: building.sceneId === 'home-river' ? 70 : building.door.y + (building.sceneId === 'home-hill' ? 8 : 2),
      },
    })
  }
  const decorate = (id: string, assetId: string, name: string, x: number, y: number) => outdoor.objects.push(object(id, assetId, name, x, y))
  const fence = (id: string, x: number, y: number, rotation: 0 | 90 = 0) => {
    const segment = object(id, 'town-fence', '小院木圍籬', x, y)
    segment.collision = []
    segment.rotation = rotation
    outdoor.objects.push(segment)
  }
  const fenceRow = (id: string, left: number, right: number, y: number, gateAt?: number) => {
    for (let x = left; x <= right - 4; x += 5) if (gateAt === undefined || x !== gateAt) fence(`${id}-${x}`, x, y)
  }
  const fenceSide = (id: string, left: number, top: number, bottom: number) => {
    for (let y = top; y <= bottom - 3; y += 5) fence(`${id}-${y}`, left + 3, y, 90)
  }
  decorate('town-bridge-east', 'town-bridge', '溪流木橋', 84, 33)
  outdoor.objects.push(object('plaza-fountain', 'town-fountain', '晨光噴泉', 47, 37, '欣賞噴泉', { x: 46, y: 43 }))
  // 噴泉旁的布告欄：玩家在這裡貼公告；居民路過或停下來看，就會知道上面寫了什麼。
  outdoor.objects.push(object(NOTICE_BOARD_ID, 'town-notice-board', '小鎮布告欄', 40, 39, '看布告欄', { x: 42, y: 45 }))
  outdoor.objects.push(object('plaza-bench-west', 'town-bench', '廣場長椅', 36, 25, '在廣場休息', { x: 38, y: 31 }))
  outdoor.objects.push(object('plaza-bench-east', 'town-bench', '廣場長椅', 54, 25, '在廣場歇腳', { x: 56, y: 31 }))
  for (const [index, x, y] of [[0, 1, 1], [1, 12, 0], [2, 33, 1], [3, 73, 1], [4, 98, 3], [5, 1, 28], [6, 7, 67], [7, 24, 68], [8, 75, 68], [9, 96, 66], [10, 1, 12], [11, 32, 4], [12, 64, 2], [13, 98, 17], [14, 2, 48], [15, 70, 50]]) {
    outdoor.objects.push(object(`tree-${index}`, 'town-tree', '街區樹木', x, y))
  }
  for (let index = 0; index < 6; index += 1) {
    const building = townBuildings[index]
    if (index === 3) continue
    decorate(`flowers-${index}`, 'town-flowerbed', '門前花圃', building.door.x - 7, building.door.y + 1)
    if (index >= 4) decorate(`mailbox-${index}`, 'town-mailbox', '門邊信箱', building.door.x + 6, building.door.y)
  }
  // Front-yard fences join at the corners and leave one clear gate per home.
  fenceRow('hill-fence-n', 30, 56, 62, 45)
  fenceRow('hill-fence-s', 30, 56, 74)
  fenceSide('hill-fence-w', 30, 62, 74)
  fenceSide('hill-fence-e', 56, 62, 74)
  fenceRow('river-fence-n', 66, 84, 57, 76)
  fenceRow('river-fence-s', 66, 84, 75)
  fenceSide('river-fence-w', 66, 57, 75)
  fenceSide('river-fence-e', 84, 57, 75)
  for (const [index, x, y] of [[0, 14, 38], [1, 34, 38], [2, 80, 38], [3, 98, 38], [4, 44, 70], [5, 72, 70], [6, 94, 70]]) decorate(`lamp-${index}`, 'town-street-lamp', '沿街路燈', x, y)
  for (const [index, x, y] of [[0, 6, 8], [1, 25, 5], [2, 65, 5], [3, 96, 4], [4, 12, 62], [5, 24, 64], [6, 68, 62], [7, 84, 62], [8, 91, 68], [9, 18, 68]]) decorate(`shrub-${index}`, 'town-shrub', '花葉灌叢', x, y)
  decorate('cafe-terrace-a', 'town-patio-table', '咖啡館露臺', 10, 39)
  decorate('market-stall-a', 'town-market-stall', '今日蔬果', 62, 32)
  decorate('market-stall-b', 'town-market-stall', '麵包與花束', 72, 32)
  decorate('market-crates', 'town-crates', '送到店前的新鮮食材', 56, 22)
  decorate('plaza-sign', 'town-signpost', '晨光街口', 53, 35)
  decorate('south-sign', 'town-signpost', '南街路牌', 51, 57)
  decorate('florist-garden-a', 'town-garden-bed', '花房育苗圃', 23, 64)
  decorate('florist-garden-b', 'town-garden-bed', '花房花床', 35, 66)
  decorate('hill-vegetables', 'town-garden-bed', '家中的蔬菜田', 51, 65)
  decorate('hill-crates', 'town-crates', '收成的菜籃', 51, 69)
  decorate('river-terrace', 'town-patio-table', '溪畔午茶角', 72, 63)
  // 河對岸新街區的布置。
  decorate('gate-sign', 'town-signpost', '小鎮入口：歡迎來到晨光小鎮', 132, 28)
  outdoor.objects.push(object('river-fishing-spot', 'town-crates', '溪畔漁具箱', 101, 50, '在溪邊釣魚', { x: 99, y: 52 }, 'left'))
  for (const [index, x, y] of [[0, 104, 1], [1, 132, 2], [2, 134, 44], [3, 106, 60], [4, 133, 62]]) {
    outdoor.objects.push(object(`east-tree-${index}`, 'town-tree', '對岸的松樹', x, y))
  }
  for (const [index, x, y] of [[0, 110, 38], [1, 130, 38], [2, 112, 70]]) decorate(`east-lamp-${index}`, 'town-street-lamp', '新街區路燈', x, y)
  decorate('apartment-flowers-a', 'town-flowerbed', '大樓門前花圃', 108, 31)
  decorate('apartment-flowers-b', 'town-flowerbed', '大樓門前花圃', 126, 31)
  decorate('apartment-bench', 'town-bench', '大樓前的長椅', 134, 30)
  decorate('pine-mailbox', 'town-mailbox', '松林小屋信箱', 128, 66)
  decorate('pine-garden', 'town-garden-bed', '松林小屋菜圃', 104, 70)
  decorate('east-shrub-0', 'town-shrub', '花葉灌叢', 114, 4)
  decorate('east-shrub-1', 'town-shrub', '花葉灌叢', 132, 52)
  // The river is painted with terrain tiles; a hidden collider keeps routes on land.
  const river = object('river-boundary', 'town-water', '溪流邊界', 94, 0)
  river.visible = false
  river.locked = true
  river.collision = Array.from({ length: 39 }, (_, y) => ({ x: (riverCenter(y) - 2) * 2, y: y * 2, width: 8, height: 2 }))
    .filter((rect) => rect.y < 34 || rect.y > 38)
  outdoor.objects.push(river)
  paintOrder(outdoor.objects)
  return {
    schemaVersion: 1, projectId, name: '晨光小鎮', gridSize: 24, assetPackIds: ['morning-town-v1', 'original-cafe-v1'],
    scenes: [
      outdoor,
      ...townBuildings.filter(({ sceneId }) => sceneId !== 'apartment-lobby').map(({ sceneId, name }) => interior(sceneId, name)),
      ...apartmentFloors.map(({ level, name }) => apartmentScene(level, name)),
      ...apartmentUnits.map(apartmentUnit),
    ],
  }
}
