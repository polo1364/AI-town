import { getAsset } from '../assets/manifest'
import { objectVisualBounds } from '../canvas/objectVisualBounds'
import type { HalfGridPoint, MapObject, MapProject, MapScene } from './mapProject'

export const townBuildings = [
  { sceneId: 'cafe-interior', assetId: 'town-cafe', name: '小麥咖啡館', subtitle: '樹蔭露臺與早晨的手沖咖啡', door: { x: 17, y: 24 } },
  { sceneId: 'market-interior', assetId: 'town-market', name: '山谷雜貨鋪', subtitle: '蔬果攤、麵包與日常所需', door: { x: 47, y: 20 } },
  { sceneId: 'library-interior', assetId: 'town-library', name: '森林書屋', subtitle: '花園裡的書屋與窗邊閱讀角', door: { x: 78, y: 24 } },
  { sceneId: 'florist-interior', assetId: 'town-florist', name: '花房工坊', subtitle: '溫室花草與手作的午後', door: { x: 16, y: 56 } },
  { sceneId: 'home-hill', assetId: 'town-home-hill', name: '山坡小屋', subtitle: '菜圃旁的畫室與溫暖臥房', door: { x: 48, y: 60 } },
  { sceneId: 'home-river', assetId: 'town-home-river', name: '溪畔小屋', subtitle: '溪邊庭院、用餐與閱讀的家', door: { x: 79, y: 55 } },
  // 河對岸的新街區：給從外地搬來的居民住。
  { sceneId: 'apartment-lobby', assetId: 'town-apartment-a', name: '晨光大樓', subtitle: '十層樓電梯大樓：一樓大廳，二到十樓每層兩戶', door: { x: 120, y: 30 } },
  { sceneId: 'apartment-b-lobby', assetId: 'town-apartment-b', name: '星光大樓', subtitle: '晨光大樓隔壁的十層樓電梯大樓，每層兩戶', door: { x: 104, y: 30 } },
  { sceneId: 'home-pine', assetId: 'town-home-pine', name: '松林小屋', subtitle: '河對岸松樹下的木屋', door: { x: 122, y: 66 } },
  // 第十輪：鏡湖東岸的警察局與消防局。警察和消防員下班回自己家。
  { sceneId: 'police-station', assetId: 'town-police', name: '湖畔警察局', subtitle: '值勤台、失物招領，巡邏從這裡出發', door: { x: 132, y: 104 } },
  { sceneId: 'fire-station', assetId: 'town-fire-station', name: '湖畔消防局', subtitle: '消防車和裝備隨時待命', door: { x: 128, y: 122 } },
  // 店家擴充：麵包坊和郵局蓋在兩間小屋原本的院子。
  { sceneId: 'bakery-interior', assetId: 'town-bakery', name: '晨光麵包坊', subtitle: '石窯烤的麵包和每天的甜點', door: { x: 73, y: 78 } },
  { sceneId: 'post-office', assetId: 'town-post-office', name: '小鎮郵局', subtitle: '寄信、領包裹，郵差從這裡出發', door: { x: 50, y: 78 } },
] as const

/** 晨光大樓的樓層：一樓是大廳，二到五樓是走廊，每層兩戶。 */
/** 河對岸的兩棟電梯大樓，都是十層樓：一樓大廳，二到十樓每層兩戶。 */
export const TOWERS = [
  { id: 'a', prefix: 'apartment', name: '晨光大樓' },
  { id: 'b', prefix: 'apartment-b', name: '星光大樓' },
] as const
export type TowerId = (typeof TOWERS)[number]['id']
export const TOWER_LEVELS = 10

export interface TowerFloor { sceneId: string; tower: TowerId; towerName: string; level: number; name: string; subtitle: string }
export const apartmentFloors: readonly TowerFloor[] = TOWERS.flatMap((tower) => Array.from({ length: TOWER_LEVELS }, (_, index): TowerFloor => {
  const level = index + 1
  return level === 1
    ? { sceneId: `${tower.prefix}-lobby`, tower: tower.id, towerName: tower.name, level, name: `${tower.name} 1F 大廳`, subtitle: '信箱、管理員櫃台與電梯' }
    : { sceneId: `${tower.prefix}-${level}f`, tower: tower.id, towerName: tower.name, level, name: `${tower.name} ${level}F`,
      subtitle: `${level === TOWER_LEVELS ? '頂樓 ' : ''}${level}01、${level}02 兩戶` }
}))

/** 大樓各戶：走廊上有自己的大門，門後是各自的家。 */
export interface TowerUnit { sceneId: string; floorSceneId: string; tower: TowerId; level: number; side: 'a' | 'b'; number: string; name: string }
export const apartmentUnits: readonly TowerUnit[] = apartmentFloors.filter(({ level }) => level > 1).flatMap(({ sceneId, level, tower, towerName }) =>
  (['a', 'b'] as const).map((side, index) => ({
    sceneId: `${sceneId}-${side}`, floorSceneId: sceneId, tower, level, side, number: `${level}0${index + 1}`,
    name: `${towerName} ${level}0${index + 1} 室`,
  })))

/** 自己的家：兩間小屋和大樓的每一戶。每個家只住一個人，別人要進來得先敲門或按門鈴。 */
export const HOUSE_HOMES = ['home-hill', 'home-river', 'home-pine'] as const
export const homeSceneIds: readonly string[] = [...HOUSE_HOMES, ...apartmentUnits.map(({ sceneId }) => sceneId)]
export const isHomeScene = (sceneId: string) => homeSceneIds.includes(sceneId)
/** 每個住家最多住幾個人：一人一個家。 */
export const homeCapacity: Readonly<Record<string, number>> = Object.fromEntries(homeSceneIds.map((sceneId) => [sceneId, 1]))

/** 大樓裡的場景（大廳、走廊、各戶）。 */
export const isTowerScene = (sceneId: string) => sceneId.startsWith('apartment-')
/** 大樓場景在第幾樓。 */
export const towerLevelOf = (sceneId: string) => apartmentFloors.find(({ sceneId: id }) => id === sceneId)?.level
  ?? apartmentUnits.find(({ sceneId: id }) => id === sceneId)?.level
/** 大樓場景屬於哪一棟。 */
export const towerOf = (sceneId: string): TowerId | undefined => apartmentFloors.find(({ sceneId: id }) => id === sceneId)?.tower
  ?? apartmentUnits.find(({ sceneId: id }) => id === sceneId)?.tower

/** 小鎮的入口：從外地搬來的人從這裡走進小鎮。 */
export const TOWN_GATE_SPAWN = 'town-gate'
/** 噴泉旁的布告欄。 */
export const NOTICE_BOARD_ID = 'plaza-notice-board'

/**
 * 公共腳踏車租借站（像 YouBike）：dock 是借車、還車時站的地方（在路上），站體畫在路的南邊或北邊。
 */
/** 兩座木橋的橋面在哪兩列（半格）：橋的圖上欄杆之間的木板，人站上去腳底剛好踩在木板上。 */
export const BRIDGE_DECK_ROWS: Readonly<Record<'east' | 'south', readonly number[]>> = { east: [36, 37], south: [85, 86] }

export interface BikeStation { id: string; name: string; dock: HalfGridPoint; side: 'north' | 'south' }
export const BIKE_STATIONS: readonly BikeStation[] = [
  { id: 'plaza', name: '噴泉廣場', dock: { x: 60, y: 48 }, side: 'south' },
  { id: 'cafe', name: '咖啡館', dock: { x: 6, y: 40 }, side: 'south' },
  { id: 'library', name: '森林書屋', dock: { x: 84, y: 35 }, side: 'north' },
  { id: 'tower', name: '晨光大樓', dock: { x: 112, y: 38 }, side: 'south' },
  { id: 'pine', name: '松林小屋', dock: { x: 112, y: 70 }, side: 'south' },
  { id: 'lake', name: '鏡湖', dock: { x: 56, y: 96 }, side: 'south' },
  { id: 'market', name: '市集街', dock: { x: 116, y: 90 }, side: 'south' },
  { id: 'civic', name: '湖畔警消', dock: { x: 128, y: 106 }, side: 'south' },
]
/** 每站最多停幾台、一開始有幾台。 */
export const BIKE_DOCKS = 4
export const BIKES_AT_START = 2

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

/**
 * 室內家具原本只有最下面兩排擋路，人會走到吧台檯面、床尾、椅背、櫃子上面（居民畫在家具前面，看起來就是站在家具上）。
 * 這裡把「腳踩下去會落在家具畫面裡」的格子都擋起來：格子中央往內縮 4 像素，腳底在家具圖的範圍內就不能站。
 */
export function blockFurnitureArt(scene: MapScene): MapScene {
  if (scene.kind !== 'indoor') return scene
  for (const piece of scene.objects) {
    if (piece.collision.length === 0 || piece.rotation !== 0) continue
    const art = objectVisualBounds(getAsset(piece.assetId), piece.rotation)
    // 腳的位置是格子的 (x*12+6, y*12+12) 像素；家具圖的範圍以半格為單位。
    const left = Math.floor(art.x - 1 / 6) + 1
    const right = Math.ceil(art.x + art.width - 5 / 6) - 1
    const top = Math.floor(art.y - 2 / 3) + 1
    const bottom = Math.floor(art.y + art.height) - 1
    if (right >= left && bottom >= top) piece.collision.push({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 })
  }
  return scene
}

const SHOP_WALL: Readonly<Record<string, readonly [string, string]>> = {
  'cafe-interior': ['menu-board', '黑板菜單'], 'florist-interior': ['hanging-plants', '吊盆植物'],
  'police-station': ['safety-board', '安全宣導公告板'], 'bakery-interior': ['menu-board', '今日麵包黑板'],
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
    // 吧台靠著牆，後面沒有走道：咖啡師站在吧台前、咖啡機旁邊沖咖啡。
    add('counter', 'town-coffee-counter', '手沖吧台', 4, 4, '沖泡咖啡', { x: 19, y: 9 }, 'up')
    const machine = object(`${sceneId}-machine`, 'town-coffee-machine', '吧台上的咖啡機', 18, 4)
    machine.collision = []
    pieces.push(machine)
    add('pastries', 'town-pastry-case', '甜點展示櫃', 0, 4, '挑選甜點', { x: 5, y: 9 }, 'left')
    add('round-rug', 'town-round-rug', '窗邊雙人桌地毯', 8, 11)
    // 兩張桌子各有自己的位子（站在桌子後面、面向桌面）。
    add('table-a', 'town-dining-table', '窗邊雙人桌', 9, 12, '喝咖啡', { x: 11, y: 11 }, 'down')
    add('chair-a1', 'town-cafe-chair', '窗邊桌椅', 9, 17)
    add('chair-a2', 'town-cafe-chair', '窗邊桌椅', 11, 17)
    add('table-b', 'town-dining-table', '中央雙人桌', 19, 12, '喝咖啡', { x: 21, y: 11 }, 'down')
    add('chair-b1', 'town-cafe-chair', '中央桌椅', 19, 17)
    add('chair-b2', 'town-cafe-chair', '中央桌椅', 21, 17)
    add('sofa', 'town-couch', '窗邊沙發', 0, 15, '休息', { x: 8, y: 16 }, 'left')
    add('beans', 'town-shop-bean-shelf', '咖啡豆與手沖壺層架', 24, 14, '挑一包咖啡豆', { x: 25, y: 18 }, 'up')
    add('pendant-a', 'town-pendant', '窗邊桌上吊燈', 10, 9)
    add('pendant-b', 'town-pendant', '中央桌上吊燈', 20, 9)
  } else if (sceneId === 'market-interior') {
    add('shelf-left', 'town-grocery-shelf', '蔬果與乾貨貨架', 0, 4, '整理貨架', { x: 7, y: 10 })
    add('shelf-right', 'town-grocery-shelf', '麵包與果醬貨架', 22, 4, '採買食材', { x: 19, y: 10 })
    add('shelf-back', 'town-grocery-shelf', '日用品貨架', 10, 4)
    add('cashier', 'town-shop-cash-register', '靠門收銀櫃台', 11, 14, '招呼客人、結帳', { x: 16, y: 16 })
    add('produce', 'town-shop-produce-bins', '當季蔬果箱', 0, 15, '挑蔬菜水果', { x: 3, y: 19 }, 'up')
    add('fridge', 'town-shop-drink-fridge', '飲料牛奶冰櫃', 6, 15, '拿一瓶牛奶', { x: 8, y: 19 }, 'up')
    add('plant', 'town-room-plant', '門邊盆栽', 22, 14)
  } else if (sceneId === 'library-interior') {
    add('books-left', 'town-bookcase', '小說書架', 0, 4)
    add('books-back', 'town-bookcase', '自然書架', 9, 4)
    add('books-right', 'town-bookcase', '旅行書架', 22, 4)
    add('desk', 'town-shop-checkout-desk', '借還書櫃台', 8, 12, '整理圖書、借還書', { x: 14, y: 13 }, 'left')
    add('globe', 'town-shop-globe-stand', '旅行書旁的地球儀', 24, 12, '轉地球儀找地方', { x: 23, y: 16 }, 'up')
    add('magazines', 'town-shop-magazine-rack', '雜誌繪本架', 5, 12, '翻雜誌和繪本閱讀', { x: 6, y: 16 }, 'up')
    add('chair', 'town-cafe-chair', '閱讀桌椅', 9, 15)
    add('sofa', 'town-couch', '閱讀角沙發', 17, 15, '安靜休息', { x: 15, y: 17 }, 'right')
    add('rug', 'town-rug', '閱讀角地毯', 16, 14)
    add('plant', 'town-room-plant', '窗邊植物', 0, 14)
  } else if (sceneId === 'florist-interior') {
    add('workbench', 'town-flower-workbench', '花藝工作檯', 1, 4, '照顧花草', { x: 6, y: 10 }, 'left')
    add('buckets', 'town-shop-flower-buckets', '鮮花桶架', 22, 6, '挑選鮮花', { x: 24, y: 10 }, 'up')
    add('pack-table', 'town-shop-wrapping-table', '包花工作台', 9, 12, '製作花束', { x: 8, y: 13 }, 'right')
    add('pots', 'town-sideboard', '花瓶與緞帶', 0, 14)
    add('flowers', 'town-flowerbed', '窗邊花台', 10, 4)
    add('plant-left', 'town-room-plant', '蕨葉盆栽', 16, 4)
    add('plant-right', 'town-room-plant', '綠植盆栽', 22, 14)
  } else if (sceneId === 'home-hill') {
    add('bed', 'town-bed', '靠牆拼布床', 0, 3, '休息', { x: 6, y: 8 }, 'left')
    add('kitchen', 'town-kitchen', '沿牆流理台', 17, 3, '準備晚餐', { x: 15, y: 8 }, 'right')
    add('easel', 'town-easel', '廣場的畫架', 0, 9, '作畫', { x: 5, y: 14 }, 'left')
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
  } else if (sceneId === 'police-station') {
    add('lockers', 'town-shop-police-lockers', '警員置物櫃', 0, 6, '換上制服', { x: 6, y: 9 }, 'left')
    add('files', 'town-bookcase', '案件檔案櫃', 9, 4)
    add('lost-found', 'town-grocery-shelf', '失物招領架', 22, 4, '整理失物招領', { x: 19, y: 10 })
    add('desk', 'town-shop-police-desk', '值勤櫃台', 8, 12, '在值勤台寫報告', { x: 14, y: 13 }, 'left')
    add('chair', 'town-cafe-chair', '值勤台座椅', 9, 15)
    add('bench', 'town-shop-waiting-bench', '報案等候長椅', 18, 16, '在等候區休息', { x: 17, y: 17 }, 'right')
    add('plant', 'town-room-plant', '門邊盆栽', 0, 14)
  } else if (sceneId === 'fire-station') {
    add('hoses', 'town-shop-hose-reel', '消防水帶架', 0, 6, '捲好消防水帶', { x: 5, y: 9 }, 'left')
    add('kitchen', 'town-kitchen', '消防局廚房', 17, 3, '準備晚餐', { x: 15, y: 8 }, 'right')
    add('dining', 'town-dining-table', '值班大餐桌', 9, 9, '用餐', { x: 12, y: 15 }, 'up')
    add('chair-a', 'town-cafe-chair', '餐椅', 7, 10)
    add('chair-b', 'town-cafe-chair', '餐椅', 16, 10)
    add('gear', 'town-shop-gear-rack', '消防衣帽架', 0, 15, '檢查消防裝備', { x: 5, y: 16 }, 'left')
    add('plant', 'town-room-plant', '角落盆栽', 22, 14)
  } else if (sceneId === 'bakery-interior') {
    add('oven', 'town-shop-bakery-oven', '石窯烤爐', 0, 5, '烤麵包和甜點', { x: 6, y: 8 }, 'left')
    add('dough', 'town-shop-dough-table', '揉麵台', 8, 6, '揉麵團、做甜點', { x: 10, y: 10 }, 'up')
    add('bread', 'town-shop-bread-shelf', '麵包陳列架', 22, 6, '挑選麵包', { x: 24, y: 10 }, 'up')
    add('counter', 'town-shop-bakery-counter', '麵包坊結帳櫃台', 16, 12, '招呼客人、包麵包', { x: 19, y: 16 }, 'up')
    add('pastries', 'town-pastry-case', '甜點展示櫃', 0, 13, '挑選甜點', { x: 5, y: 16 }, 'left')
    add('plant', 'town-room-plant', '門邊盆栽', 23, 15)
  } else if (sceneId === 'post-office') {
    add('sorting', 'town-shop-sorting-cabinet', '信件分揀櫃', 0, 6, '分揀今天的信件', { x: 6, y: 8 }, 'left')
    add('counter', 'town-shop-post-counter', '郵局櫃台', 10, 6, '寄信、領包裹', { x: 13, y: 10 }, 'up')
    add('parcels', 'town-shop-parcel-shelf', '包裹架', 22, 6, '整理包裹', { x: 21, y: 10 }, 'up')
    add('post-box', 'town-shop-post-box', '室內投信箱', 2, 14, '投寄明信片', { x: 6, y: 16 }, 'left')
    add('bench', 'town-shop-waiting-bench', '候位長椅', 19, 16, '排隊等叫號', { x: 18, y: 17 }, 'right')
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
  // 店家右邊的牆掛著店裡的東西（菜單、吊盆、宣導公告），其他地方是窗。
  const wallPiece = SHOP_WALL[sceneId]
  if (wallPiece) add('wall-right', `town-shop-${wallPiece[0]}`, wallPiece[1], halfWidth - 8, 2)
  else add('window-right', 'town-window', '右側窗', halfWidth - 10, 0)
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
function apartmentScene({ sceneId, level, name, tower, towerName }: TowerFloor): MapScene {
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
  const others = apartmentFloors.filter((floor) => floor.tower === tower && floor.level !== level)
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
    add('wall-art', 'town-wall-art', `${towerName}落成紀念畫`, 17, 0)
    add('sofa', 'town-couch', '大廳等候沙發', 1, 11, '休息', { x: 9, y: 13 }, 'left')
    // 星光大樓的大廳多一張候位長椅，兩棟大廳看得出不同。
    if (tower === 'b') add('bench', 'town-shop-waiting-bench', '門邊的長椅', 19, 15, '等人下樓', { x: 18, y: 16 }, 'right')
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
    if (level === TOWER_LEVELS) add('window', 'town-window', '頂樓天窗', 17, 0)
    else add('wall-art', 'town-wall-art', `${level} 樓的樓層畫`, 18, 0)
  }
  return {
    id: sceneId, name, kind: 'indoor', width, height,
    tileLayers: [{ id: 'terrain', name: '地板與牆面', tiles: floorTiles(width, height) }], objects: paintOrder(pieces),
    spawnPoints, portals,
  }
}

/** 晨光大樓的一戶：大門在下面，出去就是走廊。A 戶和 B 戶的擺設左右相反。 */
function apartmentUnit(unit: TowerUnit): MapScene {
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
  // 樓層多了，小東西四層一輪；星光大樓的錯開一層，兩棟同樓層的家不會一模一樣。
  extras[2 + ((unit.level - 2 + (unit.tower === 'b' ? 1 : 0)) % 4)]?.()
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

/** 鏡湖的中心與半徑（以格為單位）：地形和湖上划船的路線都用它。 */
export const LAKE = { x: 46, y: 55, rx: 11.5, ry: 6.2 } as const

/** 南邊新區域的地形與擺設：西南松風山、中間鏡湖、東南市集街。 */
function buildSouth(outdoor: MapScene, tiles: Record<string, string>, riverCenter: (y: number) => number) {
  const top = OLD_TOWN_HEIGHT
  // 不用亂數也有自然的邊緣：用座標算出固定的雜訊。
  const noise = (x: number, y: number) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n) }
  const lake = (x: number, y: number) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2
  // 溪流從北邊流下來，在 y=48 左右注入鏡湖。
  const streamAt = (x: number, y: number) => y < 50 && x >= riverCenter(y) - 2 && x <= riverCenter(y) + 1
  for (let y = top; y < TOWN_HEIGHT; y += 1) for (let x = 0; x < TOWN_WIDTH; x += 1) {
    const ring = lake(x, y)
    const forest = x + (noise(x, y) - 0.5) * 3 < 21 - Math.max(0, 44 - y) * 1.5 && y >= top + 1
    // 湖邊一整圈沙灘就是環湖步道（畫面上邊緣會鬆弛成平滑的橢圓），把棧橋、野餐草地、長椅和警消局串起來。
    tiles[`${x},${y}`] = ring <= 1 || streamAt(x, y) ? 'town-water'
      : ring <= 1.9 ? 'town-sand'
        : forest ? 'town-forest-floor' : 'town-grass'
  }
  const path = (left: number, topY: number, width: number, height: number) => {
    for (let y = topY; y < topY + height; y += 1) for (let x = left; x < left + width; x += 1) {
      if (tiles[`${x},${y}`] !== 'town-water') tiles[`${x},${y}`] = 'town-path'
    }
  }
  // 西邊：從花房旁的小路往南，接上松風山步道，彎彎曲曲爬到西南角的山頂。
  path(1, 28, 4, 2); path(1, 28, 2, 14)
  path(1, 41, 10, 2); path(9, 43, 2, 6); path(4, 48, 7, 2); path(4, 50, 2, 6); path(4, 55, 8, 2); path(10, 57, 2, 4); path(5, 60, 7, 2)
  // 中間：小鎮的南北大路一路往南，到湖畔草地與野餐區，再沿著湖的西岸繞。
  // 往北接回舊城的路（山坡小屋東邊那條），往東接木橋，往南接環湖步道。
  path(30, 28, 2, 14); path(22, 41, 19, 2); path(22, 43, 2, 6); path(24, 47, 16, 2)
  // 東邊：新街區的小路往南到市集街，市集街東西向。
  path(52, 36, 2, 7); path(51, 43, 19, 3)
  // 新木橋：從湖畔草地跨過溪流到市集街。
  for (let y = 41; y <= 43; y += 1) for (let x = 40; x < 52; x += 1) {
    tiles[`${x},${y}`] = streamAt(x, y) ? 'town-water' : 'town-path'
  }
  const add = (id: string, assetId: string, name: string, x: number, y: number, action?: string, standAt?: HalfGridPoint, facing: 'up' | 'down' | 'left' | 'right' = 'up') =>
    outdoor.objects.push(object(id, assetId, name, x, y, action, standAt, facing))
  add('south-bridge', 'town-bridge', '鏡湖北邊的木橋', (riverCenter(42) - 4) * 2, 82)
  // 松風山：步道口、松樹、岩石，山頂有觀景台。
  add('trail-arch', 'town-trail-arch', '松風山步道口', 1, 76)
  add('trail-sign', 'town-signpost', '松風山步道：往山頂', 8, 78)
  add('summit-lookout', 'town-lookout', '松風山觀景台', 10, 112, '在山頂觀景台看風景', { x: 14, y: 119 }, 'up')
  add('summit-bench', 'town-boulder', '山頂的大石頭', 2, 118, '坐在山頂岩石上看風景', { x: 4, y: 123 }, 'up')
  for (const [index, x, y] of [[0, 14, 80], [1, 26, 82], [2, 0, 90], [3, 26, 92], [4, 14, 96], [5, 30, 98], [6, 0, 102], [7, 22, 104], [8, 30, 110], [9, 24, 116], [10, 34, 84], [11, 36, 116], [12, 0, 84]]) {
    add(`pine-${index}`, 'town-pine', '松風山的松樹', x, y)
  }
  for (const [index, x, y] of [[0, 21, 88], [1, 7, 100], [2, 14, 106], [3, 26, 124], [4, 32, 104]]) add(`rock-${index}`, 'town-boulder', '青苔岩石', x, y)
  // 鏡湖：北岸棧橋可以釣魚，西岸有野餐草地，湖上有小木船。
  add('lake-pier', 'town-pier', '鏡湖釣魚棧橋', 76, 96, '在鏡湖棧橋上釣魚', { x: 78, y: 103 }, 'down')
  add('lake-rock-fishing', 'town-boulder', '湖東的釣魚岩', 112, 108, '坐在湖邊岩石上釣魚', { x: 117, y: 110 }, 'left')
  add('lake-rowboat', 'town-rowboat', '湖上的小木船', 84, 118)
  add('lake-rowboat-east', 'town-rowboat', '湖東的小木船', 108, 106)
  // 西岸的租船處：兩艘綁在岸邊的小木船，居民可以划出去遊湖。
  add('lake-boat-rental', 'town-rowboat', '西岸租船處的小木船', 70, 108, '划船遊鏡湖', { x: 67, y: 110 }, 'right')
  add('lake-boat-rental-2', 'town-rowboat', '西岸租船處的小木船', 72, 113)
  add('picnic-a', 'town-picnic', '湖畔野餐墊', 46, 104, '在鏡湖邊野餐', { x: 50, y: 108 }, 'up')
  add('picnic-b', 'town-picnic', '湖畔野餐墊', 46, 116, '在湖畔草地野餐', { x: 50, y: 120 }, 'up')
  add('lake-bench-west', 'town-bench', '湖畔長椅', 52, 92, '在湖邊長椅看湖景', { x: 55, y: 97 }, 'up')
  add('lake-bench-south', 'town-bench', '湖東南岸的長椅', 112, 122, '沿著湖邊散步，坐下來看湖', { x: 115, y: 121 }, 'up')
  for (const [index, x, y] of [[0, 66, 112], [1, 112, 98], [2, 72, 122], [3, 110, 120]]) add(`reeds-${index}`, 'town-reeds', '湖邊蘆葦', x, y)
  for (const [index, x, y] of [[0, 58, 86], [3, 38, 117]]) add(`south-tree-${index}`, 'town-tree', '湖畔大樹', x, y)
  // 市集街：手作攤、小吃車和蔬果攤。
  add('market-street-sign', 'town-signpost', '晨光市集街', 99, 92)
  add('street-craft', 'town-craft-stall', '手作市集攤', 106, 78, '逛手作攤，挑小東西', { x: 110, y: 87 }, 'up')
  add('street-snack', 'town-snack-cart', '小吃推車', 118, 80, '在小吃推車買小吃', { x: 121, y: 87 }, 'up')
  add('street-produce', 'town-market-stall', '週末蔬果攤', 126, 78, '逛蔬果攤挑當季水果', { x: 130, y: 87 }, 'up')
  add('street-flowers', 'town-market-stall', '花束與果醬攤', 95, 78, '逛花束與果醬攤', { x: 99, y: 87 }, 'up')
  add('street-bench', 'town-bench', '市集街長椅', 108, 94, '在市集街長椅吃小吃', { x: 111, y: 99 }, 'up')
  for (const [index, x, y] of [[0, 104, 92], [1, 136, 88]]) add(`street-lamp-${index}`, 'town-street-lamp', '市集街路燈', x, y)
  for (const [index, x, y] of [[0, 23, 88], [1, 60, 104]]) add(`south-lamp-${index}`, 'town-street-lamp', '湖畔路燈', x, y)
  // 公共腳踏車租借站：站體在路邊草地上，借還車的地方（dock）在路上。
  for (const station of BIKE_STATIONS) {
    const { dock, side } = station
    add(`bike-station-${station.id}`, 'town-bike-station', `${station.name}租借站`, dock.x - 4, side === 'south' ? dock.y + 2 : dock.y - 5)
  }
  // 東橋邊的交通工具維修站：維修師在門口修腳踏車，平常也在這裡保養。
  add('repair-station', 'town-repair-station', '交通工具維修站', 122, 42, '在維修站修理腳踏車', { x: 127, y: 39 }, 'down')
  // 警察局與消防局門前：巡邏腳踏車和消防栓（警車和消防車會開出去，另外畫）。
  add('police-bike', 'town-police-bike', '巡邏腳踏車', 136, 104)
  add('fire-hydrant', 'town-hydrant', '消防栓', 138, 124)
  add('civic-sign', 'town-signpost', '往警察局、消防局', 117, 93)
  path(60, 46, 2, 17); path(62, 52, 5, 2); path(62, 61, 4, 2)
  // 新區域的水（溪流下游與鏡湖）用一個看不見的碰撞物件擋住；木橋和棧橋底下可以走。
  const water = object('lake-boundary', 'town-water', '鏡湖與下游溪流', 0, 0)
  water.visible = false
  water.locked = true
  water.collision = []
  const walkableWater = (x: number, y: number) => (y >= 41 && y <= 43) || (x >= 38 && x <= 40 && y >= 48 && y <= 52)
  for (let y = top; y < TOWN_HEIGHT; y += 1) {
    let start = -1
    for (let x = 0; x <= TOWN_WIDTH; x += 1) {
      const blocked = x < TOWN_WIDTH && tiles[`${x},${y}`] === 'town-water' && !walkableWater(x, y)
      if (blocked && start < 0) start = x
      if (!blocked && start >= 0) { water.collision.push({ x: start * 2, y: y * 2, width: (x - start) * 2, height: 2 }); start = -1 }
    }
  }
  // 木橋只有中間的橋面能走（欄杆內）：橋下溪流其他幾列擋起來，人和腳踏車都走在橋面上。
  for (let y = 41; y <= 43; y += 1) for (let x = 0; x < TOWN_WIDTH; x += 1) {
    if (tiles[`${x},${y}`] !== 'town-water') continue
    for (const row of [y * 2, y * 2 + 1]) if (!BRIDGE_DECK_ROWS.south.includes(row)) water.collision.push({ x: x * 2, y: row, width: 2, height: 1 })
  }
  outdoor.objects.push(water)
}

/** A separate starting town. The legacy cafe factory and imported project data remain intact. */
/** 第六輪往東擴建：河對岸多了新街區（原本 52 格寬）。 */
export const TOWN_WIDTH = 70
/** 第十輪往南延伸：原本的小鎮是 39 格高，南邊多了松風山、鏡湖與市集街。 */
export const OLD_TOWN_HEIGHT = 39
export const TOWN_HEIGHT = 66

/** 南邊新區域的休閒地點：居民臨時起意去玩的地方（動作字詞要對得上物件的互動）。 */
export const leisureSpots = [
  { id: 'hike', action: '爬松風山到山頂看風景', words: ['看風景'], minutes: [70, 100], outdoorOnly: true },
  { id: 'fish', action: '去鏡湖釣魚', words: ['釣魚'], minutes: [50, 80], outdoorOnly: true },
  { id: 'shop', action: '去市集街逛逛', words: ['逛', '小吃'], minutes: [30, 50], outdoorOnly: true },
  { id: 'picnic', action: '在鏡湖邊野餐', words: ['野餐'], minutes: [40, 60], outdoorOnly: true },
  { id: 'stroll', action: '沿著鏡湖散步', words: ['湖邊'], minutes: [25, 40], outdoorOnly: true },
  { id: 'row', action: '去鏡湖划船', words: ['划船'], minutes: [40, 70], outdoorOnly: true },
] as const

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
  // 書屋前的路只到書屋門口，不一路鋪到河裡。
  pave(30, 9, 10, 2)
  pave(4, 28, 17, 2)
  pave(30, 28, 12, 2)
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
  paveEast(52, 20, 2, 15)
  paveEast(52, 34, 10, 2)
  // 松林小屋門口接上小路。
  paveEast(60, 33, 2, 1)
  const outdoor: MapScene = {
    id: 'town-square', name: '晨光小鎮', kind: 'outdoor', width: TOWN_WIDTH, height: TOWN_HEIGHT,
    tileLayers: [{ id: 'terrain', name: '街道、綠地與溪流', tiles }], objects: [], portals: [],
    spawnPoints: [{ id: 'town-spawn', position: { x: 65, y: 55 } }, { id: TOWN_GATE_SPAWN, position: { x: TOWN_WIDTH * 2 - 2, y: 37 } }],
  }
  for (const building of townBuildings) {
    outdoor.objects.push(object(`house-${building.sceneId}`, building.assetId, building.name, building.door.x, building.door.y))
    outdoor.portals.push({ id: `house-${building.sceneId}`, position: { ...building.door }, targetSceneId: building.sceneId, targetSpawnId: `${building.sceneId}-entry` })
    outdoor.spawnPoints.push({
      id: `${building.sceneId}-outside`,
      position: { x: building.door.x, y: building.door.y + 2 },
    })
  }
  const decorate = (id: string, assetId: string, name: string, x: number, y: number) => outdoor.objects.push(object(id, assetId, name, x, y))
  const fence = (id: string, x: number, y: number, rotation: 0 | 90 = 0) => {
    const segment = object(id, 'town-fence', '小院木圍籬', x, y)
    segment.collision = []
    segment.rotation = rotation
    outdoor.objects.push(segment)
  }
  // 一段圍籬寬 6、每 5 接一段（頭尾的柱子重疊）；側邊的圍籬佔 left～left+3、每段長 6。
  const fenceRow = (id: string, xs: readonly number[], y: number) => { for (const x of xs) fence(`${id}-${x}`, x, y) }
  const fenceSide = (id: string, left: number, ys: readonly number[]) => { for (const y of ys) fence(`${id}-${y}`, left + 3, y, 90) }
  decorate('town-bridge-east', 'town-bridge', '溪流木橋', 84, 33)
  outdoor.objects.push(object('plaza-fountain', 'town-fountain', '晨光噴泉', 47, 37, '欣賞噴泉', { x: 46, y: 43 }))
  // 噴泉旁的布告欄：玩家在這裡貼公告；居民路過或停下來看，就會知道上面寫了什麼。
  outdoor.objects.push(object(NOTICE_BOARD_ID, 'town-notice-board', '小鎮布告欄', 40, 39, '看布告欄', { x: 42, y: 45 }))
  outdoor.objects.push(object('plaza-bench-west', 'town-bench', '廣場長椅', 36, 25, '在廣場休息', { x: 38, y: 31 }))
  outdoor.objects.push(object('plaza-bench-east', 'town-bench', '廣場長椅', 54, 25, '在廣場歇腳', { x: 56, y: 31 }))
  for (const [index, x, y] of [[0, 1, 1], [1, 12, 0], [2, 33, 1], [3, 73, 1], [5, 1, 28], [6, 7, 69], [7, 20, 69], [8, 70, 86], [9, 96, 66], [10, 1, 12], [11, 32, 4], [12, 64, 2], [14, 2, 48], [15, 112, 46]]) {
    outdoor.objects.push(object(`tree-${index}`, 'town-tree', '街區樹木', x, y))
  }
  for (let index = 0; index < 6; index += 1) {
    const building = townBuildings[index]
    if (index === 3) continue
    // 店家的花圃擺在門邊的草地上，不擋住門前的路；住家的擺在屋前或院子裡。
    const [flowerX, flowerY] = index === 5 ? [70, 66] : index === 4 ? [building.door.x - 7, building.door.y + 1] : [building.door.x + (index === 2 ? -15 : 9), building.door.y + 2]
    decorate(`flowers-${index}`, 'town-flowerbed', '門前花圃', flowerX, flowerY)
    if (index >= 4) decorate(`mailbox-${index}`, 'town-mailbox', '門邊信箱', building.door.x + 6, building.door.y)
  }
  // 兩間小屋原本的院子改蓋了郵局和麵包坊；山坡小屋留下西邊一小塊菜園。
  fenceRow('hill-fence-n', [30, 35], 64)
  fenceSide('hill-fence-w', 30, [64, 69])
  for (const [index, x, y] of [[0, 14, 38], [1, 34, 38], [2, 80, 38], [3, 98, 38], [4, 57, 82], [5, 56, 49], [6, 100, 56]]) decorate(`lamp-${index}`, 'town-street-lamp', '沿街路燈', x, y)
  for (const [index, x, y] of [[0, 6, 8], [1, 25, 5], [2, 65, 5], [3, 96, 4], [4, 13, 67], [5, 36, 82], [6, 72, 71], [7, 84, 62], [8, 91, 68], [9, 13, 73]]) decorate(`shrub-${index}`, 'town-shrub', '花葉灌叢', x, y)
  decorate('market-stall-a', 'town-market-stall', '今日蔬果', 62, 32)
  decorate('market-stall-b', 'town-market-stall', '麵包與花束', 72, 32)
  decorate('market-crates', 'town-crates', '送到店前的新鮮食材', 43, 22)
  decorate('plaza-sign', 'town-signpost', '晨光街口', 53, 35)
  decorate('south-sign', 'town-signpost', '南街路牌', 56, 55)
  decorate('florist-garden-a', 'town-garden-bed', '花房育苗圃', 9, 62)
  decorate('florist-garden-b', 'town-garden-bed', '花房花床', 19, 62)
  decorate('hill-vegetables', 'town-garden-bed', '家中的蔬菜田', 35, 68)
  decorate('hill-crates', 'town-crates', '收成的菜籃', 34, 74)
  // 河對岸新街區的布置。
  decorate('gate-sign', 'town-signpost', '小鎮入口：歡迎來到晨光小鎮', 132, 28)
  outdoor.objects.push(object('river-fishing-spot', 'town-crates', '溪畔漁具箱', 101, 50, '在溪邊釣魚', { x: 99, y: 52 }, 'left'))
  for (const [index, x, y] of [[1, 132, 2], [3, 106, 60], [4, 133, 62]]) {
    outdoor.objects.push(object(`east-tree-${index}`, 'town-tree', '對岸的松樹', x, y))
  }
  for (const [index, x, y] of [[0, 110, 38], [1, 130, 38], [2, 109, 73]]) decorate(`east-lamp-${index}`, 'town-street-lamp', '新街區路燈', x, y)
  decorate('apartment-flowers-a', 'town-flowerbed', '大樓門前花圃', 108, 31)
  decorate('apartment-flowers-b', 'town-flowerbed', '大樓門前花圃', 126, 31)
  decorate('apartment-bench', 'town-bench', '大樓前的長椅', 134, 30)
  decorate('pine-mailbox', 'town-mailbox', '松林小屋信箱', 128, 66)
  decorate('pine-garden', 'town-garden-bed', '松林小屋菜圃', 113, 74)
  decorate('east-shrub-0', 'town-shrub', '花葉灌叢', 114, 4)
  decorate('east-shrub-1', 'town-shrub', '花葉灌叢', 132, 52)
  buildSouth(outdoor, tiles, riverCenter)
  // 郵局和麵包坊門口鋪一小段路，接到南邊的大路。
  for (const [left, top] of [[24, 39], [36, 39]]) for (let y = top; y < top + 2; y += 1) for (let x = left; x < left + 2; x += 1) tiles[`${x},${y}`] = 'town-path'
  // The river is painted with terrain tiles; a hidden collider keeps routes on land.
  const river = object('river-boundary', 'town-water', '溪流邊界', 94, 0)
  river.visible = false
  river.locked = true
  // 碰撞框是相對於物件位置的（走路格子會再加上 river.position），所以要扣掉物件自己的位置，不然整條河都能走。
  // 木橋只有橋面那兩列能走（欄杆內）。
  river.collision = Array.from({ length: 78 }, (_, row) => ({ x: (riverCenter(Math.floor(row / 2)) - 2) * 2 - river.position.x, y: row - river.position.y, width: 8, height: 1 }))
    .filter((rect) => !BRIDGE_DECK_ROWS.east.includes(rect.y + river.position.y))
  outdoor.objects.push(river)
  paintOrder(outdoor.objects)
  return {
    schemaVersion: 1, projectId, name: '晨光小鎮', gridSize: 24, assetPackIds: ['morning-town-v1', 'original-cafe-v1'],
    scenes: [
      outdoor,
      ...[
        ...townBuildings.filter(({ sceneId }) => !isTowerScene(sceneId)).map(({ sceneId, name }) => interior(sceneId, name)),
        ...apartmentFloors.map(apartmentScene),
        ...apartmentUnits.map(apartmentUnit),
      ].map(blockFurnitureArt),
    ],
  }
}
