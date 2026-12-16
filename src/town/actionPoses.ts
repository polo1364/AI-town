import type { MapObject } from '../domain/mapProject'
import { townSource } from '../assets/manifest'
import rodTips from '../assets/town-pose/rod-tips.json'

/**
 * 居民停在某個地點時擺的動作：坐著休息、躺在床上睡覺、坐著釣魚。
 * 動作圖集 src/assets/town-pose/pose-<id>.png：一列 4 格、每格 192×288，順序見 POSE_CELL。
 */

export type ActionPoseKind = 'sit' | 'sitBack' | 'sleep' | 'fish'

/** 圖集裡第幾格。 */
export const POSE_CELL: Record<ActionPoseKind, number> = { sit: 0, sitBack: 1, sleep: 2, fish: 3 }
export const POSE_CELL_SIZE = { width: 192, height: 288 }

/** 坐著、睡覺、釣魚的動作圖集（還沒有圖的居民就照舊站著）。 */
const poseAtlases = import.meta.glob('../assets/town-pose/pose-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export function poseAtlasOf(residentId: string): string | undefined {
  return townSource(`pose-${residentId}`) ?? poseAtlases[`../assets/town-pose/pose-${residentId}.png`]
}

/** 每格裡用來對位的點（格子座標）：坐姿是屁股碰到椅面的地方，睡姿是肩膀下方的切口（藏進被子裡）。 */
export const POSE_PIVOT: Record<ActionPoseKind, { x: number; y: number }> = {
  sit: { x: 96, y: 192 },
  sitBack: { x: 96, y: 192 },
  sleep: { x: 96, y: 236 },
  fish: { x: 110, y: 192 },
}
/** 背面坐：腳垂在座位另一側看不到，畫到這一條線（格子座標）為止。 */
export const SIT_BACK_CUT = 204
/** 釣竿尖端（釣魚格、面朝左時，格子座標）。釣線從這裡垂到水面；每個人的竿子畫得不一樣長。 */
export const ROD_TIP = { x: 16, y: 40 }
export function rodTipOf(residentId: string): { x: number; y: number } {
  return (rodTips as Record<string, { x: number; y: number }>)[residentId] ?? ROD_TIP
}

/** 一個可以擺動作的地點：物件種類、互動、畫面上的範圍（場景像素）。 */
export interface PoseSpot {
  objectId: string
  assetId: string
  action: string
  facing: 'up' | 'down' | 'left' | 'right'
  bounds: { x: number; y: number; width: number; height: number }
  /** 背對我們的椅子前面那張桌子（吃飯時碗盤擺在上面）。 */
  table?: { assetId: string; bounds: { x: number; y: number; width: number; height: number } }
}

export interface ActionPose {
  kind: ActionPoseKind
  /** 面朝右：把面朝左的圖左右翻過來。 */
  mirror: boolean
  /** 對位點在場景裡的位置（像素）。 */
  x: number
  y: number
  spot: PoseSpot
}

/** 擺釣魚姿勢時竿尖在場景裡的位置（像素）；height 是居民畫出來的高度。 */
export function rodTipAt(action: ActionPose, residentId: string, height: number) {
  const width = height * 2 / 3
  const pivot = POSE_PIVOT.fish
  const tip = rodTipOf(residentId)
  const side = action.mirror ? -1 : 1
  return { x: action.x + side * (tip.x - pivot.x) / POSE_CELL_SIZE.width * width, y: action.y + (tip.y - pivot.y) / POSE_CELL_SIZE.height * height }
}

/** 做這些事時就算停在長椅旁也站著（在做運動、巡邏、打掃，不是坐下來休息）。 */
const STANDING_ACTION = /訓練|運動|體操|伸展|跑步|巡|打掃|掃|整理|修|擦|搬|送|發|貼|招呼|指揮/

/** 坐的位置（物件範圍內的比例）。 */
const SEATS: Record<string, { x: number; y: number }> = {
  'town-bench': { x: 0.5, y: 0.62 },
  'town-shop-waiting-bench': { x: 0.5, y: 0.55 },
  'town-couch': { x: 0.5, y: 0.6 },
  'town-home-armchair': { x: 0.5, y: 0.62 },
  // 背對我們的椅子（餐桌前、書桌前）：坐上去就是背影；椅背擋住身體，只露出頭和肩膀（見 SEAT_IN_FRONT）。
  'town-home-chair-back': { x: 0.5, y: 0.24 },
  'town-picnic': { x: 0.3, y: 0.74 },
  'town-boulder': { x: 0.5, y: 0.34 },
}
/** 釣魚坐的位置。 */
const FISHING: Record<string, { x: number; y: number }> = {
  'town-crates': { x: 0.5, y: 0.3 },
  'town-boulder': { x: 0.5, y: 0.34 },
  'town-pier': { x: 0.5, y: 0.86 },
}
/** 睡覺時肩膀（被子邊緣）的位置：頭往上靠在枕頭上。 */
export const PILLOW = { x: 0.5, y: 0.5 }
/** 睡覺時從這裡往下把床（被子）再畫一次，蓋住身體。 */
export const BED_COVER_FROM = 0.44

/** 椅背朝我們的椅子：人坐進去以後，整張椅子再畫一次蓋在人的前面。 */
export const SEAT_IN_FRONT: ReadonlySet<string> = new Set(['town-home-chair-back'])

/** 有互動、能擺動作的物件，用站的位置找得到。 */
export function poseSpotKey(position: { x: number; y: number }) { return `${position.x},${position.y}` }

export function poseSpotsOf(objects: readonly MapObject[], boundsOf: (object: MapObject) => PoseSpot['bounds']) {
  const spots = new Map<string, PoseSpot>()
  const tables = objects.filter(({ visible, assetId }) => visible && assetId in TABLE_TOP).map((object) => ({ assetId: object.assetId, bounds: boundsOf(object) }))
  for (const object of objects) {
    if (!object.interaction || !(object.assetId in SEATS || object.assetId in FISHING || object.assetId === 'town-bed')) continue
    const bounds = boundsOf(object)
    // 椅子前面（畫面上方）、左右有重疊、桌腳落在椅背範圍裡的那張桌子。
    const table = object.assetId === 'town-home-chair-back' ? tables
      .filter((candidate) => {
        const bottom = candidate.bounds.y + candidate.bounds.height
        return candidate.bounds.x < bounds.x + bounds.width && candidate.bounds.x + candidate.bounds.width > bounds.x
          && bottom >= bounds.y - 4 && bottom <= bounds.y + bounds.height - 4
      })
      .sort((left, right) => (right.bounds.y + right.bounds.height) - (left.bounds.y + left.bounds.height))[0] : undefined
    spots.set(poseSpotKey(object.interaction.standAt), {
      objectId: object.id, assetId: object.assetId, action: object.interaction.action, facing: object.interaction.facing, bounds,
      ...(table ? { table } : {}),
    })
  }
  return spots
}

/** 坐在桌前時桌上擺的東西：餐桌擺家常菜，咖啡館、麵包坊擺咖啡和點心。 */
export type Tableware = 'meal' | 'cafe'
export const TABLEWARE_SPRITES: Record<Tableware, string> = { meal: 'town-dishes-meal', cafe: 'town-dishes-cafe' }
const TABLEWARE: Record<string, Tableware> = { '用餐': 'meal', '喝咖啡': 'cafe', '吃剛出爐的麵包': 'cafe' }
/** 桌面在桌子圖裡的高度（從上往下的比例）：碗盤的底放在這裡。 */
const TABLE_TOP: Record<string, number> = { 'town-dining-table': 0.32, 'town-home-side-table': 0.42 }
/** 一組碗盤的寬度（場景像素）：中間空一段，被坐著的人的頭擋住也看得到兩邊的碗和盤子。 */
export const TABLEWARE_WIDTH = 42

/** 坐下來吃飯時，碗盤擺在桌上這個人面前（場景像素：x 是中間，y 是底）；不是在吃就沒有。 */
export function tablewareFor(action: ActionPose, currentAction: string): { kind: Tableware; x: number; y: number; width: number } | null {
  const table = action.spot.table
  const kind = TABLEWARE[action.spot.action]
  if (action.kind !== 'sitBack' || !table || !kind) return null
  if (kind === 'meal' && !/吃|餐|飯|宵夜|點心/.test(currentAction)) return null
  const width = Math.min(TABLEWARE_WIDTH, table.bounds.width - 4)
  const seat = action.spot.bounds.x + action.spot.bounds.width / 2
  const x = Math.min(Math.max(seat, table.bounds.x + 2 + width / 2), table.bounds.x + table.bounds.width - 2 - width / 2)
  return { kind, x, y: table.bounds.y + table.bounds.height * (TABLE_TOP[table.assetId] ?? 0.32), width }
}

/** 這位居民現在在這個地點要擺什麼動作；不用擺（站著就好）回 null。 */
export function actionPoseFor(
  resident: { currentAction: string; activity: string; phase?: string },
  spot: PoseSpot | undefined,
): ActionPose | null {
  // 走路、等人、跟人聊天時都站著。
  if (!spot || resident.activity === 'walking' || resident.activity === 'chatting' || resident.activity === 'waiting') return null
  const at = (point: { x: number; y: number }) => ({ x: spot.bounds.x + spot.bounds.width * point.x, y: spot.bounds.y + spot.bounds.height * point.y })
  const fishing = FISHING[spot.assetId]
  if (fishing && /釣魚/.test(resident.currentAction)) return { kind: 'fish', mirror: spot.facing === 'right', ...at(fishing), spot }
  // 床：晚上睡覺，白天回家休息就躺下來睡個午覺。
  if (spot.assetId === 'town-bed') return { kind: 'sleep', mirror: false, ...at(PILLOW), spot }
  const seat = SEATS[spot.assetId]
  if (!seat || STANDING_ACTION.test(resident.currentAction)) return null
  // 坐在山頂、湖邊的岩石上看風景：背對我們，一起看遠方。
  const back = spot.assetId === 'town-home-chair-back' || (spot.assetId === 'town-boulder' && /風景|看湖/.test(`${resident.currentAction}${spot.action}`))
  return { kind: back ? 'sitBack' : 'sit', mirror: false, ...at(seat), spot }
}
