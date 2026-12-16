/**
 * 主題擺設：開場選的主題會在街上多擺一些東西（祭典的舞台和燈籠、婚禮拱門、雪人……），
 * 也會收起幾樣不合時宜的東西（乾旱時湖上的小船、暴風雨前的市集攤子）。
 *
 * 店裡和公共空間也會跟著佈置：牆上換成應景的掛飾（取代原本的掛畫），角落多擺一兩樣東西。
 *
 * 只改這場遊戲用的地圖，原本的地圖不動；換主題或回到平常的日子就恢復原樣。
 * 擺設都放在草地上，不擋住店門口和大家平常會去站的地方（測試會檢查）。
 */
import { getAsset, THEME_PROP_DEPTH, themePropAssetId } from '../assets/manifest'
import type { MapObject, MapProject } from './mapProject'

/** 一件擺設：擺在哪裡用「底邊中間」那一點的半格座標。 */
type Placement = readonly [prop: string, centerX: number, bottomY: number]

/** 室內的一件擺設：哪個場景，再加上和街上一樣的擺法。 */
type RoomPlacement = readonly [sceneId: string, prop: string, centerX: number, bottomY: number]

export interface ThemeDecor {
  add: readonly Placement[]
  /** 這個主題要收起來的原有擺設（只收沒有人會去用的裝飾）。 */
  hide?: readonly string[]
  /** 店裡和公共空間的擺設。 */
  rooms?: readonly RoomPlacement[]
}

// 常用的空地（半格座標，底邊中間）。
/** 廣場西北邊的草地，靠大街。 */
const NORTH_LAWN_LEFT = [23, 35] as const
const NORTH_LAWN_RIGHT = [31, 35] as const
/** 大街南邊、花房上方的長條草地。 */
const WEST_LAWN_LEFT = [21, 46] as const
const WEST_LAWN_RIGHT = [30, 46] as const
/** 雜貨鋪東邊的草地。 */
const MARKET_LAWN = [70, 27] as const
/** 湖畔草地。 */
const LAKE_LAWN_A = [55, 109] as const
const LAKE_LAWN_B = [65, 104] as const
const LAKE_LAWN_C = [56, 121] as const
const LAKE_LAWN_D = [64, 127] as const
/** 書屋前的草地。 */
const LIBRARY_LAWN = [83, 29] as const
/** 咖啡館門邊。 */
const CAFE_DOOR = [26, 25] as const
/** 小鎮東邊入口（大街南側）。 */
const TOWN_GATE = [116, 47] as const

const at = (prop: string, [x, y]: readonly [number, number], dx = 0, dy = 0): Placement => [prop, x + dx, y + dy]

/** 掛在牆上的擺設：取代那間的掛畫，不佔地板。 */
export const WALL_PROPS: ReadonlySet<string> = new Set([
  'garland-lanterns', 'garland-hearts', 'garland-flags', 'newyear-wall', 'snowflake-garland', 'ghost-garland', 'harvest-wreath', 'treasure-map-wall',
])
/** 掛畫的位置（底邊中間）。 */
const WALL_BOTTOM = 4
const WALLS: Readonly<Record<string, number>> = {
  'cafe-interior': 16, 'market-interior': 14, 'library-interior': 16, 'florist-interior': 14,
  'police-station': 16, 'fire-station': 14, 'apartment-lobby': 20,
}
const wall = (sceneId: string, prop: string): RoomPlacement => [sceneId, prop, WALLS[sceneId], WALL_BOTTOM]

// 室內的空角落（半格座標，底邊中間）。
const CAFE_CORNER = ['cafe-interior', 29, 21] as const
const MARKET_AISLE = ['market-interior', 16, 13] as const
const LIBRARY_NOOK = ['library-interior', 5, 22] as const
const FLORIST_NOOK = ['florist-interior', 20, 20] as const
const POLICE_NOOK = ['police-station', 22, 13] as const
const FIRE_NOOK = ['fire-station', 11, 12] as const
const LOBBY_CORNER = ['apartment-lobby', 24, 17] as const
const put = (prop: string, [sceneId, x, y]: readonly [string, number, number]): RoomPlacement => [sceneId, prop, x, y]

const LAKE_BOATS = ['lake-rowboat', 'lake-rowboat-east'] as const
const FLOWER_BEDS = ['flowers-0', 'flowers-1', 'flowers-2', 'flowers-4', 'flowers-5', 'apartment-flowers-a', 'apartment-flowers-b'] as const

export const THEME_DECOR: Readonly<Record<string, ThemeDecor>> = {
  festival: { add: [at('festival-stage', NORTH_LAWN_LEFT), at('food-booth', NORTH_LAWN_RIGHT, 2), at('lantern-string', WEST_LAWN_LEFT, 4), at('lantern-string', MARKET_LAWN)], rooms: [wall('cafe-interior', 'garland-lanterns'), wall('market-interior', 'garland-flags'), put('firework-crate', LOBBY_CORNER)] },
  concert: { add: [at('festival-stage', NORTH_LAWN_LEFT), at('speakers', NORTH_LAWN_RIGHT, 1), at('lantern-string', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-lanterns'), put('speakers', CAFE_CORNER), wall('apartment-lobby', 'garland-flags')] },
  cooking: { add: [at('cooking-table', NORTH_LAWN_LEFT), at('food-booth', NORTH_LAWN_RIGHT, 2), at('cooking-table', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-lanterns'), put('cooking-table', MARKET_AISLE), put('cooking-table', FIRE_NOOK)] },
  sports: { add: [at('finish-arch', NORTH_LAWN_LEFT, 2), at('tug-rope', LAKE_LAWN_A)], rooms: [wall('cafe-interior', 'garland-flags'), put('trophy-shelf', CAFE_CORNER), put('trophy-shelf', FIRE_NOOK)] },
  fishing: { add: [at('weigh-station', LAKE_LAWN_A), at('bait-cooler', LAKE_LAWN_B)], rooms: [put('bait-cooler', MARKET_AISLE), put('trophy-shelf', CAFE_CORNER)] },
  art: { add: [at('easels', NORTH_LAWN_LEFT, 1), at('sculpture', NORTH_LAWN_RIGHT, 2), at('easels', WEST_LAWN_LEFT, 4)], rooms: [wall('library-interior', 'garland-flags'), put('easels', LIBRARY_NOOK), put('sculpture', CAFE_CORNER)] },
  tourist: { add: [at('welcome-arch', TOWN_GATE), at('camera-crew', NORTH_LAWN_RIGHT, 1)], rooms: [wall('apartment-lobby', 'garland-flags'), put('welcome-banner', LOBBY_CORNER), put('suitcases', CAFE_CORNER)] },
  fleamarket: { add: [at('flea-stall', NORTH_LAWN_LEFT), at('flea-rack', NORTH_LAWN_RIGHT, 2), at('flea-stall', WEST_LAWN_LEFT, 4)], rooms: [wall('market-interior', 'garland-flags'), put('flea-rack', MARKET_AISLE), put('book-cart', LIBRARY_NOOK)] },
  movienight: { add: [at('movie-screen', LAKE_LAWN_C), at('projector-blankets', LAKE_LAWN_D, 2)], rooms: [wall('apartment-lobby', 'garland-lanterns'), put('tea-table', CAFE_CORNER)] },
  romance: { add: [at('love-arch', LAKE_LAWN_A), at('tea-table', NORTH_LAWN_RIGHT, 1)], rooms: [wall('cafe-interior', 'garland-hearts'), put('blossom-vase', CAFE_CORNER), put('wedding-bouquets', FLORIST_NOOK)] },
  wedding: { add: [at('wedding-arch', NORTH_LAWN_LEFT), at('wedding-cake', NORTH_LAWN_RIGHT, 2), at('wedding-chairs', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-hearts'), wall('florist-interior', 'garland-hearts'), put('wedding-bouquets', FLORIST_NOOK), put('wedding-cake', CAFE_CORNER)] },
  reunion: { add: [at('welcome-arch', TOWN_GATE), at('photo-board', NORTH_LAWN_RIGHT, 1), at('suitcases', CAFE_DOOR)], rooms: [wall('apartment-lobby', 'garland-flags'), put('welcome-banner', LOBBY_CORNER), put('photo-board', CAFE_CORNER)] },
  election: { add: [at('podium', NORTH_LAWN_LEFT), at('ballot-box', NORTH_LAWN_RIGHT, 1), at('campaign-signs', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-flags'), put('ballot-box', LOBBY_CORNER), put('campaign-signs', LIBRARY_NOOK)] },
  feud: { add: [at('bridge-model', NORTH_LAWN_RIGHT, 1), at('protest-signs', WEST_LAWN_LEFT, 4), at('protest-signs', LIBRARY_LAWN)], rooms: [put('bridge-model', CAFE_CORNER), put('protest-signs', LIBRARY_NOOK)] },
  rivalry: { add: [at('cafe-sign', CAFE_DOOR), at('bread-sign', MARKET_LAWN, -6)], rooms: [put('cafe-sign', CAFE_CORNER), put('bread-sign', MARKET_AISLE)] },
  rumor: { add: [at('rumor-board', NORTH_LAWN_RIGHT, 1), at('tea-table', WEST_LAWN_RIGHT)], rooms: [put('rumor-board', CAFE_CORNER), put('tea-table', LIBRARY_NOOK)] },
  mystery: { add: [at('clue-board', NORTH_LAWN_RIGHT, 1), at('police-tape', WEST_LAWN_RIGHT)], rooms: [wall('police-station', 'treasure-map-wall'), put('clue-board', POLICE_NOOK)] },
  treasure: { add: [at('dig-site', LAKE_LAWN_A), at('treasure-chest', LAKE_LAWN_C), at('dig-site', NORTH_LAWN_LEFT)], rooms: [wall('library-interior', 'treasure-map-wall'), wall('cafe-interior', 'treasure-map-wall'), put('treasure-chest', LIBRARY_NOOK)] },
  ghost: { add: [at('spooky-lanterns', LIBRARY_LAWN), at('ghost-sign', LIBRARY_LAWN, 4)], rooms: [wall('library-interior', 'ghost-garland'), wall('cafe-interior', 'ghost-garland'), put('spooky-lanterns', LIBRARY_NOOK)] },
  lostcat: { add: [at('lost-cat-poster', WEST_LAWN_LEFT), at('cat-bowls', WEST_LAWN_RIGHT), at('lost-cat-poster', MARKET_LAWN)], rooms: [put('cat-bowls', CAFE_CORNER), put('lost-cat-poster', POLICE_NOOK)] },
  letters: { add: [at('red-mailbox', WEST_LAWN_RIGHT), at('letter-tree', NORTH_LAWN_RIGHT, 1)], rooms: [wall('cafe-interior', 'garland-hearts'), put('red-mailbox', LOBBY_CORNER), put('letter-tree', LIBRARY_NOOK)] },
  lights: { add: [at('telescope', LAKE_LAWN_A), at('campfire', [21, 140])], rooms: [wall('cafe-interior', 'garland-lanterns'), put('telescope', LIBRARY_NOOK)] },
  stranger: { add: [at('suitcases', CAFE_DOOR), at('tea-table', NORTH_LAWN_RIGHT, 1)], rooms: [put('suitcases', CAFE_CORNER), put('tea-table', LOBBY_CORNER)] },
  blackout: { add: [at('generator', NORTH_LAWN_RIGHT, 1), at('candle-lanterns', WEST_LAWN_LEFT, 4), at('candle-lanterns', MARKET_LAWN)], rooms: [put('supply-crate', CAFE_CORNER), put('generator', FIRE_NOOK), put('candle-lanterns', LIBRARY_NOOK)] },
  flu: { add: [at('soup-stand', NORTH_LAWN_RIGHT, 1), at('water-station', WEST_LAWN_RIGHT)], rooms: [put('medicine-box', POLICE_NOOK), put('medicine-box', FIRE_NOOK), put('soup-stand', CAFE_CORNER)] },
  drought: { add: [at('dry-earth', LAKE_LAWN_A), at('water-tanks', WEST_LAWN_RIGHT)], hide: [...LAKE_BOATS, 'hill-vegetables'], rooms: [put('water-tanks', FIRE_NOOK), put('electric-fan', CAFE_CORNER)] },
  storm: { add: [at('sandbags', WEST_LAWN_LEFT, 4), at('storm-boards', NORTH_LAWN_RIGHT, 1), at('sandbags', MARKET_LAWN)], hide: [...LAKE_BOATS, 'market-stall-a', 'market-stall-b'], rooms: [put('supply-crate', FIRE_NOOK), put('supply-crate', MARKET_AISLE), put('storm-boards', LOBBY_CORNER)] },
  heatwave: { add: [at('parasol', LAKE_LAWN_A), at('water-station', WEST_LAWN_RIGHT), at('parasol', NORTH_LAWN_RIGHT, 1)], rooms: [put('electric-fan', CAFE_CORNER), put('electric-fan', LIBRARY_NOOK), put('water-station', LOBBY_CORNER)] },
  cleanup: { add: [at('trash-bags', WEST_LAWN_LEFT, 4), at('cleaning-cart', NORTH_LAWN_RIGHT, 1), at('trash-bags', LAKE_LAWN_B)], rooms: [put('cleaning-cart', FIRE_NOOK), put('trash-bags', MARKET_AISLE)] },
  blossom: { add: [at('blossom-tree', LAKE_LAWN_A), at('blossom-tree', [126, 153]), at('blossom-tree', NORTH_LAWN_LEFT)], rooms: [put('blossom-vase', CAFE_CORNER), put('blossom-vase', FLORIST_NOOK), put('blossom-vase', LOBBY_CORNER)] },
  harvest: { add: [at('hay-bales', NORTH_LAWN_LEFT), at('harvest-cart', NORTH_LAWN_RIGHT, 2), at('hay-bales', WEST_LAWN_LEFT, 4)], rooms: [wall('market-interior', 'harvest-wreath'), wall('cafe-interior', 'harvest-wreath'), put('hay-bales', MARKET_AISLE)] },
  // 雪還沒下（下不下得成看結局），草地上不會先有雪人：擺的是過冬的柴火和取暖的營火。
  firstsnow: { add: [at('firewood', NORTH_LAWN_RIGHT, 1), at('firewood', WEST_LAWN_RIGHT), at('campfire', LAKE_LAWN_A)], hide: FLOWER_BEDS, rooms: [wall('cafe-interior', 'snowflake-garland'), wall('apartment-lobby', 'snowflake-garland'), put('firewood', FIRE_NOOK)] },
  newyear: { add: [at('newyear-lanterns', NORTH_LAWN_LEFT, 1), at('firework-crate', NORTH_LAWN_RIGHT, 2), at('newyear-lanterns', MARKET_LAWN)], rooms: [wall('cafe-interior', 'newyear-wall'), wall('apartment-lobby', 'newyear-wall'), put('firework-crate', MARKET_AISLE)] },
  garden: { add: [at('veg-plot', [52, 133]), at('veg-plot', [64, 133]), at('scarecrow', LAKE_LAWN_B)], rooms: [wall('florist-interior', 'harvest-wreath'), put('scarecrow', FLORIST_NOOK), put('veg-plot', MARKET_AISLE)] },
  band: { add: [at('drum-kit', NORTH_LAWN_LEFT), at('speakers', NORTH_LAWN_RIGHT, 1)], rooms: [wall('cafe-interior', 'garland-flags'), put('drum-kit', CAFE_CORNER), put('speakers', LIBRARY_NOOK)] },
  bookclub: { add: [at('book-cart', LIBRARY_LAWN), at('reading-corner', LAKE_LAWN_A)], rooms: [put('book-cart', LIBRARY_NOOK), put('tea-table', CAFE_CORNER)] },
  health: { add: [at('exercise-bars', LAKE_LAWN_A), at('step-board', NORTH_LAWN_RIGHT, 1)], rooms: [put('step-board', FIRE_NOOK), put('medicine-box', POLICE_NOOK), put('water-station', LOBBY_CORNER)] },
  shop: { add: [at('sale-cart', MARKET_LAWN), at('support-banner', WEST_LAWN_LEFT, 4)], rooms: [wall('market-interior', 'garland-flags'), put('sale-cart', MARKET_AISLE)] },
  kite: { add: [at('finish-arch', NORTH_LAWN_LEFT, 2), at('parasol', LAKE_LAWN_A)], rooms: [wall('cafe-interior', 'garland-flags'), put('trophy-shelf', CAFE_CORNER)] },
  nightmarket: { add: [at('food-booth', NORTH_LAWN_RIGHT, 2), at('lantern-string', WEST_LAWN_LEFT, 4), at('lantern-string', MARKET_LAWN)], rooms: [wall('market-interior', 'garland-lanterns'), put('cooking-table', MARKET_AISLE)] },
  talentshow: { add: [at('festival-stage', NORTH_LAWN_LEFT), at('speakers', NORTH_LAWN_RIGHT, 1)], rooms: [wall('apartment-lobby', 'garland-flags'), put('speakers', CAFE_CORNER)] },
  photo: { add: [at('easels', NORTH_LAWN_LEFT, 1), at('camera-crew', [113, 139])], rooms: [wall('library-interior', 'garland-flags'), put('photo-board', CAFE_CORNER)] },
  kindness: { add: [at('support-banner', WEST_LAWN_LEFT, 4), at('tea-table', NORTH_LAWN_RIGHT, 1)], rooms: [wall('apartment-lobby', 'garland-hearts'), put('welcome-banner', LOBBY_CORNER)] },
  giftswap: { add: [at('tea-table', NORTH_LAWN_RIGHT, 1), at('lantern-string', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-hearts'), put('tea-table', LOBBY_CORNER)] },
  jobswap: { add: [at('rumor-board', NORTH_LAWN_RIGHT, 1), at('cafe-sign', CAFE_DOOR)], rooms: [put('cafe-sign', CAFE_CORNER), put('bread-sign', MARKET_AISLE)] },
  timecapsule: { add: [at('dig-site', NORTH_LAWN_LEFT), at('photo-board', NORTH_LAWN_RIGHT, 1)], rooms: [wall('library-interior', 'treasure-map-wall'), put('photo-board', CAFE_CORNER)] },
  statue: { add: [at('police-tape', WEST_LAWN_RIGHT), at('clue-board', NORTH_LAWN_RIGHT, 1)], rooms: [wall('police-station', 'treasure-map-wall'), put('clue-board', POLICE_NOOK)] },
  radio: { add: [at('speakers', NORTH_LAWN_RIGHT, 1), at('telescope', LAKE_LAWN_A)], rooms: [put('speakers', LIBRARY_NOOK), put('clue-board', POLICE_NOOK)] },
  dragonboat: { add: [at('finish-arch', NORTH_LAWN_LEFT, 2), at('bait-cooler', LAKE_LAWN_B)], rooms: [wall('cafe-interior', 'garland-flags'), put('cooking-table', MARKET_AISLE)] },
  midautumn: { add: [at('campfire', LAKE_LAWN_B), at('telescope', LAKE_LAWN_A), at('lantern-string', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-lanterns'), put('tea-table', LOBBY_CORNER)] },
  halloween: { add: [at('spooky-lanterns', LIBRARY_LAWN), at('hay-bales', NORTH_LAWN_LEFT)], rooms: [wall('cafe-interior', 'ghost-garland'), put('spooky-lanterns', LIBRARY_NOOK)] },
  christmas: { add: [at('lantern-string', WEST_LAWN_LEFT, 4), at('snowman', NORTH_LAWN_RIGHT, 1), at('lantern-string', MARKET_LAWN)], rooms: [wall('apartment-lobby', 'snowflake-garland'), put('tea-table', CAFE_CORNER)] },
  apprentice: { add: [at('cooking-table', NORTH_LAWN_LEFT), at('easels', WEST_LAWN_LEFT, 4)], rooms: [put('cooking-table', MARKET_AISLE), put('easels', LIBRARY_NOOK)] },
  quiz: { add: [at('podium', NORTH_LAWN_LEFT), at('step-board', NORTH_LAWN_RIGHT, 1)], rooms: [put('book-cart', LIBRARY_NOOK), put('trophy-shelf', CAFE_CORNER)] },
  mural: { add: [at('easels', NORTH_LAWN_LEFT, 1), at('storm-boards', NORTH_LAWN_RIGHT, 1)], rooms: [wall('library-interior', 'garland-flags'), put('easels', LIBRARY_NOOK)] },
  pavilion: { add: [at('firewood', WEST_LAWN_RIGHT), at('bridge-model', NORTH_LAWN_RIGHT, 1)], rooms: [put('bridge-model', CAFE_CORNER), put('supply-crate', FIRE_NOOK)] },
  fundraise: { add: [at('sale-cart', MARKET_LAWN), at('book-cart', LIBRARY_LAWN)], rooms: [wall('library-interior', 'garland-flags'), put('book-cart', LIBRARY_NOOK)] },
  bridge: { add: [at('sandbags', WEST_LAWN_LEFT, 4), at('storm-boards', NORTH_LAWN_RIGHT, 1), at('sandbags', MARKET_LAWN)], rooms: [put('supply-crate', MARKET_AISLE), put('supply-crate', FIRE_NOOK)] },
  mosquito: { add: [at('trash-bags', WEST_LAWN_LEFT, 4), at('water-tanks', WEST_LAWN_RIGHT)], rooms: [put('electric-fan', CAFE_CORNER), put('medicine-box', POLICE_NOOK)] },
  monkey: { add: [at('police-tape', WEST_LAWN_RIGHT), at('harvest-cart', NORTH_LAWN_RIGHT, 2)], rooms: [put('supply-crate', MARKET_AISLE), put('medicine-box', FIRE_NOOK)] },
  wish: { add: [at('lantern-string', WEST_LAWN_LEFT, 4), at('letter-tree', NORTH_LAWN_RIGHT, 1)], rooms: [wall('cafe-interior', 'garland-lanterns'), put('blossom-vase', LOBBY_CORNER)] },
  catmayor: { add: [at('cat-bowls', WEST_LAWN_RIGHT), at('podium', NORTH_LAWN_LEFT)], rooms: [put('cat-bowls', CAFE_CORNER), put('campaign-signs', LIBRARY_NOOK)] },
  dreams: { add: [at('telescope', LAKE_LAWN_A), at('candle-lanterns', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-lanterns'), put('candle-lanterns', LIBRARY_NOOK)] },
  backwards: { add: [at('rumor-board', NORTH_LAWN_RIGHT, 1), at('support-banner', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-flags'), put('welcome-banner', LOBBY_CORNER)] },
  campout: { add: [at('campfire', [85, 140]), at('telescope', LAKE_LAWN_A)], rooms: [put('firewood', FIRE_NOOK), put('supply-crate', CAFE_CORNER)] },
  petshow: { add: [at('cat-bowls', WEST_LAWN_RIGHT), at('finish-arch', NORTH_LAWN_LEFT, 2)], rooms: [put('cat-bowls', CAFE_CORNER), put('trophy-shelf', FIRE_NOOK)] },
  apology: { add: [at('tea-table', NORTH_LAWN_RIGHT, 1), at('support-banner', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-hearts'), put('tea-table', LIBRARY_NOOK)] },
  visiting: { add: [at('welcome-arch', TOWN_GATE), at('tea-table', NORTH_LAWN_RIGHT, 1)], rooms: [wall('apartment-lobby', 'garland-flags'), put('welcome-banner', LOBBY_CORNER)] },
  footprints: { add: [at('police-tape', WEST_LAWN_RIGHT), at('dig-site', LAKE_LAWN_A)], rooms: [wall('library-interior', 'treasure-map-wall'), put('clue-board', POLICE_NOOK)] },
  clock: { add: [at('clue-board', NORTH_LAWN_RIGHT, 1), at('candle-lanterns', WEST_LAWN_LEFT, 4)], rooms: [wall('police-station', 'treasure-map-wall'), put('candle-lanterns', LIBRARY_NOOK)] },
  watermelon: { add: [at('parasol', LAKE_LAWN_A), at('food-booth', NORTH_LAWN_RIGHT, 2)], rooms: [put('electric-fan', CAFE_CORNER), put('water-station', LOBBY_CORNER)] },
  lanternfest: { add: [at('newyear-lanterns', NORTH_LAWN_LEFT, 1), at('lantern-string', MARKET_LAWN)], rooms: [wall('cafe-interior', 'garland-lanterns'), wall('apartment-lobby', 'newyear-wall')] },
  plumrain: { add: [at('sandbags', WEST_LAWN_LEFT, 4), at('storm-boards', NORTH_LAWN_RIGHT, 1)], rooms: [put('electric-fan', LIBRARY_NOOK), put('supply-crate', MARKET_AISLE)] },
  bike: { add: [at('finish-arch', NORTH_LAWN_LEFT, 2), at('water-station', WEST_LAWN_RIGHT), at('support-banner', [85, 140])], rooms: [put('trophy-shelf', CAFE_CORNER), put('step-board', FIRE_NOOK)] },
  cookbook: { add: [at('cooking-table', NORTH_LAWN_LEFT), at('food-booth', NORTH_LAWN_RIGHT, 2)], rooms: [put('cooking-table', MARKET_AISLE), put('book-cart', LIBRARY_NOOK)] },
  fog: { add: [at('candle-lanterns', WEST_LAWN_LEFT, 4), at('candle-lanterns', MARKET_LAWN)], rooms: [put('candle-lanterns', LIBRARY_NOOK), put('supply-crate', FIRE_NOOK)] },
  wasps: { add: [at('police-tape', WEST_LAWN_RIGHT), at('storm-boards', NORTH_LAWN_RIGHT, 1)], rooms: [put('medicine-box', FIRE_NOOK), put('medicine-box', POLICE_NOOK)] },
  parrot: { add: [at('rumor-board', NORTH_LAWN_RIGHT, 1), at('tea-table', WEST_LAWN_RIGHT)], rooms: [wall('florist-interior', 'garland-flags'), put('tea-table', LIBRARY_NOOK)] },
  aroma: { add: [at('food-booth', NORTH_LAWN_RIGHT, 2), at('lantern-string', WEST_LAWN_LEFT, 4)], rooms: [put('bread-sign', MARKET_AISLE), put('wedding-cake', CAFE_CORNER)] },
  quietday: { add: [at('reading-corner', LAKE_LAWN_A), at('book-cart', LIBRARY_LAWN)], rooms: [put('book-cart', LIBRARY_NOOK), put('tea-table', CAFE_CORNER)] },
  lookalike: { add: [at('photo-board', NORTH_LAWN_RIGHT, 1), at('easels', WEST_LAWN_LEFT, 4)], rooms: [wall('cafe-interior', 'garland-flags'), put('photo-board', CAFE_CORNER)] },
}

const footprintWidth = (assetId: string) => getAsset(assetId).sizeInHalfGrid.width

/** 一個主題要擺的東西（已換成地圖上的物件）。不給場景就是街上的；給了就是那間屋子裡的。 */
export function themeDecorObjects(themeId: string, sceneId?: string): MapObject[] {
  const decor = THEME_DECOR[themeId]
  const placements: readonly Placement[] = sceneId === undefined
    ? decor?.add ?? []
    : (decor?.rooms ?? []).filter(([room]) => room === sceneId).map(([, prop, x, y]) => [prop, x, y] as const)
  return placements.map(([prop, centerX, bottomY], index) => {
    const assetId = themePropAssetId(prop)
    const asset = getAsset(assetId)
    return {
      id: sceneId === undefined ? `theme-${themeId}-${index}` : `theme-${themeId}-${sceneId}-${index}`, assetId, name: asset.name,
      position: { x: Math.round(centerX - footprintWidth(assetId) / 2), y: bottomY - THEME_PROP_DEPTH },
      layerId: 'objects', visible: true, locked: false, rotation: 0,
      collision: asset.defaultCollision.map((rect) => ({ ...rect })), interaction: null,
    }
  })
}

const decorated = new WeakMap<MapProject, Map<string, MapProject>>()

/** 擺上主題擺設的地圖；沒有主題（或主題沒有擺設）就是原本那張。同一張地圖、同一個主題每次拿到同一份。 */
export function withThemeDecor(project: MapProject, themeId: string | undefined): MapProject {
  const decor = themeId ? THEME_DECOR[themeId] : undefined
  if (!themeId || !decor) return project
  const byTheme = decorated.get(project) ?? new Map<string, MapProject>()
  decorated.set(project, byTheme)
  const cached = byTheme.get(themeId)
  if (cached) return cached
  const hidden = new Set([
    ...decor.hide ?? [],
    // 牆上換了掛飾，原本的掛畫就先收起來。
    ...(decor.rooms ?? []).filter(([, prop]) => WALL_PROPS.has(prop)).map(([sceneId]) => `${sceneId}-wall-art`),
  ])
  const rooms = new Set((decor.rooms ?? []).map(([sceneId]) => sceneId))
  const next: MapProject = {
    ...project,
    scenes: project.scenes.map((scene) => {
      const outdoor = scene.kind === 'outdoor'
      if (!outdoor && !rooms.has(scene.id)) return scene
      return {
        ...scene,
        objects: [...scene.objects.filter(({ id }) => !hidden.has(id)), ...themeDecorObjects(themeId, outdoor ? undefined : scene.id)],
      }
    }),
  }
  byTheme.set(themeId, next)
  return next
}
