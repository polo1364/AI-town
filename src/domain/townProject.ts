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
  { id: 'plaza', name: '噴泉廣場', dock: { x: 64, y: 48 }, side: 'south' },
  { id: 'cafe', name: '咖啡館', dock: { x: 22, y: 36 }, side: 'north' },
  { id: 'library', name: '森林書屋', dock: { x: 84, y: 34 }, side: 'north' },
  { id: 'tower', name: '晨光大樓', dock: { x: 105, y: 39 }, side: 'south' },
  { id: 'pine', name: '松林小屋', dock: { x: 118, y: 69 }, side: 'south' },
  { id: 'lake', name: '鏡湖', dock: { x: 55, y: 96 }, side: 'south' },
  { id: 'market', name: '市集街', dock: { x: 113, y: 90 }, side: 'south' },
  { id: 'civic', name: '湖畔警消', dock: { x: 125, y: 124 }, side: 'south' },
  { id: 'north', name: '北街', dock: { x: 39, y: 21 }, side: 'south' },
  { id: 'post', name: '郵局', dock: { x: 51, y: 85 }, side: 'south' },
  { id: 'shore', name: '南岸', dock: { x: 82, y: 145 }, side: 'south' },
  { id: 'theatre', name: '劇場', dock: { x: 152, y: 39 }, side: 'south' },
  { id: 'bazaar', name: '夜市', dock: { x: 171, y: 90 }, side: 'south' },
  { id: 'arena', name: '運動場', dock: { x: 153, y: 131 }, side: 'south' },
]
/** 站體上四根車柱的水平位置（占圖寬的比例），由停車和維修共用。 */
export const BIKE_POSTS = [0.37, 0.53, 0.7, 0.86] as const
export const BIKE_DOCKS = BIKE_POSTS.length
export const BIKES_AT_START = 2

function object(
  id: string, assetId: string, name: string, x: number, y: number,
  action?: string, standAt?: HalfGridPoint,
  facing: 'up' | 'down' | 'left' | 'right' = 'up',
): MapObject {
  return {
    id, assetId, name, position: { x, y }, layerId: 'objects', visible: true, locked: false,
    collision: ON_COUNTER.has(assetId) ? [] : getAsset(assetId).defaultCollision.map((rect) => ({ ...rect })), rotation: 0,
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
  // 放在櫃台上的東西（咖啡機）：畫在底下那張櫃台的後面一點點。
  const base = new Map<MapObject, number>()
  for (const item of objects) {
    if (!ON_COUNTER.has(item.assetId)) continue
    const foot = { x: item.position.x + getAsset(item.assetId).sizeInHalfGrid.width / 2, y: bottom(item) }
    const under = objects.find((other) => other !== item && !ON_COUNTER.has(other.assetId) && !floor(other) && other.collision.length > 0 && (() => {
      const art = objectVisualBounds(getAsset(other.assetId), other.rotation)
      const x = other.position.x + art.x
      const y = other.position.y + art.y
      return foot.x > x && foot.x < x + art.width && foot.y > y && foot.y <= y + art.height
    })())
    if (under) base.set(item, bottom(under) + 0.01)
  }
  const key = (item: MapObject) => base.get(item) ?? bottom(item)
  return objects.sort((a, b) => Number(floor(b)) - Number(floor(a)) || key(a) - key(b))
}

/** 放在櫃台上的東西：不另外擋路（櫃台已經擋了），櫃台後面的走道照樣能站人。 */
export const ON_COUNTER: ReadonlySet<string> = new Set(['town-coffee-machine', 'town-shop-bakery-scale'])

/**
 * 櫃台的檯面（從圖的上緣往下幾個半格）：店員站在櫃台後面時腳落在這裡，下半身被櫃台擋住，看起來就是站在櫃台後。
 * 櫃台要離牆一點，後面留走道。
 */
export const COUNTER_TOP: Readonly<Record<string, number>> = {
  'town-coffee-counter': 1.2,
  'town-shop-cash-register': 2.4,
  'town-shop-bakery-counter': 2,
  'town-shop-post-counter': 2,
  'town-shop-checkout-desk': 2,
  'town-shop-police-desk': 2,
  'town-lobby-counter': 1.6,
  'town-pastry-case': 1.2,
  'town-shop-wrapping-table': 2.4,
}

/**
 * 室內家具原本只有最下面兩排擋路，人會走到吧台檯面、床尾、椅背、櫃子上面（居民畫在家具前面，看起來就是站在家具上）。
 * 這裡把「腳踩下去會落在家具畫面裡」的格子都擋起來：格子中央往內縮 4 像素，腳底在家具圖的範圍內就不能站。
 */
export function blockFurnitureArt(scene: MapScene): MapScene {
  if (scene.kind !== 'indoor') return scene
  for (const piece of scene.objects) {
    if (piece.collision.length === 0 || piece.rotation !== 0 || ON_COUNTER.has(piece.assetId)) continue
    const art = objectVisualBounds(getAsset(piece.assetId), piece.rotation)
    // 腳的位置是格子的 (x*12+6, y*12+12) 像素；家具圖的範圍以半格為單位。
    const left = Math.floor(art.x - 1 / 6) + 1
    const right = Math.ceil(art.x + art.width - 5 / 6) - 1
    const top = Math.floor(art.y + (COUNTER_TOP[piece.assetId] ?? 0) - 2 / 3) + 1
    const bottom = Math.floor(art.y + art.height) - 1
    if (right >= left && bottom >= top) piece.collision.push({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 })
  }
  return scene
}

const SHOP_WALL: Readonly<Record<string, readonly [string, string]>> = {
  'cafe-interior': ['menu-board', '黑板菜單'], 'florist-interior': ['hanging-plants', '吊盆植物'],
  'police-station': ['safety-board', '安全宣導公告板'], 'bakery-interior': ['menu-board', '今日麵包黑板'],
}

/** 小屋與大樓每一戶的大小（格）：放得下臥室、客廳、餐桌和廚房。 */
export const HOUSE_SIZE = { width: 16, height: 11 } as const
export const UNIT_SIZE = { width: 15, height: 10 } as const
/** 比較大的店（格）。 */
export const SHOP_SIZE: Readonly<Record<string, { width: number; height: number }>> = {
  'cafe-interior': { width: 16, height: 12 },
}

// 一樓右側另留三格給樓梯，原本的門、家具和存檔中的居民座標都不移動。
const STAIR_WIDTH = 3
function interior(sceneId: string, name: string): MapScene[] {
  const residential = sceneId === 'home-hill' || sceneId === 'home-river' || sceneId === 'home-pine'
  const size = residential ? HOUSE_SIZE : SHOP_SIZE[sceneId] ?? { width: 14, height: 11 }
  const { width, height } = size
  const halfWidth = width * 2
  const halfHeight = height * 2
  const tiles = floorTiles(width + STAIR_WIDTH, height)
  const pieces: MapObject[] = []
  const add = (
    id: string, assetId: string, label: string, x: number, y: number,
    action?: string, standAt?: HalfGridPoint, facing: 'up' | 'down' | 'left' | 'right' = 'up',
  ) => {
    const piece = object(`${sceneId}-${id}`, assetId, label, x, y, action, standAt, facing)
    pieces.push(piece)
  }

  if (sceneId === 'cafe-interior') {
    // 後面是吧台區：靠牆的咖啡豆架，吧台離牆留一條走道讓店員站在後面沖咖啡、結帳；吧台和收銀台中間留個口進出。
    add('beans', 'town-shop-bean-shelf', '咖啡豆與手沖壺層架', 10, 3, '整理吧台', { x: 11, y: 6 }, 'up')
    add('counter', 'town-coffee-counter', '手沖吧台', 1, 7, '沖泡咖啡', { x: 13, y: 7 }, 'down')
    add('machine', 'town-coffee-machine', '吧台上的咖啡機', 12, 6)
    add('register', 'town-shop-cash-register', '收銀台', 23, 9, '點杯咖啡', { x: 25, y: 13 }, 'up')
    add('pastries', 'town-pastry-case', '甜點展示櫃', 28, 7, '挑選甜點', { x: 29, y: 13 }, 'up')
    // 客人區：兩張桌子，客人一個人一桌坐在桌子正前面（背對我們），咖啡和點心擺在頭的兩邊；後面的椅子空著。
    // 中間（門口那一條）留給進出的走道。
    for (const [key, x, name] of [['a', 2, '窗邊的桌子'], ['b', 8, '中央的桌子']] as const) {
      add(`chair-${key}1`, 'town-cafe-chair', '桌子後面的椅子', x + 1, 15)
      add(`chair-${key}2`, 'town-cafe-chair', '桌子後面的椅子', x + 3, 15)
      add(`table-${key}`, 'town-dining-table', name, x, 16)
      add(`seat-1${key}`, 'town-home-chair-back', '桌前的椅子', x + 1, 20, '喝咖啡', { x: x + 2, y: 22 }, 'up')
      add(`pendant-${key}`, 'town-pendant', '桌上吊燈', x + 1, 10)
    }
    // 右邊是沙發區。
    add('rug', 'town-round-rug', '沙發區地毯', 21, 15)
    add('sofa', 'town-couch', '沙發區的沙發', 20, 16, '喝咖啡', { x: 19, y: 19 }, 'right')
    add('coffee-table', 'town-home-coffee-table', '沙發前的茶几', 21, 20)
    add('plant', 'town-room-plant', '吧台口的盆栽', 28, 4)
  } else if (sceneId === 'market-interior') {
    // 貨架沿著後牆，冰櫃在右邊角落；收銀台靠門，老闆站在收銀台後面。
    add('shelf-left', 'town-grocery-shelf', '蔬果與乾貨貨架', 0, 1, '採買食材', { x: 3, y: 9 }, 'up')
    add('shelf-back', 'town-grocery-shelf', '日用品貨架', 7, 1, '採買日用品', { x: 10, y: 9 }, 'up')
    add('shelf-right', 'town-grocery-shelf', '麵包與果醬貨架', 14, 1, '整理貨架', { x: 17, y: 9 }, 'up')
    add('fridge', 'town-shop-drink-fridge', '飲料牛奶冰櫃', 22, 6, '拿一瓶牛奶', { x: 24, y: 9 }, 'up')
    add('produce', 'town-shop-produce-bins', '當季蔬果箱', 2, 13, '挑蔬菜水果', { x: 5, y: 16 }, 'up')
    add('crates', 'town-crates', '剛到貨的蔬果木箱', 9, 13, '採買新鮮蔬果', { x: 11, y: 17 }, 'up')
    add('register', 'town-shop-cash-register', '靠門收銀台', 19, 14, '招呼客人、結帳', { x: 21, y: 13 }, 'down')
    add('basket', 'town-room-plant', '門邊盆栽', 24, 17)
  } else if (sceneId === 'library-interior') {
    // 書架沿著後牆；借還書櫃台在門邊，館員站在櫃台後面；中間兩張閱讀桌，右邊是看繪本的角落。
    add('books-left', 'town-bookcase', '小說書架', 0, 1, '把書排回書架', { x: 2, y: 9 }, 'up')
    add('books-mid', 'town-bookcase', '自然書架', 5, 1, '閱讀自然書籍', { x: 7, y: 9 }, 'up')
    add('books-right', 'town-bookcase', '旅行書架', 18, 1, '閱讀旅行書籍', { x: 20, y: 9 }, 'up')
    add('books-far', 'town-bookcase', '詩集與畫冊書架', 23, 1)
    add('globe', 'town-shop-globe-stand', '旅行書旁的地球儀', 13, 6, '轉地球儀找地方', { x: 14, y: 10 }, 'up')
    for (const [key, x] of [['a', 2], ['b', 8]] as const) {
      add(`desk-${key}`, 'town-reading-desk', '閱讀桌', x, 12)
      add(`seat-${key}`, 'town-home-chair-back', '閱讀桌前的椅子', x + 1, 16, '閱讀', { x: x + 1, y: 18 }, 'up')
    }
    add('magazines', 'town-shop-magazine-rack', '雜誌繪本架', 14, 12, '翻雜誌和繪本閱讀', { x: 15, y: 16 }, 'up')
    add('desk', 'town-shop-checkout-desk', '借還書櫃台', 20, 13, '整理圖書、借還書', { x: 22, y: 12 }, 'down')
    add('rug', 'town-rug', '繪本角地毯', 15, 14)
    add('sofa', 'town-couch', '繪本角沙發', 20, 17, '安靜休息', { x: 19, y: 20 }, 'right')
  } else if (sceneId === 'florist-interior') {
    // 左邊是照顧花草的工作檯（牆上吊著盆栽），中間花桶架給客人挑，右邊包花台和收銀台，店員站在後面。
    add('workbench', 'town-flower-workbench', '花藝工作檯', 1, 4, '照顧花草', { x: 3, y: 10 }, 'up')
    add('stool', 'town-stool', '工作檯前的圓凳', 7, 7)
    add('buckets-a', 'town-shop-flower-buckets', '鮮花桶架', 15, 6, '挑選鮮花', { x: 17, y: 10 }, 'up')
    add('buckets-b', 'town-shop-flower-buckets', '盆花桶架', 21, 6, '挑選盆花', { x: 23, y: 10 }, 'up')
    add('buckets-c', 'town-shop-flower-buckets', '當季花桶', 2, 14, '挑選當季的花', { x: 4, y: 18 }, 'up')
    add('pack-table', 'town-shop-wrapping-table', '包花工作台', 15, 13, '製作花束', { x: 17, y: 12 }, 'down')
    add('register', 'town-shop-cash-register', '花店收銀台', 20, 13)
    add('pots', 'town-sideboard', '花瓶與緞帶', 7, 15)
  } else if (sceneId === 'home-hill') {
    // 畫家的家：左邊臥室和畫架，中間客廳，右邊廚房和餐桌。
    add('window-left', 'town-window', '床邊的窗', 2, 0)
    add('bed', 'town-bed', '靠牆拼布床', 1, 3, '休息', { x: 7, y: 9 }, 'left')
    add('nightstand', 'town-home-nightstand', '床頭櫃', 7, 6)
    add('bookcase', 'town-bookcase', '畫冊書架', 11, 1)
    add('wall-art', 'town-wall-art', '自己畫的風景', 17, 0)
    add('lamp', 'town-home-floor-lamp', '書架旁的立燈', 17, 7)
    add('kitchen', 'town-kitchen', '沿牆流理台', 22, 4, '準備晚餐', { x: 21, y: 9 }, 'right')
    add('window-right', 'town-window', '廚房的窗', 23, 0)
    add('easel', 'town-easel', '窗邊的畫架', 1, 11, '作畫', { x: 5, y: 16 }, 'left')
    add('paints', 'town-home-side-table', '放顏料的小圓桌', 1, 19)
    add('rug', 'town-rug', '客廳地毯', 9, 12)
    add('sofa', 'town-couch', '客廳沙發', 10, 11, '休息', { x: 9, y: 14 }, 'right')
    add('coffee-table', 'town-home-coffee-table', '沙發前的茶几', 11, 16)
    add('armchair', 'town-home-armchair', '單人扶手椅', 17, 13, '休息', { x: 18, y: 17 }, 'up')
    add('dining', 'town-dining-table', '餐桌', 24, 12)
    add('chair-a', 'town-cafe-chair', '餐椅', 25, 11)
    add('chair-b', 'town-cafe-chair', '餐椅', 28, 11)
    add('chair-side', 'town-home-chair-side', '餐椅', 21, 13)
    add('chair-front', 'town-home-chair-back', '餐桌前的椅子', 26, 16, '用餐', { x: 26, y: 18 }, 'up')
    add('pendant', 'town-pendant', '餐桌上的吊燈', 25, 6)
    add('plant', 'town-room-plant', '角落盆栽', 28, 18)
  } else if (sceneId === 'home-pine') {
    // 剛搬來的麵包師傅：壁爐在中間，左邊臥室和餐桌，右邊廚房，紙箱還沒拆完。
    add('bed', 'town-bed', '松木床', 1, 3, '休息', { x: 8, y: 10 }, 'left')
    add('wardrobe', 'town-home-wardrobe', '松木衣櫃', 7, 6)
    add('fireplace', 'town-home-fireplace', '石砌壁爐', 13, 5)
    add('wall-art', 'town-wall-art', '海邊港町的畫', 20, 0)
    add('rug', 'town-rug', '壁爐前的地毯', 10, 7)
    add('armchair-a', 'town-home-armchair', '壁爐邊的扶手椅', 10, 10, '休息', { x: 12, y: 13 }, 'up')
    add('armchair-b', 'town-home-armchair', '壁爐邊的扶手椅', 18, 10, '休息', { x: 19, y: 13 }, 'up')
    add('side-table', 'town-home-side-table', '扶手椅中間的小圓桌', 15, 11)
    add('kitchen', 'town-kitchen', '燒柴爐灶與流理台', 23, 4, '準備晚餐', { x: 27, y: 10 }, 'up')
    add('window', 'town-window', '廚房的窗', 24, 0)
    add('dining', 'town-dining-table', '大木餐桌', 2, 13)
    add('chair-a', 'town-cafe-chair', '餐椅', 3, 12)
    add('chair-b', 'town-cafe-chair', '餐椅', 6, 12)
    add('chair-side', 'town-home-chair-side-left', '餐椅', 8, 14)
    add('chair-front', 'town-home-chair-back', '餐桌前的椅子', 4, 17, '用餐', { x: 4, y: 19 }, 'up')
    add('boxes-a', 'town-moving-boxes', '還沒拆完的搬家紙箱', 24, 13)
    add('boxes-b', 'town-moving-boxes', '還沒拆完的搬家紙箱', 27, 15)
    add('shoes', 'town-home-shoe-rack', '玄關鞋櫃', 19, 19)
    add('lamp', 'town-home-floor-lamp', '窗邊的立燈', 30, 12)
    add('plant', 'town-room-plant', '角落盆栽', 27, 18)
  } else if (sceneId === 'police-station') {
    // 值勤櫃台在中間，員警坐在櫃台後面；後牆是置物櫃、檔案櫃和失物招領架，門邊是報案等候長椅。
    add('lockers', 'town-shop-police-lockers', '警員置物櫃', 0, 6, '換上制服', { x: 2, y: 9 }, 'up')
    add('files', 'town-bookcase', '案件檔案櫃', 6, 1)
    add('lost-found', 'town-grocery-shelf', '失物招領架', 21, 1, '整理失物招領', { x: 24, y: 9 }, 'up')
    add('desk', 'town-shop-police-desk', '值勤櫃台', 11, 10, '在值勤台寫報告', { x: 13, y: 9 }, 'down')
    add('bench', 'town-shop-waiting-bench', '報案等候長椅', 20, 17, '在等候區休息', { x: 22, y: 19 }, 'up')
    add('work-desk', 'town-reading-desk', '案件資料桌', 2, 13)
    add('work-seat', 'town-home-chair-back', '資料桌前的椅子', 3, 17, '整理案件資料', { x: 3, y: 19 }, 'up')
  } else if (sceneId === 'fire-station') {
    // 左邊是裝備區（消防衣帽架、水帶），右邊是廚房和值班大餐桌。
    add('gear-a', 'town-shop-gear-rack', '消防衣帽架', 0, 6, '檢查消防裝備', { x: 2, y: 10 }, 'up')
    add('gear-b', 'town-shop-gear-rack', '備用消防衣帽架', 5, 6)
    add('hoses', 'town-shop-hose-reel', '消防水帶架', 1, 13, '捲好消防水帶', { x: 3, y: 17 }, 'up')
    add('kitchen', 'town-kitchen', '消防局廚房', 18, 4, '準備晚餐', { x: 22, y: 10 }, 'up')
    // 值班餐桌：坐在正前面（背對我們），飯和菜擺在頭的兩邊。
    add('dining', 'town-dining-table', '值班大餐桌', 18, 14)
    add('chair-a', 'town-cafe-chair', '餐椅', 19, 13)
    add('chair-b', 'town-cafe-chair', '餐椅', 21, 13)
    add('seat-a', 'town-home-chair-back', '餐桌前的椅子', 19, 18, '用餐', { x: 20, y: 20 }, 'up')
    add('plant', 'town-room-plant', '角落盆栽', 7, 17)
  } else if (sceneId === 'bakery-interior') {
    // 後面是烘焙區（石窯、揉麵台），前面一排甜點櫃和結帳櫃台，師傅站在櫃台後面；客人那邊有麵包架和一張桌子。
    add('oven', 'town-shop-bakery-oven', '石窯烤爐', 0, 4, '烤麵包和甜點', { x: 5, y: 8 }, 'left')
    add('dough', 'town-shop-dough-table', '揉麵台', 7, 6, '揉麵團、做甜點', { x: 9, y: 10 }, 'up')
    add('pastries', 'town-pastry-case', '甜點展示櫃', 8, 10, '挑選甜點', { x: 9, y: 16 }, 'up')
    add('counter', 'town-shop-bakery-counter', '麵包坊結帳櫃台', 12, 12, '招呼客人、包麵包', { x: 14, y: 11 }, 'down')
    add('bread', 'town-shop-bread-shelf', '麵包陳列架', 22, 6, '挑選麵包', { x: 24, y: 10 }, 'up')
    add('bread-b', 'town-shop-bread-shelf', '吐司與餐包架', 22, 15, '挑選吐司', { x: 24, y: 19 }, 'up')
    // 吃麵包的桌子：客人坐在正前面（背對我們），咖啡和麵包擺在頭的兩邊。
    add('chair-1', 'town-cafe-chair', '桌子後面的椅子', 2, 14)
    add('chair-2', 'town-cafe-chair', '桌子後面的椅子', 4, 14)
    add('table', 'town-dining-table', '吃麵包的桌子', 1, 15)
    add('seat', 'town-home-chair-back', '桌前的椅子', 2, 19, '吃剛出爐的麵包', { x: 3, y: 21 }, 'up')
  } else if (sceneId === 'post-office') {
    // 櫃台後面是分揀櫃和包裹架（郵差站在後面），前面是投信箱和候位長椅。
    add('sorting', 'town-shop-sorting-cabinet', '信件分揀櫃', 2, 6, '分揀今天的信件', { x: 4, y: 9 }, 'up')
    add('parcels', 'town-shop-parcel-shelf', '包裹架', 19, 6, '整理包裹', { x: 21, y: 9 }, 'up')
    add('counter', 'town-shop-post-counter', '郵局櫃台', 11, 11, '寄信、領包裹', { x: 13, y: 15 }, 'up')
    add('clerk', 'town-cafe-chair', '櫃台後的椅子', 15, 8)
    add('post-box', 'town-shop-post-box', '室內投信箱', 2, 14, '投寄明信片', { x: 3, y: 17 }, 'up')
    add('bench', 'town-shop-waiting-bench', '候位長椅', 19, 15, '排隊等叫號', { x: 21, y: 18 }, 'up')
    add('plant', 'town-room-plant', '門邊盆栽', 24, 17)
  } else {
    // 咖啡師的家：左邊廚房和客廳，中間餐桌，右邊臥室和讀書角。
    add('kitchen', 'town-kitchen', '沿牆流理台', 1, 4, '準備晚餐', { x: 5, y: 10 }, 'up')
    add('window-left', 'town-window', '廚房的窗', 2, 0)
    add('dresser', 'town-home-dresser', '五斗櫃', 11, 5)
    add('wardrobe', 'town-home-wardrobe', '衣櫃', 16, 6)
    add('nightstand', 'town-home-nightstand', '床頭櫃', 21, 6)
    add('bed', 'town-bed', '靠牆溪畔床', 24, 3, '休息', { x: 23, y: 9 }, 'right')
    add('window-right', 'town-window', '床邊的窗', 24, 0)
    add('rug', 'town-rug', '客廳地毯', 1, 12)
    add('lamp', 'town-home-floor-lamp', '沙發旁的立燈', 1, 12)
    add('sofa', 'town-couch', '面向茶几的沙發', 3, 11, '休息', { x: 10, y: 12 }, 'left')
    add('table', 'town-home-coffee-table', '客廳茶几', 4, 16)
    add('armchair', 'town-home-armchair', '茶几旁的扶手椅', 10, 15, '喝茶', { x: 12, y: 19 }, 'up')
    add('dining', 'town-dining-table', '小餐桌', 15, 12)
    add('chair-a', 'town-cafe-chair', '餐椅', 16, 11)
    add('chair-front', 'town-home-chair-back', '餐桌前的椅子', 17, 16, '用餐', { x: 18, y: 18 }, 'up')
    add('desk', 'town-reading-desk', '日記書桌', 22, 13)
    add('chair', 'town-home-chair-back', '書桌椅', 23, 16, '閱讀', { x: 23, y: 18 }, 'up')
    add('bookcase', 'town-bookcase', '咖啡書書架', 27, 10)
    add('plant', 'town-room-plant', '門邊盆栽', 28, 18)
  }

  if (!residential) {
    add('window-left', 'town-window', '左側窗', 2, 0)
    // 店家右邊的牆掛著店裡的東西（菜單、吊盆、宣導公告），其他地方是窗。
    const wallPiece = SHOP_WALL[sceneId]
    if (wallPiece) add('wall-right', `town-shop-${wallPiece[0]}`, wallPiece[1], halfWidth - 8, 2)
    else add('window-right', 'town-window', '右側窗', halfWidth - 10, 0)
    add('wall-art', 'town-wall-art', '牆上掛畫', Math.floor((halfWidth - 6) / 2), 0)
  }
  const doorX = Math.floor(halfWidth / 2)
  const doorY = halfHeight - 2
  const exitId = `${sceneId}-exit`
  pieces.push(object(exitId, 'portal', '返回小鎮', doorX, doorY))
  const upper = upperFloor(sceneId, name)
  const up = object(`${sceneId}-stairs-up`, 'town-stairs-up', '上二樓', halfWidth + 2, 9)
  pieces.push(up)
  return [{
    id: sceneId, name, kind: 'indoor', width: width + STAIR_WIDTH, height,
    tileLayers: [{ id: 'terrain', name: '地板與牆面', tiles }], objects: paintOrder(pieces),
    spawnPoints: [
      { id: `${sceneId}-entry`, position: { x: doorX, y: doorY - 2 } },
      { id: `${sceneId}-landing`, position: { x: up.position.x, y: up.position.y + 2 } },
    ],
    portals: [
      { id: exitId, position: { x: doorX, y: doorY }, targetSceneId: 'town-square', targetSpawnId: `${sceneId}-outside` },
      { id: up.id, position: { ...up.position }, targetSceneId: upper.id, targetSpawnId: `${upper.id}-entry` },
    ],
  }, upper]
}


type Facing = 'up' | 'down' | 'left' | 'right'
const floorTiles = (width: number, height: number) => {
  const tiles: Record<string, string> = {}
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) tiles[`${x},${y}`] = y < 3 ? 'town-room-wall' : 'town-room-floor'
  return tiles
}

const upperRooms: Record<string, [title: string, left: string, right: string, work: string]> = {
  'cafe-interior': ['茶座', 'shop-bean-shelf', 'shop-magazine-rack', 'dining-table'],
  'market-interior': ['備貨間', 'grocery-shelf', 'shop-produce-bins', 'moving-boxes'],
  'library-interior': ['閱覽室', 'bookcase', 'bookcase', 'reading-desk'],
  'florist-interior': ['花藝室', 'shop-flower-buckets', 'flower-workbench', 'shop-wrapping-table'],
  'home-hill': ['閣樓畫室', 'bookcase', 'easel', 'reading-desk'],
  'home-river': ['閣樓書房', 'home-dresser', 'bookcase', 'reading-desk'],
  'home-pine': ['閣樓客廳', 'home-fireplace', 'home-wardrobe', 'home-armchair'],
  'police-station': ['辦公室', 'shop-police-lockers', 'bookcase', 'shop-police-desk'],
  'fire-station': ['備勤室', 'shop-gear-rack', 'shop-hose-reel', 'home-armchair'],
  'bakery-interior': ['烘焙室', 'shop-bakery-oven', 'shop-bread-shelf', 'shop-dough-table'],
  'post-office': ['分信室', 'shop-sorting-cabinet', 'shop-parcel-shelf', 'shop-post-counter'],
}

/** 同棟二樓的活動和家具站位。公寓的 2F 仍由電梯系統處理。 */
interface UpstairsActivity {
  kind: 'staff' | 'guest' | 'home'
  furniture: string
  action: string
  minutes: number
  standAt: HalfGridPoint
}
export const upstairsActivities: Readonly<Record<string, readonly UpstairsActivity[]>> = {
  'cafe-interior': [
    { kind: 'staff', furniture: 'left', action: '在茶座補充咖啡豆', minutes: 20, standAt: { x: 3, y: 9 } },
    { kind: 'guest', furniture: 'chair', action: '在二樓茶座喝咖啡', minutes: 30, standAt: { x: 4, y: 19 } },
  ],
  'market-interior': [{ kind: 'staff', furniture: 'work', action: '在備貨間清點貨箱', minutes: 25, standAt: { x: 4, y: 16 } }],
  'library-interior': [
    { kind: 'staff', furniture: 'right', action: '整理閱覽室的藏書', minutes: 25, standAt: { x: 10, y: 9 } },
    { kind: 'guest', furniture: 'chair', action: '在二樓閱覽室看書', minutes: 35, standAt: { x: 4, y: 19 } },
  ],
  'florist-interior': [{ kind: 'staff', furniture: 'work', action: '在花藝室包裝花束', minutes: 30, standAt: { x: 4, y: 16 } }],
  'home-hill': [{ kind: 'home', furniture: 'right', action: '在閣樓畫室作畫', minutes: 40, standAt: { x: 9, y: 9 } }],
  'home-river': [{ kind: 'home', furniture: 'chair', action: '在閣樓書房閱讀', minutes: 30, standAt: { x: 4, y: 19 } }],
  'home-pine': [{ kind: 'home', furniture: 'work', action: '在閣樓客廳聽音樂', minutes: 30, standAt: { x: 4, y: 16 } }],
  'police-station': [{ kind: 'staff', furniture: 'work', action: '在辦公室寫巡邏報告', minutes: 25, standAt: { x: 5, y: 16 } }],
  'fire-station': [{ kind: 'staff', furniture: 'left', action: '在備勤室檢查消防裝備', minutes: 20, standAt: { x: 3, y: 9 } }],
  'bakery-interior': [{ kind: 'staff', furniture: 'work', action: '在烘焙室揉麵團', minutes: 30, standAt: { x: 4, y: 16 } }],
  'post-office': [{ kind: 'staff', furniture: 'left', action: '在分信室分揀信件', minutes: 25, standAt: { x: 3, y: 9 } }],
}

export function groundFloorOf(sceneId: string) {
  if (!sceneId.endsWith('-2f')) return sceneId
  const ground = sceneId.slice(0, -3)
  return Object.hasOwn(upperRooms, ground) ? ground : sceneId
}

function upperFloor(groundId: string, name: string): MapScene {
  const id = `${groundId}-2f`
  const [title, left, right, work] = upperRooms[groundId]
  const width = 13, height = 10
  const down = object(`${id}-stairs-down`, 'town-stairs-down', '下一樓', 22, 14)
  const pieces = [down]
  const add = (key: string, asset: string, x: number, y: number) => {
    const assetId = `town-${asset}`
    const activity = upstairsActivities[groundId].find(({ furniture }) => furniture === key)
    pieces.push(object(`${id}-${key}`, assetId, getAsset(assetId).name, x, y, activity?.action, activity && { ...activity.standAt }))
  }
  add('left', left, 1, 9 - getAsset(`town-${left}`).sizeInHalfGrid.height)
  add('right', right, 8, 9 - getAsset(`town-${right}`).sizeInHalfGrid.height)
  add('window', 'window', 15, 0)
  add('plant', 'room-plant', 22, 6)
  add('work', work, 2, 13)
  if (work === 'reading-desk' || work === 'dining-table') add('chair', 'home-chair-back', 3, 17)
  add('rug', 'round-rug', 11, 11)
  add('lamp', 'home-floor-lamp', 9, 13)
  add('sofa', 'couch', 12, 11)
  add('table', 'home-coffee-table', 13, 16)
  return {
    id, name: `${name}・${title}`, kind: 'indoor', width, height,
    tileLayers: [{ id: 'terrain', name: '地板與牆面', tiles: floorTiles(width, height) }], objects: paintOrder(pieces),
    spawnPoints: [{ id: `${id}-entry`, position: { x: down.position.x, y: down.position.y + 3 } }],
    portals: [{ id: down.id, position: { ...down.position }, targetSceneId: groundId, targetSpawnId: `${groundId}-landing` }],
  }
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
    add('plant-back', 'town-room-plant', '電梯旁的盆栽', 8, 4)
    add('counter', 'town-lobby-counter', '管理員櫃台', 20, 9, '管理大樓、修理家具', { x: 23, y: 8 }, 'down')
    add('wall-art', 'town-wall-art', `${towerName}落成紀念畫`, 17, 0)
    // 等候區：沙發、茶几和扶手椅圍成一組。
    add('rug', 'town-rug', '等候區地毯', 1, 10)
    add('sofa', 'town-couch', '大廳等候沙發', 2, 10, '休息', { x: 9, y: 14 }, 'left')
    add('coffee-table', 'town-home-coffee-table', '等候區茶几', 3, 14)
    add('armchair', 'town-home-armchair', '等候區扶手椅', 9, 11, '坐著等人', { x: 11, y: 15 }, 'up')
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
    add('plant-left', 'town-room-plant', '走廊盆栽', 1, 13)
    add('plant-right', 'town-room-plant', '走廊盆栽', 24, 13)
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
  const { width, height } = UNIT_SIZE
  const halfWidth = width * 2
  const pieces: MapObject[] = []
  // 版面照 A 戶寫；B 戶左右相反（x 從右邊算回來、朝左朝右對調、側面的椅子換成朝另一邊的圖）。
  const flip = unit.side === 'b'
  const add = (id: string, assetId: string, label: string, x: number, y: number, action?: string, standAt?: HalfGridPoint, facing: Facing = 'up') => {
    if (!flip) { pieces.push(object(`${sceneId}-${id}`, assetId, label, x, y, action, standAt, facing)); return }
    const mirrored = assetId === 'town-home-chair-side' ? 'town-home-chair-side-left' : assetId
    const span = getAsset(mirrored).sizeInHalfGrid.width
    const turned: Facing = facing === 'left' ? 'right' : facing === 'right' ? 'left' : facing
    pieces.push(object(`${sceneId}-${id}`, mirrored, label, halfWidth - x - span, y, action, standAt && { x: halfWidth - 1 - standAt.x, y: standAt.y }, turned))
  }
  add('wall-art', 'town-wall-art', '床頭的掛畫', 2, 0)
  add('bed', 'town-bed', '臥室的床', 1, 3, '休息', { x: 8, y: 9 }, 'left')
  add('nightstand', 'town-home-nightstand', '床頭櫃', 7, 6)
  add('window', 'town-window', '陽台落地窗', 11, 0)
  add('kitchen', 'town-kitchen', '小廚房', 20, 4, '準備晚餐', { x: 26, y: 10 }, 'up')
  add('rug', 'town-rug', '客廳地毯', 1, 11)
  add('sofa', 'town-couch', '客廳沙發', 2, 11, '休息', { x: 1, y: 15 }, 'right')
  add('coffee-table', 'town-home-coffee-table', '沙發前的茶几', 3, 15)
  add('dining', 'town-dining-table', '餐桌', 19, 12)
  add('chair-a', 'town-cafe-chair', '餐椅', 20, 11)
  add('chair-b', 'town-cafe-chair', '餐椅', 23, 11)
  add('chair-side', 'town-home-chair-side', '餐椅', 16, 13)
  add('chair-front', 'town-home-chair-back', '餐桌前的椅子', 21, 16, '用餐', { x: 22, y: 18 }, 'up')
  // 每戶多出來的東西不一樣。
  const extras: Record<number, () => void> = {
    2: () => {
      add('desk', 'town-reading-desk', '窗邊書桌', 13, 5)
      add('desk-chair', 'town-home-chair-back', '書桌椅', 14, 8, '閱讀', { x: 14, y: 10 }, 'up')
    },
    3: () => {
      add('armchair', 'town-home-armchair', '單人扶手椅', 9, 13, '休息', { x: 13, y: 15 }, 'left')
      add('plant', 'town-room-plant', '陽台邊的盆栽', 14, 6)
    },
    4: () => {
      add('dresser', 'town-home-dresser', '五斗櫃', 13, 5)
      add('lamp', 'town-home-floor-lamp', '沙發旁的立燈', 9, 12)
    },
    5: () => {
      add('wardrobe', 'town-home-wardrobe', '衣櫃', 13, 6)
      add('boxes', 'town-moving-boxes', '還沒拆完的搬家紙箱', 26, 15)
    },
  }
  // 樓層多了，小東西四層一輪；星光大樓的錯開一層，兩棟同樓層的家不會一模一樣。
  extras[2 + ((unit.level - 2 + (unit.tower === 'b' ? 1 : 0)) % 4)]?.()
  const doorX = width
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
  // 西岸的鏡湖站與東岸的消防局各往南延伸，接上南岸環湖路。
  path(22, 48, 1, 24)
  path(60, 62, 1, 10)
  path(7, 71, 54, 2)
  path(7, 61, 2, 10)
  path(61, 71, 6, 2)
  path(31, 73, 2, 5)
  path(49, 73, 2, 5)
  path(33, 77, 16, 1)
  // 松風山下山口。標牌也是地圖上的定位點。
  add('shore-stars', 'town-lookout', '松風觀星台', 23, 133, '在觀星台找怪光', { x: 27, y: 141 })
  add('shore-scope', 'town-theme-telescope', '山坡望遠鏡', 33, 137, '用望遠鏡觀星', { x: 35, y: 140 })
  add('shore-trail', 'town-trail-arch', '南岸步道口', 12, 133)
  for (const [index, x, y] of [[0, 1, 131], [1, 7, 135], [2, 2, 149], [3, 11, 150], [4, 34, 150], [5, 25, 147]]) {
    add(`shore-pine-${index}`, 'town-pine', '南坡松林', x, y)
  }
  add('shore-rock', 'town-boulder', '觀星石', 18, 153)
  // 菜園留出田埂，站在菜畦前工作，農車停在路的另一側。
  add('shore-garden', 'town-garden-bed', '社區菜園', 48, 135, '在社區菜園澆水', { x: 52, y: 139 })
  add('shore-garden-east', 'town-garden-bed', '南岸菜畦', 60, 135, '在社區菜園澆水', { x: 64, y: 139 })
  add('shore-straw', 'town-theme-scarecrow', '田間稻草人', 56, 133)
  add('shore-cart', 'town-theme-harvest-cart', '南岸農車', 49, 149, '在南岸農車挑蔬果', { x: 51, y: 152 })
  add('shore-hay', 'town-theme-hay-bales', '乾草堆', 55, 151)
  add('shore-plot', 'town-theme-veg-plot', '南瓜田', 48, 156)
  add('shore-plot-east', 'town-theme-veg-plot', '南瓜田', 55, 156)
  // 鏡湖南岸營地，兩處營位分散人潮。南側是腳踏車補給點。
  add('shore-camp', 'town-picnic', '湖畔營地', 75, 135, '在湖畔營地搭帳篷', { x: 78, y: 139 })
  add('shore-camp-east', 'town-picnic', '東營位', 91, 135, '在湖畔營地搭帳篷', { x: 94, y: 139 })
  add('shore-logs', 'town-theme-firewood', '營地柴堆', 82, 132)
  add('shore-water', 'town-theme-water-station', '環湖補給站', 90, 148, '在環湖補給站補水', { x: 92, y: 151 })
  add('shore-lawn', 'town-picnic', '南岸野餐草地', 68, 149, '在鏡湖南岸野餐', { x: 71, y: 153 })
  add('lake-bench-south-shore', 'town-bench', '南岸長椅', 104, 136, '沿著湖邊散步，坐下來看湖', { x: 107, y: 135 })
  add('shore-photo', 'town-theme-photo-board', '湖光攝影廊', 126, 136, '在攝影廊取景拍照', { x: 128, y: 139 })
  add('shore-bloom', 'town-flowerbed', '南岸花徑', 110, 149, '沿南岸花徑賞花', { x: 113, y: 148 }, 'down')
  for (const [index, x, y] of [[0, 104, 149], [1, 116, 149], [2, 107, 154], [3, 113, 154], [4, 119, 154]]) {
    add(`shore-bed-${index}`, 'town-flowerbed', '花徑', x, y)
  }
  for (const [index, x, y] of [[0, 133, 131], [1, 130, 150], [2, 94, 153], [3, 37, 132]]) {
    add(`shore-tree-${index}`, 'town-tree', '南岸樹蔭', x, y)
  }
  for (const [index, x] of [19, 70, 99, 117].entries()) add(`shore-light-${index}`, 'town-street-lamp', '環湖路燈', x, 134)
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
export const EAST_START = 70
export const TOWN_WIDTH = EAST_START + 22
/** 第十輪往南延伸：原本的小鎮是 39 格高，南邊多了松風山、鏡湖與市集街。 */
export const OLD_TOWN_HEIGHT = 39
export const TOWN_HEIGHT = 81

// 「湖邊」也會命中釣魚岩和野餐墊；兩張長椅的互動都包含「看湖」。
export const LAKE_STROLL_WORDS = ['看湖', '湖邊散步', '湖邊長椅'] as const

/** 南邊新區域的休閒地點：居民臨時起意去玩的地方（動作字詞要對得上物件的互動）。 */
export const leisureSpots = [
  { id: 'hike', action: '爬松風山到山頂看風景', words: ['看風景'], minutes: [70, 100], outdoorOnly: true },
  { id: 'fish', action: '去鏡湖釣魚', words: ['釣魚'], minutes: [50, 80], outdoorOnly: true },
  { id: 'shop', action: '去市集街逛逛', words: ['逛', '小吃'], minutes: [30, 50], outdoorOnly: true },
  { id: 'picnic', action: '在鏡湖邊野餐', words: ['野餐'], minutes: [40, 60], outdoorOnly: true },
  { id: 'stroll', action: '沿著鏡湖散步', words: LAKE_STROLL_WORDS, minutes: [25, 40], outdoorOnly: true },
  { id: 'row', action: '去鏡湖划船', words: ['划船'], minutes: [40, 70], outdoorOnly: true },
] as const

/** 同一份動作名稱用於行程、場地配對和人物動畫。 */
export const eastActivities = [
  { id: 'sing', action: '在星光舞台唱歌', themes: ['concert', 'band', 'talentshow', 'festival'] },
  { id: 'cinema', action: '在露天影院看電影', themes: ['movienight'] },
  { id: 'snack', action: '到燈籠夜市吃烤串', themes: ['nightmarket', 'cooking', 'fleamarket'] },
  { id: 'flowers', action: '在婚禮花園送花', themes: ['wedding', 'romance'] },
  { id: 'sprint', action: '在東區運動場跑步', themes: ['sports', 'health'] },
] as const

function buildEast(outdoor: MapScene, tiles: Record<string, string>) {
  // 道路用整格，場地用半格。南北兩條街在原有的東橋、市集、南岸三處接回舊城。
  const pave = (x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tiles[`${i},${j}`] = 'town-path'
  }
  pave(71, 6, 2, 70)
  pave(89, 6, 2, 70)
  for (const y of [6, 32, 51, 64, 74]) pave(73, y, 16, 2)
  pave(70, 43, 19, 3)
  pave(67, 71, 6, 2)
  pave(78, 12, 6, 5)
  pave(80, 20, 2, 12)
  pave(80, 34, 2, 9)
  pave(80, 46, 2, 18)
  pave(75, 69, 12, 3)
  const add = (id: string, asset: string, name: string, x: number, y: number) =>
    outdoor.objects.push(object(`arts-${id}`, asset, name, x, y))
  const venue = (kind: (typeof eastActivities)[number]['id'], asset: string, name: string, x: number, y: number, px: number, py: number) => {
    const action = eastActivities.find((item) => item.id === kind)!.action
    outdoor.objects.push(object(`arts-${kind}-${x}`, asset, name, x, y, action, { x: px, y: py }))
  }
  // 舞台與音箱前方各有一個可站立的表演點。
  venue('sing', 'town-theme-festival-stage', '星光舞台', 157, 21, 161, 25)
  venue('sing', 'town-theme-drum-kit', '樂團席', 167, 22, 167, 25)
  add('speaker', 'town-theme-speakers', '音箱', 152, 22)
  add('flags', 'town-theme-garland-flags', '彩旗', 158, 8)
  for (const x of [149, 169]) {
    add(`seat-${x}`, 'town-bench', '觀眾席', x, 29)
    add(`lantern-${x}`, 'town-theme-lantern-string', '夜市燈籠', x, 71)
    add(`chairs-${x}`, 'town-theme-wedding-chairs', '典禮座席', x, 121)
  }
  add('screen', 'town-theme-movie-screen', '露天影院', 158, 48)
  add('projector', 'town-theme-projector-blankets', '放映機', 169, 52)
  for (const x of [152, 166]) venue('cinema', 'town-bench', '電影座席', x, 57, x + 3, 61)
  venue('snack', 'town-theme-food-booth', '燈籠夜市', 152, 79, 155, 83)
  venue('snack', 'town-snack-cart', '串燒車', 168, 77, 171, 84)
  add('stall', 'town-theme-flea-stall', '手作小舖', 149, 94)
  add('rack', 'town-theme-flea-rack', '古著衣架', 156, 94)
  venue('flowers', 'town-theme-wedding-arch', '婚禮花園', 159, 110, 161, 114)
  venue('flowers', 'town-theme-wedding-cake', '喜宴桌', 168, 111, 169, 115)
  add('bouquet', 'town-theme-wedding-bouquets', '花籃', 152, 111)
  for (const x of [148, 170]) add(`roses-${x}`, 'town-flowerbed', '玫瑰花圃', x, 116)
  venue('sprint', 'town-theme-finish-arch', '東區運動場', 159, 134, 162, 139)
  venue('sprint', 'town-theme-podium', '頒獎台', 170, 135, 162, 143)
  add('bars', 'town-theme-exercise-bars', '單槓', 151, 155)
  add('water', 'town-theme-water-station', '飲水台', 168, 155)
  for (const [i, x, y] of [[0, 145, 3], [1, 173, 2], [2, 147, 48], [3, 170, 43], [4, 147, 104], [5, 170, 104], [6, 141, 152], [7, 176, 151]]) {
    add(`tree-${i}`, 'town-tree', '街樹', x, y)
  }
  for (const x of [146, 175]) for (const y of [23, 55, 77, 121, 137]) add(`lamp-${x}-${y}`, 'town-street-lamp', '東街路燈', x, y)
}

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
  pave(4, 9, 20, 2) // 北街接回南北幹道，讓租借站能沿路騎到廣場。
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
  outdoor.objects.push(object('plaza-fountain', 'town-fountain', '晨光噴泉', 47, 37, '欣賞噴泉', { x: 46, y: 43 }, 'right'))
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
  decorate('gate-sign', 'town-signpost', '小鎮入口：歡迎來到晨光小鎮', TOWN_WIDTH * 2 - 5, 28)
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
  buildEast(outdoor, tiles)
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
        ...townBuildings.filter(({ sceneId }) => !isTowerScene(sceneId)).flatMap(({ sceneId, name }) => interior(sceneId, name)),
        ...apartmentFloors.map(apartmentScene),
        ...apartmentUnits.map(apartmentUnit),
      ].map(blockFurnitureArt),
    ],
  }
}
