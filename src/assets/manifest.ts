import type { CardinalRotation, CollisionRect, HalfGridPoint } from '../domain/mapProject'
import workshopVisualData from './workshop/directional-visuals.json'
import grassSrc from './workshop/grass.png'
import houseSrc from './workshop/house.png'
import interactionSrc from './workshop/interaction.png'
import placeholderSrc from './placeholders/placeholder.svg'
import portalSrc from './workshop/portal.png'
import roadSrc from './workshop/road.png'
import spawnSrc from './workshop/spawn.png'
import tableSrc from './workshop/table.png'
import cafeBookshelfSrc from './workshop/cafe-bookshelf.png'
import cafeCabinetSrc from './workshop/cafe-cabinet.png'
import cafeChairSrc from './workshop/cafe-chair.png'
import cafeCounterSrc from './workshop/cafe-counter.png'
import cafeDisplayCaseSrc from './workshop/cafe-display-case.png'
import cafeMachineSrc from './workshop/cafe-machine.png'
import cafePendantLightSrc from './workshop/cafe-pendant-light.png'
import cafePlantSrc from './workshop/cafe-plant.png'
import cafeRoomShellSrc from './workshop/cafe-room-shell.png'
import cafeRoundTableSrc from './workshop/cafe-round-table.png'
import cafeRugSrc from './workshop/cafe-rug.png'
import cafeSmallPlantSrc from './workshop/cafe-small-plant.png'
import cafeSofaSrc from './workshop/cafe-sofa.png'
import cafeSquareTableSrc from './workshop/cafe-square-table.png'
import cafeWallLightSrc from './workshop/cafe-wall-light.png'
import warmWallSrc from './workshop/warm-wall.png'
import woodFloorSrc from './workshop/wood-floor.png'
import cafeBookshelf0Src from './workshop/directions/cafe-bookshelf-0.png'
import cafeBookshelf90Src from './workshop/directions/cafe-bookshelf-90.png'
import cafeBookshelf180Src from './workshop/directions/cafe-bookshelf-180.png'
import cafeBookshelf270Src from './workshop/directions/cafe-bookshelf-270.png'
import cafeCabinet0Src from './workshop/directions/cafe-cabinet-0.png'
import cafeCabinet90Src from './workshop/directions/cafe-cabinet-90.png'
import cafeCabinet180Src from './workshop/directions/cafe-cabinet-180.png'
import cafeCabinet270Src from './workshop/directions/cafe-cabinet-270.png'
import cafeChair0Src from './workshop/directions/cafe-chair-0.png'
import cafeChair90Src from './workshop/directions/cafe-chair-90.png'
import cafeChair180Src from './workshop/directions/cafe-chair-180.png'
import cafeChair270Src from './workshop/directions/cafe-chair-270.png'
import cafeCounter0Src from './workshop/directions/cafe-counter-0.png'
import cafeCounter90Src from './workshop/directions/cafe-counter-90.png'
import cafeCounter180Src from './workshop/directions/cafe-counter-180.png'
import cafeCounter270Src from './workshop/directions/cafe-counter-270.png'
import cafeDisplayCase0Src from './workshop/directions/cafe-display-case-0.png'
import cafeDisplayCase90Src from './workshop/directions/cafe-display-case-90.png'
import cafeDisplayCase180Src from './workshop/directions/cafe-display-case-180.png'
import cafeDisplayCase270Src from './workshop/directions/cafe-display-case-270.png'
import cafeMachine0Src from './workshop/directions/cafe-machine-0.png'
import cafeMachine90Src from './workshop/directions/cafe-machine-90.png'
import cafeMachine180Src from './workshop/directions/cafe-machine-180.png'
import cafeMachine270Src from './workshop/directions/cafe-machine-270.png'
import cafeSofa0Src from './workshop/directions/cafe-sofa-0.png'
import cafeSofa90Src from './workshop/directions/cafe-sofa-90.png'
import cafeSofa180Src from './workshop/directions/cafe-sofa-180.png'
import cafeSofa270Src from './workshop/directions/cafe-sofa-270.png'
import cafeSquareTable0Src from './workshop/directions/cafe-square-table-0.png'
import cafeSquareTable90Src from './workshop/directions/cafe-square-table-90.png'
import cafeSquareTable180Src from './workshop/directions/cafe-square-table-180.png'
import cafeSquareTable270Src from './workshop/directions/cafe-square-table-270.png'
import themePropSizes from './theme-props.json'
import shopPropSizes from './shop-props.json'
import homePropSizes from './home-props.json'

export type AssetCategory =
  | 'terrain'
  | 'building'
  | 'furniture'
  | 'decor'
  | 'portal'
  | 'interaction'
  | 'spawn'

export interface AssetDefinition {
  id: string
  name: string
  category: AssetCategory
  src: string
  sizeInHalfGrid: { width: number; height: number }
  anchor: HalfGridPoint
  defaultCollision: CollisionRect[]
  kind: 'asset' | 'placeholder'
  rendering: 'smooth' | 'pixel'
  directionalSources?: Partial<Record<CardinalRotation, string>>
  /** Sprite dimensions at the native 24 px grid; presentation only, never collision geometry. */
  visualSizeByRotation?: Partial<Record<CardinalRotation, { width: number; height: number }>>
  visualAlignment?: 'bottom-center' | 'top-left'
}

const fixedVisualSize = (width: number, height: number) => {
  const size = { width, height }
  return { 0: size, 90: size, 180: size, 270: size }
}
const workshopVisuals: Partial<Record<string, AssetDefinition['visualSizeByRotation']>> = workshopVisualData

const asset = (
  id: string,
  name: string,
  category: AssetCategory,
  src: string,
  width = 2,
  height = 2,
  defaultCollision: CollisionRect[] = [],
  directionalSources?: Partial<Record<CardinalRotation, string>>,
): AssetDefinition => ({
  id,
  name,
  category,
  src,
  sizeInHalfGrid: { width, height },
  anchor: { x: 0, y: 0 },
  defaultCollision,
  kind: 'asset',
  rendering: id.startsWith('town-') ? 'smooth' : 'pixel',
  directionalSources,
  visualSizeByRotation: { ...fixedVisualSize(width * 12, height * 12), ...workshopVisuals[id] },
})

const directions = (
  zero: string,
  ninety: string,
  oneEighty: string,
  twoSeventy: string,
): Record<CardinalRotation, string> => ({ 0: zero, 90: ninety, 180: oneEighty, 270: twoSeventy })

const solid = (width: number, height: number): CollisionRect[] => [{
  x: 0,
  y: Math.max(0, height - 2),
  width,
  height: Math.min(2, height),
}]

export const cafeAssets: readonly AssetDefinition[] = [
  asset('wood-floor', '胡桃木地板', 'terrain', woodFloorSrc),
  asset('warm-wall', '奶油木牆', 'terrain', warmWallSrc),
  {
    ...asset('cafe-room-shell', '咖啡館室內', 'building', cafeRoomShellSrc, 64, 43),
    visualSizeByRotation: fixedVisualSize(768, 576),
    visualAlignment: 'top-left',
  },
  asset('cafe-counter', 'L 型咖啡櫃台', 'furniture', cafeCounterSrc, 16, 8, solid(16, 8), directions(cafeCounter0Src, cafeCounter90Src, cafeCounter180Src, cafeCounter270Src)),
  asset('cafe-display-case', '甜點展示櫃', 'furniture', cafeDisplayCaseSrc, 10, 8, solid(10, 8), directions(cafeDisplayCase0Src, cafeDisplayCase90Src, cafeDisplayCase180Src, cafeDisplayCase270Src)),
  asset('cafe-machine', '咖啡機工作站', 'furniture', cafeMachineSrc, 8, 8, solid(8, 8), directions(cafeMachine0Src, cafeMachine90Src, cafeMachine180Src, cafeMachine270Src)),
  asset('cafe-round-table', '雙人圓桌', 'furniture', cafeRoundTableSrc, 8, 8, solid(8, 8)),
  asset('cafe-square-table', '方形咖啡桌', 'furniture', cafeSquareTableSrc, 8, 8, solid(8, 8), directions(cafeSquareTable0Src, cafeSquareTable90Src, cafeSquareTable180Src, cafeSquareTable270Src)),
  asset('cafe-chair', '綠絨單椅', 'furniture', cafeChairSrc, 5, 7, solid(5, 7), directions(cafeChair0Src, cafeChair90Src, cafeChair180Src, cafeChair270Src)),
  asset('cafe-sofa', '綠絨雙人沙發', 'furniture', cafeSofaSrc, 12, 8, solid(12, 8), directions(cafeSofa0Src, cafeSofa90Src, cafeSofa180Src, cafeSofa270Src)),
  asset('cafe-bookshelf', '胡桃木書櫃', 'furniture', cafeBookshelfSrc, 7, 13, solid(7, 13), directions(cafeBookshelf0Src, cafeBookshelf90Src, cafeBookshelf180Src, cafeBookshelf270Src)),
  asset('cafe-cabinet', '收納矮櫃', 'furniture', cafeCabinetSrc, 10, 7, solid(10, 7), directions(cafeCabinet0Src, cafeCabinet90Src, cafeCabinet180Src, cafeCabinet270Src)),
  asset('cafe-pendant-light', '黃銅吊燈', 'decor', cafePendantLightSrc, 3, 5),
  asset('cafe-wall-light', '黃銅壁燈', 'decor', cafeWallLightSrc, 3, 4),
  asset('cafe-plant', '大型觀葉盆栽', 'decor', cafePlantSrc, 5, 7, solid(5, 7)),
  asset('cafe-small-plant', '桌上小盆栽', 'decor', cafeSmallPlantSrc, 3, 3),
  asset('cafe-rug', '綠色入口地毯', 'decor', cafeRugSrc, 10, 5),
]

const townSources = import.meta.glob<string>(['./town/*.png', './storybook/*.{png,webp}'], { eager: true, import: 'default', query: '?url' })
export const townSource = (id: string): string | undefined =>
  townSources[`./storybook/${id}.webp`] ?? townSources[`./storybook/${id}.png`] ?? townSources[`./town/${id}.png`]
export const getTownSprite = (id: string): string => townSource(id) ?? placeholderSrc
/** 這張小鎮圖是否已經畫好（還沒畫的會先用預留圖）。 */
export const hasTownSprite = (id: string): boolean => Boolean(townSource(id))

const townFurniture = (id: string, name: string, width: number, height: number): AssetDefinition => {
  const footprint = { width: Math.ceil(width / 12), height: Math.ceil(height / 12) }
  return {
    ...asset(id, name, 'furniture', getTownSprite(id), footprint.width, footprint.height, solid(footprint.width, footprint.height)),
    visualSizeByRotation: fixedVisualSize(width, height),
  }
}

const townHouseVisuals: Record<string, { width: number; height: number }> = {
  'town-cafe': { width: 130, height: 203 },
  'town-market': { width: 185, height: 192 },
  'town-library': { width: 166, height: 140 },
  'town-florist': { width: 172, height: 97 },
  'town-home-river': { width: 172, height: 114 },
  'town-home-hill': { width: 150, height: 152 },
  // 河對岸的兩棟十層樓電梯大樓：比一般房子高很多，但門口與佔地仍是 16×10 半格。
  'town-apartment': { width: 190, height: 320 },
  'town-apartment-a': { width: 125, height: 354 },
  'town-apartment-b': { width: 135, height: 352 },
  // 店家擴充：麵包坊和郵局。
  'town-bakery': { width: 150, height: 167 },
  'town-post-office': { width: 140, height: 163 },
  'town-home-pine': { width: 160, height: 132 },
  // 第十輪：鏡湖東岸的警察局與消防局。
  'town-police': { width: 146, height: 163 },
  'town-fire-station': { width: 146, height: 166 },
}

/** 主題擺設佔地的深度（半格）。 */
export const THEME_PROP_DEPTH = 3
/** 主題擺設的素材 id。 */
export const themePropAssetId = (id: string) => `town-theme-${id}`
export const THEME_PROP_IDS = Object.keys(themePropSizes)

const townPropVisuals: Record<string, { width: number; height: number }> = {
  'town-tree': { width: 129, height: 161 },
  'town-shrub': { width: 49, height: 31 },
  'town-flowerbed': { width: 74, height: 24 },
  'town-bench': { width: 36, height: 21 },
  'town-fountain': { width: 76, height: 64 },
  'town-bridge': { width: 192, height: 72 },
  'town-fence': { width: 65, height: 23 },
  'town-market-stall': { width: 59, height: 74 },
  'town-street-lamp': { width: 23, height: 85 },
  'town-mailbox': { width: 13, height: 27 },
  'town-signpost': { width: 19, height: 51 },
  // 第八輪：噴泉旁的布告欄，玩家貼公告、下指令的地方。
  'town-notice-board': { width: 54, height: 60 },
  'town-crates': { width: 27, height: 26 },
  'town-garden-bed': { width: 53, height: 28 },
  'town-patio-table': { width: 46, height: 65 },
  'town-window': { width: 44, height: 51 },
  'town-rug': { width: 72, height: 50 },
  'town-round-rug': { width: 85, height: 85 },
  'town-pendant': { width: 24, height: 38 },
  'town-wall-art': { width: 36, height: 38 },
  'town-room-plant': { width: 34, height: 42 },
  // 第十輪：往南延伸的松風山、鏡湖與市集街。
  'town-pier': { width: 60, height: 112 },
  'town-boulder': { width: 46, height: 31 },
  'town-lookout': { width: 96, height: 85 },
  'town-picnic': { width: 62, height: 41 },
  'town-reeds': { width: 34, height: 36 },
  'town-craft-stall': { width: 78, height: 74 },
  'town-snack-cart': { width: 56, height: 67 },
  'town-pine': { width: 80, height: 131 },
  'town-rowboat': { width: 46, height: 42 },
  'town-trail-arch': { width: 84, height: 70 },
  'town-fire-engine': { width: 74, height: 70 },
  'town-hydrant': { width: 18, height: 22 },
  'town-police-bike': { width: 46, height: 32 },
  'town-police-car': { width: 64, height: 49 },
  'town-rental-bike': { width: 28, height: 25 },
  'town-bike-station': { width: 110, height: 47 },
  'town-repair-station': { width: 144, height: 105 },
  'town-stairs-up': { width: 44, height: 72 },
  'town-stairs-down': { width: 47, height: 48 },
  'town-mailbox-wall': { width: 72, height: 60 },
  'town-moving-boxes': { width: 35, height: 34 },
  'town-elevator': { width: 60, height: 84 },
  'town-elevator-open': { width: 60, height: 84 },
  'town-elevator-call': { width: 12, height: 12 },
  'town-unit-door': { width: 46, height: 84 },
  'town-unit-door-open': { width: 46, height: 84 },
  'town-lobby-counter': { width: 84, height: 52 },
}

const townProp = (
  id: string,
  name: string,
  category: AssetCategory,
  width: number,
  height: number,
  defaultCollision: CollisionRect[] = [],
): AssetDefinition => ({
  ...asset(id, name, category, getTownSprite(id), width, height, defaultCollision),
  visualSizeByRotation: fixedVisualSize(townPropVisuals[id].width, townPropVisuals[id].height),
})

/** doorX：門在佔地裡的位置（門不在正中間的房子，例如消防局門在車庫左邊）。 */
const townHouse = (id: string, name: string, doorX = 8): AssetDefinition => ({
  ...asset(id, name, 'portal', getTownSprite(id), 16, 10, [{ x: 0, y: 0, width: 16, height: 9 }]),
  anchor: { x: doorX, y: 10 },
  visualSizeByRotation: fixedVisualSize(townHouseVisuals[id].width, townHouseVisuals[id].height),
})

export const townAssets: readonly AssetDefinition[] = [
  ...['grass', 'path', 'water', 'room-floor', 'room-wall', 'forest-floor', 'sand'].map((id, index) =>
    asset(`town-${id}`, ['嫩綠草地', '暖石小徑', '溪水', '淺木地板', '奶油牆面', '苔蘚林地', '湖畔沙灘'][index], 'terrain', getTownSprite(`town-${id}`))),
  townHouse('town-cafe', '小麥咖啡館'), townHouse('town-market', '山谷雜貨鋪'),
  townHouse('town-library', '森林書屋'), townHouse('town-florist', '花房工坊'),
  townHouse('town-home-river', '溪畔小屋'), townHouse('town-home-hill', '山坡小屋'),
  townHouse('town-apartment', '舊晨光大樓（五層）'), townHouse('town-apartment-a', '晨光大樓'), townHouse('town-apartment-b', '星光大樓'), townHouse('town-home-pine', '松林小屋'),
  townHouse('town-bakery', '晨光麵包坊'), townHouse('town-post-office', '小鎮郵局'),
  townHouse('town-police', '湖畔警察局'), townHouse('town-fire-station', '湖畔消防局', 5),
  // 樓梯是室內的傳送點，人要能站上去，所以沒有碰撞。
  // 定位點在樓梯口（人站的那一格），所以樓梯物件和傳送點位置相同。
  { ...townProp('town-stairs-up', '往上的樓梯', 'portal', 5, 6), anchor: { x: 2, y: 6 } },
  { ...townProp('town-stairs-down', '往下的樓梯', 'portal', 5, 4), anchor: { x: 2, y: 2 } },
  townProp('town-mailbox-wall', '公寓信箱牆', 'furniture', 6, 5, solid(6, 5)),
  townProp('town-moving-boxes', '搬家紙箱', 'decor', 4, 3, solid(4, 3)),
  // 現代電梯大樓：電梯和住戶大門都是室內傳送點，定位點在門前站的那一格。
  { ...townProp('town-elevator', '電梯', 'portal', 5, 7), anchor: { x: 2, y: 8 } },
  { ...townProp('town-elevator-open', '電梯（門打開）', 'decor', 5, 7), anchor: { x: 2, y: 8 } },
  // 搭電梯到其他樓層的按鈕：疊在電梯門前，本身不畫出來。
  { ...townProp('town-elevator-call', '電梯樓層按鈕', 'portal', 1, 1) },
  { ...townProp('town-unit-door', '住戶大門', 'portal', 4, 7), anchor: { x: 2, y: 8 } },
  { ...townProp('town-unit-door-open', '住戶大門（門打開）', 'decor', 4, 7), anchor: { x: 2, y: 8 } },
  townProp('town-lobby-counter', '大廳管理櫃台', 'furniture', 7, 5, solid(7, 5)),
  townProp('town-tree', '圓冠樹', 'decor', 6, 9, solid(6, 9)),
  townProp('town-flowerbed', '花圃', 'decor', 6, 3, solid(6, 3)),
  townProp('town-bench', '長椅', 'furniture', 6, 4, solid(6, 4)),
  townProp('town-fountain', '廣場噴泉', 'decor', 8, 8, [{ x: 1, y: 3, width: 6, height: 5 }]),
  townProp('town-bridge', '木橋', 'decor', 16, 6),
  townProp('town-fence', '木柵欄', 'decor', 6, 3, solid(6, 3)),
  townFurniture('town-bed', '拼布床', 61, 65), townFurniture('town-kitchen', '鄉村廚房', 97, 51),
  townFurniture('town-dining-table', '木餐桌', 61, 49), townFurniture('town-stool', '圓木凳', 28, 32),
  townFurniture('town-flower-workbench', '花藝工作桌', 60, 53), townFurniture('town-grocery-shelf', '雜貨貨架', 65, 95),
  townFurniture('town-reading-desk', '閱讀書桌', 52, 47), townFurniture('town-bookcase', '開放書架', 55, 96),
  townFurniture('town-couch', '布面長沙發', 76, 43), townFurniture('town-easel', '畫架', 40, 85),
  townFurniture('town-coffee-counter', '淺木咖啡吧台', 231, 56),
  // 放在吧台上：不另外擋路。
  { ...townFurniture('town-coffee-machine', '手沖咖啡工作站', 17, 29), defaultCollision: [] },
  townFurniture('town-pastry-case', '晨光甜點櫃', 40, 50),
  townFurniture('town-sideboard', '陶器餐邊櫃', 57, 48),
  townFurniture('town-cafe-chair', '軟墊木餐椅', 24, 46),
  townProp('town-window', '亞麻簾木窗', 'decor', 8, 6),
  townProp('town-rug', '苔綠編織地毯', 'decor', 12, 8),
  townProp('town-round-rug', '陶土地織圓毯', 'decor', 8, 8),
  townProp('town-pendant', '暖光黃銅吊燈', 'decor', 4, 6),
  townProp('town-wall-art', '植物木框畫', 'decor', 6, 5),
  // 比人矮一截（人約 72 像素高）。
  townProp('town-room-plant', '陶盆綠植', 'decor', 3, 4, solid(3, 4)),
  townProp('town-market-stall', '條紋蔬果攤', 'furniture', 9, 8, solid(9, 8)),
  townProp('town-street-lamp', '暖光街燈', 'decor', 3, 7, [{ x: 1, y: 6, width: 1, height: 1 }]),
  townProp('town-mailbox', '小屋信箱', 'decor', 3, 4, solid(3, 4)),
  townProp('town-signpost', '街角木指路牌', 'decor', 4, 5, solid(4, 5)),
  townProp('town-notice-board', '小鎮布告欄', 'decor', 5, 5, [{ x: 0, y: 4, width: 5, height: 1 }]),
  townProp('town-crates', '新鮮蔬果木箱', 'decor', 5, 4, solid(5, 4)),
  townProp('town-garden-bed', '鄰里菜圃', 'decor', 8, 4, solid(8, 4)),
  townProp('town-patio-table', '庭院遮陽傘桌', 'furniture', 8, 9, [{ x: 3, y: 6, width: 2, height: 3 }]),
  townProp('town-shrub', '矮花灌叢', 'decor', 6, 3, solid(6, 3)),
  townProp('town-pier', '釣魚棧橋', 'decor', 5, 9),
  townProp('town-boulder', '青苔岩石', 'decor', 4, 3, solid(4, 3)),
  townProp('town-lookout', '山頂觀景台', 'decor', 8, 7),
  townProp('town-picnic', '格紋野餐墊', 'decor', 5, 3),
  townProp('town-reeds', '湖邊蘆葦', 'decor', 3, 3),
  townProp('town-craft-stall', '手作市集攤', 'furniture', 9, 8, solid(9, 8)),
  townProp('town-snack-cart', '小吃推車', 'furniture', 6, 6, solid(6, 6)),
  townProp('town-pine', '高大松樹', 'decor', 6, 11, solid(6, 11)),
  townProp('town-rowboat', '小木船', 'decor', 5, 3),
  townProp('town-fire-engine', '紅色消防車', 'decor', 6, 5, solid(6, 5)),
  townProp('town-hydrant', '消防栓', 'decor', 2, 2, solid(2, 2)),
  townProp('town-police-bike', '巡邏腳踏車', 'decor', 4, 3),
  townProp('town-police-car', '警車', 'decor', 5, 4),
  townProp('town-rental-bike', '公共腳踏車', 'decor', 3, 2),
  townProp('town-bike-station', '公共腳踏車租借站', 'decor', 8, 4),
  // 交通工具維修站：車庫和工具牆擋住，門口修車架那一排人可以走到旁邊。
  townProp('town-repair-station', '交通工具維修站', 'decor', 12, 8, [{ x: 0, y: 0, width: 12, height: 7 }]),
  townProp('town-trail-arch', '登山步道口', 'decor', 7, 6, [{ x: 0, y: 5, width: 1, height: 1 }, { x: 6, y: 5, width: 1, height: 1 }]),
  ...themePropAssets(),
  ...shopPropAssets(),
  ...homePropAssets(),
]

/**
 * 主題擺設（祭典燈籠、婚禮拱門、雪人……）：只有選了那個主題的小鎮會擺出來。
 * 佔地寬度照圖的寬度算，深 3 個半格；擋住最下面 2 排，平放在地上的（毯子、乾裂的地）不擋路。
 */
/** 店家的家具與牆上擺設（Codex 畫的）；footprint 是佔地（半格），掛在牆上的不擋路。 */
export function shopPropAssetId(id: string) { return `town-shop-${id}` }
function shopPropAssets(): AssetDefinition[] {
  return Object.entries(shopPropSizes).map(([key, { name, width, height, footprint: [w, h], wall }]) => {
    const id = shopPropAssetId(key)
    return { ...asset(id, name, wall ? 'decor' : 'furniture', getTownSprite(id), w, h, wall ? [] : solid(w, h)),
      visualSizeByRotation: fixedVisualSize(width, height) }
  })
}

/** 住家的家具（Codex 畫的）：footprint 是貼地的佔地（半格），圖往上長。 */
export function homePropAssetId(id: string) { return `town-home-${id}` }
function homePropAssets(): AssetDefinition[] {
  return Object.entries(homePropSizes).map(([key, { name, width, height, footprint: [w, h] }]) => {
    const id = homePropAssetId(key)
    return { ...asset(id, name, 'furniture', getTownSprite(id), w, h, solid(w, h)), visualSizeByRotation: fixedVisualSize(width, height) }
  })
}

function themePropAssets(): AssetDefinition[] {
  return Object.entries(themePropSizes).map(([key, { name, width, height, flat }]) => {
    const id = themePropAssetId(key)
    const footprint = Math.max(2, Math.round(width / 12))
    return {
      ...asset(id, name, 'decor', getTownSprite(id), footprint, THEME_PROP_DEPTH, flat ? [] : solid(footprint, THEME_PROP_DEPTH)),
      visualSizeByRotation: fixedVisualSize(width, height),
    }
  })
}

export const assets: readonly AssetDefinition[] = [
  ...cafeAssets,
  asset('grass', '苔綠草地', 'terrain', grassSrc),
  asset('road', '暖石步道', 'terrain', roadSrc),
  asset('house', '木屋', 'building', houseSrc, 6, 6),
  asset('table', '戶外木桌', 'furniture', tableSrc, 4, 2),
  asset('portal', '場景入口', 'portal', portalSrc),
  asset('interaction', '互動標記', 'interaction', interactionSrc),
  asset('spawn', '出生標記', 'spawn', spawnSrc),
  ...townAssets,
]

const assetsById = new Map(assets.map((definition) => [definition.id, definition]))

export function getAsset(assetId: string): AssetDefinition {
  return assetsById.get(assetId) ?? {
    ...asset('placeholder', 'Missing asset', 'decor', placeholderSrc),
    id: assetId,
    kind: 'placeholder',
  }
}

export const getAssetSource = (assetDefinition: AssetDefinition, rotation: CardinalRotation): string =>
  assetDefinition.directionalSources?.[rotation] ?? assetDefinition.src
